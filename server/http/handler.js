import { connectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { AUTH_COOKIE, clearAuthCookie, verifyToken } from '../utils/authToken.js';
import { HttpError, errorToResponse } from './errors.js';
import { enforceRateLimit } from './rateLimit.js';
import { routes } from '../routes.js';

const MAX_BODY_BYTES = 1024 * 1024;
const AUTH_RATE_LIMIT = { limit: 20, windowMs: 15 * 60 * 1000 };

// ---- cookies ----

function parseCookies(header) {
  const out = {};
  for (const part of (header || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const name = part.slice(0, i).trim();
    if (name && !(name in out)) out[name] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

/** Express-style options (maxAge in ms) -> Set-Cookie header value. */
function serializeCookie(name, value, { maxAge, expires, path = '/', httpOnly, secure, sameSite } = {}) {
  let c = `${name}=${encodeURIComponent(value)}; Path=${path}`;
  if (maxAge != null) {
    c += `; Max-Age=${Math.floor(maxAge / 1000)}`;
    c += `; Expires=${new Date(Date.now() + maxAge).toUTCString()}`;
  } else if (expires) {
    c += `; Expires=${expires.toUTCString()}`;
  }
  if (httpOnly) c += '; HttpOnly';
  if (secure) c += '; Secure';
  if (sameSite) c += `; SameSite=${sameSite[0].toUpperCase()}${sameSite.slice(1)}`;
  return c;
}

// ---- minimal Express-like request/response, so controllers stay framework-free ----

function createRes() {
  const res = {
    statusCode: 200,
    body: undefined,
    cookies: [],
    status(code) {
      res.statusCode = code;
      return res;
    },
    json(data) {
      res.body = data;
      return res;
    },
    end() {
      return res;
    },
    cookie(name, value, options) {
      res.cookies.push(serializeCookie(name, value, options));
      return res;
    },
    clearCookie(name, options = {}) {
      res.cookies.push(serializeCookie(name, '', { ...options, maxAge: undefined, expires: new Date(0) }));
      return res;
    },
  };
  return res;
}

function toResponse(status, body, cookies, extraHeaders = {}) {
  const headers = new Headers(extraHeaders);
  headers.set('Cache-Control', 'no-store');
  for (const c of cookies) headers.append('Set-Cookie', c);
  if (status === 204 || body === undefined) return new Response(null, { status, headers });
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(body), { status, headers });
}

// ---- routing ----

function compile(path) {
  const keys = [];
  const pattern = path.replace(/:(\w+)/g, (_, k) => {
    keys.push(k);
    return '([^/]+)';
  });
  return { regex: new RegExp(`^${pattern}/?$`), keys };
}

const table = routes.map((r) => ({ ...r, ...compile(r.path) }));

function match(method, pathname) {
  for (const route of table) {
    if (route.method !== method) continue;
    const m = route.regex.exec(pathname);
    if (!m) continue;
    const params = {};
    route.keys.forEach((k, i) => {
      params[k] = decodeURIComponent(m[i + 1]);
    });
    return { route, params };
  }
  return null;
}

function validate(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    throw new HttpError(400, 'Validation failed', details);
  }
  return result.data;
}

async function readJson(request) {
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) throw new HttpError(413, 'Request too large');
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
}

/** Client IP as reported by the platform proxy (Vercel sets x-forwarded-for). */
function clientIp(request) {
  const fwd = request.headers.get('x-forwarded-for');
  return fwd?.split(',')[0].trim() || request.headers.get('x-real-ip') || 'unknown';
}

/**
 * Loads the user on every request so deactivation or a role change applies
 * immediately. Clears the cookie when the session is no longer valid.
 */
async function authenticate(req, res) {
  const token = req.cookies[AUTH_COOKIE];
  if (!token) throw new HttpError(401, 'Not signed in');
  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    clearAuthCookie(res);
    throw new HttpError(401, 'Session expired, please sign in again');
  }
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    clearAuthCookie(res);
    throw new HttpError(401, 'Account not available');
  }
  // Password changed or reset since this session was issued.
  if ((payload.tv || 0) !== (user.tokenVersion || 0)) {
    clearAuthCookie(res);
    throw new HttpError(401, 'Session expired, please sign in again');
  }
  return user;
}

const rateLimitSkipped = () =>
  process.env.NODE_ENV === 'test' && process.env.RATE_LIMIT_IN_TESTS !== '1';

/** Handle one /api request. Used by app/api/[...path]/route.js and by the tests. */
export async function handleApiRequest(request) {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/^\/api/, '') || '/';
  const res = createRes();

  try {
    const found = match(request.method, pathname);
    if (!found) throw new HttpError(404, 'Not found');
    const { route, params } = found;

    const req = {
      params,
      query: Object.fromEntries(url.searchParams),
      cookies: parseCookies(request.headers.get('cookie')),
      body: ['POST', 'PUT', 'PATCH'].includes(request.method) ? await readJson(request) : {},
      ip: clientIp(request),
      user: null,
    };

    if (route.db !== false) await connectDB();
    if (route.rateLimit && !rateLimitSkipped()) {
      await enforceRateLimit(`auth:${req.ip}`, AUTH_RATE_LIMIT);
    }
    if (route.auth) {
      req.user = await authenticate(req, res);
      if (route.auth === 'admin' && req.user.role !== 'admin') throw new HttpError(403, 'Not allowed');
    }
    if (route.params) req.params = validate(route.params, req.params);
    if (route.query) req.validatedQuery = validate(route.query, req.query);
    if (route.body) req.body = validate(route.body, req.body);

    await route.handler(req, res);
    return toResponse(res.statusCode, res.body, res.cookies);
  } catch (err) {
    const [status, body] = errorToResponse(err);
    const headers = err?.retryAfter ? { 'Retry-After': String(err.retryAfter) } : {};
    return toResponse(status, body, res.cookies, headers);
  }
}

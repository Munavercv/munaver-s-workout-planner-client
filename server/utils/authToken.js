import jwt from 'jsonwebtoken';
import { getEnv, isProd } from '../config/env.js';

// Keep in sync with AUTH_COOKIE in middleware.js (page redirects).
export const AUTH_COOKIE = 'planner_token';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function signToken(user) {
  const env = getEnv();
  return jwt.sign({ sub: user.id, role: user.role, tv: user.tokenVersion || 0 }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

export function verifyToken(token) {
  return jwt.verify(token, getEnv().JWT_SECRET);
}

const cookieOptions = () => ({
  httpOnly: true,
  secure: isProd(),
  sameSite: 'lax',
  path: '/',
});

export function setAuthCookie(res, user) {
  res.cookie(AUTH_COOKIE, signToken(user), { ...cookieOptions(), maxAge: THIRTY_DAYS_MS });
}

export function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE, cookieOptions());
}

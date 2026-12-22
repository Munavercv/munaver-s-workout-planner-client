/**
 * Tiny supertest-style client that calls the API handler in-process:
 *
 *   await request(handler).post('/api/auth/login').send({ ... })   // -> { status, body, headers }
 *   const agent = request.agent(handler)                           // keeps cookies between calls
 *
 * `headers` uses lowercase keys; 'set-cookie' is an array, like supertest.
 */
class PendingRequest {
  constructor(handler, method, path, jar) {
    this.handler = handler;
    this.method = method;
    this.path = path;
    this.jar = jar;
    this.headers = {};
    this.payload = undefined;
  }

  set(name, value) {
    this.headers[name.toLowerCase()] = value;
    return this;
  }

  send(body) {
    this.payload = body;
    return this;
  }

  async run() {
    const headers = { ...this.headers };
    if (this.payload !== undefined) headers['content-type'] = 'application/json';
    if (this.jar?.size) {
      headers.cookie = [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ');
    }
    const response = await this.handler(
      new Request(`http://localhost${this.path}`, {
        method: this.method,
        headers,
        body: this.payload === undefined ? undefined : JSON.stringify(this.payload),
      }),
    );

    const setCookie = response.headers.getSetCookie();
    if (this.jar) {
      for (const c of setCookie) {
        const [pair, ...attrs] = c.split(';');
        const i = pair.indexOf('=');
        const name = pair.slice(0, i).trim();
        const value = pair.slice(i + 1).trim();
        const expired = attrs.some((a) => /^\s*expires=thu, 01 jan 1970/i.test(a)) || value === '';
        expired ? this.jar.delete(name) : this.jar.set(name, value);
      }
    }

    const text = await response.text();
    const headersOut = Object.fromEntries(response.headers);
    headersOut['set-cookie'] = setCookie;
    let body = {};
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
    }
    return { status: response.status, body, headers: headersOut, text };
  }

  then(resolve, reject) {
    return this.run().then(resolve, reject);
  }
}

function client(handler, jar) {
  const make = (method) => (path) => new PendingRequest(handler, method, path, jar);
  return { get: make('GET'), post: make('POST'), put: make('PUT'), patch: make('PATCH'), delete: make('DELETE') };
}

export const request = (handler) => client(handler, null);
request.agent = (handler) => client(handler, new Map());

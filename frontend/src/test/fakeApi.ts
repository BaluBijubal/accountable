import { vi } from 'vitest';

export interface FakeRequest {
  method: string;
  /** The path with its query string, as the app asked for it: "/api/deals?page=2". */
  path: string;
  body: unknown;
}

/** A reply with a status other than 200, such as a 422 with field messages. */
export class FakeReply {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown) {
    this.status = status;
    this.body = body;
  }
}

export const reply = (status: number, body: unknown = null) => new FakeReply(status, body);

type Answer = unknown | ((request: FakeRequest) => unknown);

/**
 * Stands in for the backend. Each route is "METHOD /api/path", with or without its query
 * string, and answers with a body, a `reply(status, body)`, or a function of the request, which
 * can return a promise to hold its answer back.
 * The exact path with its query string wins over the bare path. A request with no route
 * gets a 404 that names it, so a missing route shows up in the test's failure.
 * Returns the requests made, in order.
 */
export function fakeApi(routes: Record<string, Answer>) {
  const requests: FakeRequest[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init: RequestInit = {}) => {
      const method = (init.method ?? 'GET').toUpperCase();
      const path = String(input);
      const body = typeof init.body === 'string' ? JSON.parse(init.body) : null;
      const request = { method, path, body };
      requests.push(request);
      const key = [`${method} ${path}`, `${method} ${path.split('?')[0]}`].find((k) => k in routes);
      if (key === undefined) return json(404, { detail: `No fake route for ${method} ${path}` });
      const route = routes[key];
      const answer = await (typeof route === 'function' ? route(request) : route);
      if (answer instanceof FakeReply) return json(answer.status, answer.body);
      return answer === undefined ? new Response(null, { status: 204 }) : json(200, answer);
    }),
  );
  return requests;
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

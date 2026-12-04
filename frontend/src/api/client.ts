/**
 * The `fetch` wrapper. Every request carries the session's token. An error reply becomes
 * `ApiError`, which carries the field messages of a 422. A 401 becomes `SignedOutError`, which
 * ends the session (SI5). A connection failure becomes `BackendDownError`, and the "Accountable
 * has stopped" notice appears (SH5).
 */
import type { FieldError } from './types';
import { reportBackendDown } from '../lib/useBackendStatus';

export class ApiError extends Error {
  readonly status: number;
  /** Field name to message, from a 422. */
  readonly fields: Record<string, string>;

  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
  }

  get notFound() {
    return this.status === 404;
  }
}

export class BackendDownError extends Error {
  constructor() {
    super('Accountable has stopped');
    this.name = 'BackendDownError';
  }
}

/** The backend refused the token: the session has ended (SI5). */
export class SignedOutError extends Error {
  constructor() {
    super('Your session has ended. Sign in again.');
    this.name = 'SignedOutError';
  }
}

/** One sign-in, as requests see it: they carry its token, and a 401 tells it. */
export type SignIn = {
  token: () => Promise<string | null>;
  /** Called on a 401 to a request that went out under this sign-in. */
  onSignedOut: () => void;
};

let current: SignIn | null = null;

/**
 * Requests from now on go out under `signIn`. The session provider starts one each time someone
 * signs in. Returns the way to end it, which does nothing once another has started.
 */
export function startSignIn(signIn: SignIn): () => void {
  current = signIn;
  return () => {
    if (current === signIn) current = null;
  };
}

/**
 * The sign-in requests go out under now, or null. Work that outlives a request, such as a change
 * waiting on its reply, keeps the one it started under, and leaves the next person's alone.
 */
export function currentSignIn(): SignIn | null {
  return current;
}

/** Does the backend answer? Used when a reply is a bare server error, and by the notice's checks. */
export async function backendAnswers(): Promise<boolean> {
  try {
    const reply = await fetch('/api/health', { cache: 'no-store' });
    if (!reply.ok) return false;
    const body = (await reply.json()) as { app?: string };
    return body.app === 'accountable';
  } catch {
    return false;
  }
}

async function readError(reply: Response): Promise<Error> {
  let body: unknown = null;
  try {
    body = await reply.json();
  } catch {
    body = null;
  }
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (reply.status >= 500 && detail === undefined) {
    // In development the Vite proxy answers 500 when the backend has stopped.
    if (!(await backendAnswers())) {
      reportBackendDown();
      return new BackendDownError();
    }
    return new ApiError(reply.status, 'Something went wrong in Accountable.');
  }
  if (Array.isArray(detail)) {
    const fields: Record<string, string> = {};
    for (const item of detail as FieldError[]) fields[item.field] = item.message;
    const first = (detail as FieldError[])[0]?.message ?? 'Check the form.';
    return new ApiError(reply.status, first, fields);
  }
  return new ApiError(reply.status, typeof detail === 'string' ? detail : 'Something went wrong in Accountable.');
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  // The sign-in this request goes out under, so a 401 that comes back after the next person has
  // signed in ends nothing of theirs.
  const signIn = current;
  const token = signIn === null ? null : await signIn.token();
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  let reply: Response;
  try {
    reply = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    reportBackendDown();
    throw new BackendDownError();
  }
  if (reply.status === 401) {
    signIn?.onSignedOut();
    throw new SignedOutError();
  }
  if (!reply.ok) throw await readError(reply);
  if (reply.status === 204) return undefined as T;
  return (await reply.json()) as T;
}

/** A query string from the values that are set: {q: "", page: 2} gives "?page=2". */
export function query(params: Record<string, string | number | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== '' && value !== null && value !== undefined) search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  delete: (path: string) => request<void>('DELETE', path),
};

import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reportBackendUp, useBackendStatus } from '../lib/useBackendStatus';
import { fakeApi, reply, type FakeRequest } from '../test/fakeApi';
import { api, ApiError, BackendDownError, backendAnswers, startSignIn, query, SignedOutError } from './client';

const HEALTHY = { status: 'ok', app: 'accountable' };
const GENERAL = 'Something went wrong in Accountable.';

const neverBack = async () => false;
const ignore = () => {};

/** Is the "Accountable has stopped" notice showing? */
function watchNotice() {
  const { result } = renderHook(() => useBackendStatus(neverBack, ignore));
  return () => result.current;
}

function failConnection() {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
}

/** The error a request ends with. */
async function failure(request: Promise<unknown>): Promise<Error> {
  return request.then(
    () => {
      throw new Error('The request should have failed');
    },
    (error: Error) => error,
  );
}

afterEach(() => act(() => reportBackendUp()));

describe('requests', () => {
  it("returns the reply's data", async () => {
    const requests = fakeApi({ 'GET /api/deals/3': { id: 3, name: 'Harbor renewal' } });
    await expect(api.get('/deals/3')).resolves.toEqual({ id: 3, name: 'Harbor renewal' });
    expect(requests).toEqual([{ method: 'GET', path: '/api/deals/3', body: null }]);
  });

  it('sends a change as JSON, and an empty object when there is nothing to send', async () => {
    const requests = fakeApi({
      'POST /api/deals': (req: FakeRequest) => ({ id: 12, ...(req.body as object) }),
      'PATCH /api/deals/12': (req: FakeRequest) => ({ id: 12, ...(req.body as object) }),
      'POST /api/deals/12/move': {},
    });
    await expect(api.post('/deals', { name: 'Pier 9' })).resolves.toEqual({ id: 12, name: 'Pier 9' });
    await expect(api.patch('/deals/12', { value: 500 })).resolves.toEqual({ id: 12, value: 500 });
    await api.post('/deals/12/move');
    expect(requests.map((r) => [r.method, r.body])).toEqual([
      ['POST', { name: 'Pier 9' }],
      ['PATCH', { value: 500 }],
      ['POST', {}],
    ]);
  });

  it('returns nothing for a reply with no content', async () => {
    fakeApi({ 'DELETE /api/deals/3': undefined });
    await expect(api.delete('/deals/3')).resolves.toBeUndefined();
  });
});

describe('the session (SI5)', () => {
  /** The headers each request was sent with. */
  function headersSent() {
    fakeApi({ 'GET /api/deals/3': { id: 3 }, 'POST /api/deals': { id: 4 }, 'DELETE /api/deals/3': undefined });
    return () => vi.mocked(fetch).mock.calls.map(([, init]) => (init?.headers ?? {}) as Record<string, string>);
  }

  it('sends every request with the token', async () => {
    const sent = headersSent();
    const end = startSignIn({ token: async () => 'local:robin@example.com', onSignedOut: () => {} });
    await api.get('/deals/3');
    await api.post('/deals', { name: 'Harbor renewal' });
    await api.delete('/deals/3');
    end();
    expect(sent().map((h) => h.Authorization)).toEqual(Array(3).fill('Bearer local:robin@example.com'));
    expect(sent()[1]['Content-Type']).toBe('application/json');
  });

  it('sends no token when signed out, or once the sign-in has ended', async () => {
    const sent = headersSent();
    await api.get('/deals/3');
    startSignIn({ token: async () => 'old', onSignedOut: () => {} })();
    await api.get('/deals/3');
    expect(sent()).toEqual([{}, {}]);
  });

  it('turns a 401 into SignedOutError and ends the session', async () => {
    fakeApi({ 'GET /api/deals/3': reply(401, { detail: 'Sign in to continue' }) });
    const onSignedOut = vi.fn();
    const end = startSignIn({ token: async () => 'expired', onSignedOut });
    const error = await failure(api.get('/deals/3'));
    end();
    expect(error).toBeInstanceOf(SignedOutError);
    expect(error.message).toBe('Your session has ended. Sign in again.');
    expect(onSignedOut).toHaveBeenCalledTimes(1);
  });

  it("fails a request with the session's own error when it can't give a token, sending nothing and staying signed in", async () => {
    fakeApi({ 'GET /api/deals/3': { id: 3 } });
    const onSignedOut = vi.fn();
    const unreachable = new ApiError(503, "Accountable can't reach its sign-in service. Try again in a minute.");
    const end = startSignIn({
      token: async () => {
        throw unreachable;
      },
      onSignedOut,
    });
    const error = await failure(api.get('/deals/3'));
    end();
    expect(error).toBe(unreachable);
    expect(fetch).not.toHaveBeenCalled();
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it('keeps a newer sign-in when an older one ends', async () => {
    const sent = headersSent();
    const older = startSignIn({ token: async () => 'older', onSignedOut: () => {} });
    const newer = startSignIn({ token: async () => 'newer', onSignedOut: () => {} });
    older();
    await api.get('/deals/3');
    newer();
    expect(sent()[0].Authorization).toBe('Bearer newer');
  });

  it('tells a 401 to the sign-in its request went out under, even once another has started (SI4)', async () => {
    let answer: (value: unknown) => void = () => {};
    fakeApi({ 'GET /api/deals/3': () => new Promise((resolve) => (answer = resolve)) });
    const first = { token: async () => 'first', onSignedOut: vi.fn() };
    const second = { token: async () => 'second', onSignedOut: vi.fn() };
    startSignIn(first);
    const asked = failure(api.get('/deals/3'));
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    const end = startSignIn(second);
    answer(reply(401, { detail: 'Sign in to continue' }));
    expect(await asked).toBeInstanceOf(SignedOutError);
    end();
    expect(first.onSignedOut).toHaveBeenCalledTimes(1);
    expect(second.onSignedOut).not.toHaveBeenCalled();
  });
});

describe('error replies', () => {
  it("turns a 404 into a not-found error with the server's words", async () => {
    fakeApi({ 'GET /api/deals/9': reply(404, { detail: 'Deal not found' }) });
    const error = await failure(api.get('/deals/9'));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, message: 'Deal not found', notFound: true, fields: {} });
  });

  it("gives each field its message from a 422, and leads with the first field's", async () => {
    fakeApi({
      'POST /api/deals': reply(422, {
        detail: [
          { field: 'name', message: 'Enter a name' },
          { field: 'value', message: 'Enter a value' },
        ],
      }),
    });
    const error = await failure(api.post('/deals', {}));
    expect(error).toMatchObject({
      status: 422,
      notFound: false,
      message: 'Enter a name',
      fields: { name: 'Enter a name', value: 'Enter a value' },
    });
  });

  it('asks to check the form when a 422 names no field', async () => {
    fakeApi({ 'POST /api/deals': reply(422, { detail: [] }) });
    expect(await failure(api.post('/deals', {}))).toMatchObject({ status: 422, message: 'Check the form.' });
  });

  it('uses a general message when an error reply has no words', async () => {
    fakeApi({ 'PATCH /api/deals/3': reply(409, { reason: 'unknown' }) });
    expect(await failure(api.patch('/deals/3', {}))).toMatchObject({ status: 409, message: GENERAL });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Bad request', { status: 400 })));
    expect(await failure(api.get('/deals'))).toMatchObject({ status: 400, message: GENERAL });
  });

  it("keeps the server's words on a server error that has them, without checking the backend", async () => {
    const requests = fakeApi({ 'GET /api/dashboard': reply(500, { detail: 'The database is busy' }) });
    expect(await failure(api.get('/dashboard'))).toMatchObject({ status: 500, message: 'The database is busy' });
    expect(requests).toHaveLength(1);
  });
});

describe('a stopped backend (SH5)', () => {
  it('treats a bare server error as a passing problem while the backend still answers', async () => {
    const notice = watchNotice();
    const requests = fakeApi({ 'GET /api/dashboard': reply(500), 'GET /api/health': HEALTHY });
    const error = await failure(api.get('/dashboard'));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 500, message: GENERAL });
    expect(requests.map((r) => r.path)).toEqual(['/api/dashboard', '/api/health']);
    expect(notice()).toBe(false);
  });

  it('treats a bare server error as a stopped backend once the backend no longer answers', async () => {
    const notice = watchNotice();
    fakeApi({ 'GET /api/dashboard': reply(502), 'GET /api/health': reply(502) });
    const error = await failure(api.get('/dashboard'));
    expect(error).toBeInstanceOf(BackendDownError);
    await waitFor(() => expect(notice()).toBe(true));
  });

  it('shows the notice when the connection fails', async () => {
    const notice = watchNotice();
    failConnection();
    const error = await failure(api.patch('/deals/3', { value: 1 }));
    expect(error).toBeInstanceOf(BackendDownError);
    expect(error.message).toBe('Accountable has stopped');
    await waitFor(() => expect(notice()).toBe(true));
  });
});

describe('does the backend answer?', () => {
  it("is yes only for Accountable's own health reply", async () => {
    fakeApi({ 'GET /api/health': HEALTHY });
    expect(await backendAnswers()).toBe(true);
    fakeApi({ 'GET /api/health': { status: 'ok', app: 'something else' } });
    expect(await backendAnswers()).toBe(false);
  });

  it('is no for an error reply or a failed connection', async () => {
    fakeApi({ 'GET /api/health': reply(503) });
    expect(await backendAnswers()).toBe(false);
    failConnection();
    expect(await backendAnswers()).toBe(false);
  });
});

describe('query strings', () => {
  it('holds only the values that are set', () => {
    expect(query({ q: '', page: 2 })).toBe('?page=2');
    expect(query({ q: 'acme corp', sort: 'name', status: null, offset: undefined })).toBe('?q=acme+corp&sort=name');
    expect(query({ offset: 0 })).toBe('?offset=0');
  });

  it('is empty when nothing is set', () => {
    expect(query({})).toBe('');
    expect(query({ q: '', status: null })).toBe('');
  });
});

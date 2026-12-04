import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOCAL_SESSION_KEY, localSession, STAND_IN } from './localSession';

/** Whether the session has said it's signed in, in order, after the microtask that reports the start. */
async function watch(session: ReturnType<typeof localSession>) {
  const heard: boolean[] = [];
  const stop = session.subscribe((state) => heard.push(state === 'signed-in'));
  await Promise.resolve();
  return { heard, stop };
}

/** Another tab changing local storage, as this tab hears it. */
function otherTab(value: string | null) {
  if (value === null) localStorage.removeItem(LOCAL_SESSION_KEY);
  else localStorage.setItem(LOCAL_SESSION_KEY, value);
  window.dispatchEvent(new StorageEvent('storage', { key: LOCAL_SESSION_KEY, newValue: value }));
}

afterEach(() => vi.restoreAllMocks());

describe('the stand-in session (SI6)', () => {
  it('starts filled in with the first stand-in person', () => {
    expect(localSession().prefill).toEqual({ email: 'robin@example.com', password: 'stand-in' });
    expect(STAND_IN.email).toBe('robin@example.com');
  });

  it('signs in with any email and any password, and keeps the email', async () => {
    const session = localSession();
    expect(await session.token()).toBeNull();
    expect(await session.signIn(' sam@example.com ', 'anything')).toBe('ok');
    expect(localStorage.getItem(LOCAL_SESSION_KEY)).toBe('sam@example.com');
    expect(await session.token()).toBe('local:sam@example.com');
  });

  it("refuses text that isn't an email", async () => {
    expect(await localSession().signIn('robin', 'stand-in')).toBe('wrong');
    expect(localStorage.getItem(LOCAL_SESSION_KEY)).toBeNull();
  });

  it('signs out by forgetting the email', async () => {
    const session = localSession();
    await session.signIn(STAND_IN.email, STAND_IN.password);
    await session.signOut();
    expect(await session.token()).toBeNull();
  });

  it('says whether there is a session, then each change in this tab', async () => {
    const session = localSession();
    const { heard } = await watch(session);
    await session.signIn(STAND_IN.email, '');
    await session.signOut();
    expect(heard).toEqual([false, true, false]);
  });

  it('follows another tab signing in and out (SI4)', async () => {
    const { heard } = await watch(localSession());
    otherTab('tess@example.com');
    otherTab(null);
    window.dispatchEvent(new StorageEvent('storage', { key: 'accountable-theme', newValue: 'dark' }));
    expect(heard).toEqual([false, true, false]);
  });

  it('stops listening once nothing is subscribed', async () => {
    const stopListening = vi.spyOn(window, 'removeEventListener');
    const { heard, stop } = await watch(localSession());
    stop();
    otherTab('tess@example.com');
    expect(heard).toEqual([false]);
    expect(stopListening).toHaveBeenCalledWith('storage', expect.any(Function));
  });
});

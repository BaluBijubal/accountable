import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { makeQueryClient } from './api/queryClient';
import { LOCAL_SESSION_KEY, localSession } from './auth/localSession';
import type { SessionSource, SessionState } from './auth/session';
import { builtSession, SessionProvider } from './auth/SessionProvider';
import { TooltipProvider } from './components/Tooltip';
import { reportBackendUp } from './lib/useBackendStatus';
import { fakeApi, reply } from './test/fakeApi';

afterEach(() => act(() => reportBackendUp()));

/** The whole app, as main.tsx puts it together, with the session `choose` makes. */
function renderApp(choose: () => Promise<SessionSource>) {
  render(
    <QueryClientProvider client={makeQueryClient()}>
      <SessionProvider choose={choose}>
        <TooltipProvider>
          <App />
        </TooltipProvider>
      </SessionProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup({ delay: null });
}

function standIn() {
  const source = localSession();
  return () => Promise.resolve(source);
}

describe('App (SH1, SH2, SI1)', () => {
  it('opens on the Dashboard, and each section has its own address', async () => {
    localStorage.setItem(LOCAL_SESSION_KEY, 'robin@example.com');
    // No backend: every request gets a 404, so the screens show their headings and empty states.
    const requests = fakeApi({});
    const user = renderApp(standIn());
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
    expect(requests.some((r) => r.path === '/api/me')).toBe(true);

    await user.click(screen.getByRole('link', { name: 'Contacts' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Contacts' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/contacts');
  });

  it('shows the sign-in screen when the session ends, and the same address once signed in again (SI5)', async () => {
    localStorage.setItem(LOCAL_SESSION_KEY, 'robin@example.com');
    fakeApi({});
    const user = renderApp(standIn());
    await user.click(await screen.findByRole('link', { name: 'Deals' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Deals' })).toBeInTheDocument();

    // The session ends elsewhere, and the next request is refused.
    fakeApi({ 'GET /api/organizations': reply(401, { detail: 'Sign in to continue' }) });
    await user.click(screen.getByRole('link', { name: 'Organizations' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Your session has ended. Sign in again.');
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(window.location.pathname).toBe('/organizations');

    fakeApi({});
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Organizations' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/organizations');
  });

  it('shows the sign-in screen in place of Accountable while signed out', async () => {
    fakeApi({});
    renderApp(standIn());
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Dashboard' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it("says the sign-in service can't be reached, in place of the sign-in screen, until it answers (concern 20)", async () => {
    fakeApi({});
    let tell: (state: SessionState) => void = () => {};
    const source: SessionSource = {
      token: async () => null,
      signIn: async () => 'ok',
      signOut: async () => {},
      subscribe: (listener) => {
        tell = listener;
        listener('unreachable');
        return () => {};
      },
    };
    renderApp(() => Promise.resolve(source));
    const notice = await screen.findByRole('alertdialog', { name: "Accountable can't reach its sign-in service" });
    expect(notice).toHaveTextContent("You're still signed in");
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();

    act(() => tell('signed-out'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it("is never a blank page when the backend can't be reached before signing in (SH5)", async () => {
    fakeApi({ 'GET /api/config': reply(502) });
    renderApp(() => builtSession());
    expect(await screen.findByRole('alertdialog', { name: 'Accountable has stopped' })).toBeInTheDocument();
  });
});

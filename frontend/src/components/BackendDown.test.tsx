import { act, screen, waitFor } from '@testing-library/react';
import { useQuery } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import { reportBackendUp } from '../lib/useBackendStatus';
import { fakeApi, reply } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { BackendDown } from './BackendDown';

afterEach(() => {
  reportBackendUp();
  vi.useRealTimers();
});

/** A screen with data from the backend. */
function Pipeline() {
  const pipeline = useQuery({ queryKey: ['pipeline'], queryFn: () => api.get<{ title: string }>('/pipeline') });
  return <p>{pipeline.data?.title ?? 'No pipeline yet'}</p>;
}

/** A backend that can be stopped and started again. */
function fakeBackend() {
  const backend = { running: false };
  const requests = fakeApi({
    'GET /api/pipeline': () => {
      if (!backend.running) throw new TypeError('Failed to fetch');
      return { title: 'The pipeline' };
    },
    'GET /api/health': () => (backend.running ? { app: 'accountable' } : reply(502)),
  });
  const healthChecks = () => requests.filter((r) => r.path === '/api/health').length;
  return { backend, healthChecks };
}

const notice = () => screen.queryByRole('alertdialog', { name: 'Accountable has stopped' });
const threeSeconds = () => act(() => void vi.advanceTimersByTime(3000));

describe('BackendDown (SH5)', () => {
  it('shows nothing while Accountable is running', () => {
    renderWithApp(<BackendDown />);
    expect(notice()).not.toBeInTheDocument();
  });

  it("covers the page when the backend can't be reached, and says how to start it again", async () => {
    fakeBackend();
    renderWithApp(
      <>
        <BackendDown />
        <Pipeline />
      </>,
    );
    const dialog = await screen.findByRole('alertdialog', { name: 'Accountable has stopped' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(
      "Your data is safe. To carry on, start Accountable again from the terminal: npm run dev This page reconnects by itself once it's running.",
    );
  });

  it("in the built app, says Accountable can't be reached and to check the internet connection", async () => {
    fakeBackend();
    renderWithApp(
      <>
        <BackendDown local={false} />
        <Pipeline />
      </>,
    );
    const dialog = await screen.findByRole('alertdialog', { name: "Accountable can't be reached" });
    expect(dialog).toHaveAccessibleDescription(
      'Your data is safe. Check your internet connection. This page reconnects by itself once Accountable answers.',
    );
    expect(screen.queryByText('npm run dev')).not.toBeInTheDocument();
  });

  it("checks every 3 seconds, and stays while the backend still doesn't answer", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { healthChecks } = fakeBackend();
    renderWithApp(
      <>
        <BackendDown />
        <Pipeline />
      </>,
    );
    await screen.findByRole('alertdialog', { name: 'Accountable has stopped' });
    expect(healthChecks()).toBe(0);

    threeSeconds();
    expect(healthChecks()).toBe(1);
    threeSeconds();
    expect(healthChecks()).toBe(2);
    expect(notice()).toBeInTheDocument();
  });

  it('goes once the backend answers, and the screen fetches its data again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { backend } = fakeBackend();
    renderWithApp(
      <>
        <BackendDown />
        <Pipeline />
      </>,
    );
    await screen.findByRole('alertdialog', { name: 'Accountable has stopped' });
    expect(screen.getByText('No pipeline yet')).toBeInTheDocument();

    backend.running = true;
    threeSeconds();

    await waitFor(() => expect(notice()).not.toBeInTheDocument());
    expect(await screen.findByText('The pipeline')).toBeInTheDocument();
  });
});

import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithApp } from '../test/render';
import { Messages, say, sayError } from './Messages';

afterEach(() => {
  vi.useRealTimers();
});

const messages = () => screen.getByRole('region', { name: /Notifications/ });
const gone = (text: string) => waitFor(() => expect(screen.queryByText(text)).not.toBeInTheDocument());

describe('Messages (FM8, AC5)', () => {
  it('confirms a save, with a link that opens the new record and closes the message', async () => {
    const user = userEvent.setup({ delay: null });
    const { router } = renderWithApp(<Messages />, '/deals');
    act(() => void say({ title: 'Deal added.' }, { link: { to: '/deals/7', label: 'Open deal' } }));

    expect(await screen.findByText('Deal added.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close message' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Open deal' }));

    expect(router.state.location.pathname).toBe('/deals/7');
    await gone('Deal added.');
  });

  it('shows a title in bold with the detail after it', async () => {
    renderWithApp(<Messages />);
    act(() => void say({ title: 'Follow-up done.', detail: 'Call Maya about the renewal' }));
    const title = await screen.findByText('Follow-up done.');
    expect(title.tagName).toBe('B');
    expect(messages()).toHaveTextContent('Follow-up done. Call Maya about the renewal');
  });

  it('shows plain text, or text with its own markup, as given', async () => {
    renderWithApp(<Messages />);
    act(() => {
      say('Organization saved.');
      say(
        <>
          Moved to <b>Won</b>.
        </>,
      );
    });
    expect(await screen.findByText('Organization saved.')).toBeInTheDocument();
    expect(await screen.findByText('Won')).toBeInTheDocument();
  });

  it('offers Undo, which undoes the change and closes the message', async () => {
    const user = userEvent.setup({ delay: null });
    const undo = vi.fn();
    renderWithApp(<Messages />);
    act(() => void say({ title: 'Follow-up done.', detail: 'Call Maya' }, { undo }));

    await user.click(await screen.findByRole('button', { name: 'Undo' }));

    expect(undo).toHaveBeenCalledTimes(1);
    await gone('Follow-up done.');
  });

  it('can close a message with Undo without undoing', async () => {
    const user = userEvent.setup({ delay: null });
    const undo = vi.fn();
    renderWithApp(<Messages />);
    act(() => void say({ title: 'Follow-up done.' }, { undo }));

    await user.click(await screen.findByRole('button', { name: 'Close message' }));

    await gone('Follow-up done.');
    expect(undo).not.toHaveBeenCalled();
  });

  it('says what went wrong, and can be closed', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithApp(<Messages />);
    act(() => void sayError("Couldn't save the deal. Check that Accountable is still running, then try again."));

    const text = await screen.findByText(/^Couldn't save the deal/);
    expect(text).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close message' }));
    await gone("Couldn't save the deal. Check that Accountable is still running, then try again.");
  });
});

describe('How long messages stay', () => {
  // Fake timers, moved by hand: sonner adds and removes messages on timers.
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

  it('a confirmation goes by itself after a few seconds', () => {
    vi.useFakeTimers();
    renderWithApp(<Messages />);
    act(() => void say('Organization saved.'));
    wait(100);
    expect(screen.getByText('Organization saved.')).toBeInTheDocument();
    wait(10_000);
    expect(screen.queryByText('Organization saved.')).not.toBeInTheDocument();
  });

  it('an error stays longer than a confirmation, then goes', () => {
    vi.useFakeTimers();
    renderWithApp(<Messages />);
    act(() => {
      say('Organization saved.');
      sayError("Couldn't delete it. It no longer exists.");
    });
    wait(6_000);
    expect(screen.queryByText('Organization saved.')).not.toBeInTheDocument();
    expect(screen.getByText("Couldn't delete it. It no longer exists.")).toBeInTheDocument();
    wait(10_000);
    expect(screen.queryByText("Couldn't delete it. It no longer exists.")).not.toBeInTheDocument();
  });

  it('a message with Undo stays until it is closed', () => {
    vi.useFakeTimers();
    renderWithApp(<Messages />);
    act(() => void say({ title: 'Follow-up done.' }, { undo: vi.fn() }));
    wait(10 * 60_000);
    expect(screen.getByText('Follow-up done.')).toBeInTheDocument();
  });
});

import { act, renderHook } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reportBackendDown, reportBackendUp, useBackendStatus } from './useBackendStatus';

/** A check of the backend that answers when the test says so. */
function slowCheck() {
  let answer!: (up: boolean) => void;
  const check = vi.fn(
    () =>
      new Promise<boolean>((resolve) => {
        answer = resolve;
      }),
  );
  return { check, answer: (up: boolean) => answer(up) };
}

const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
  act(() => reportBackendUp());
  vi.useRealTimers();
});

describe('the "Accountable has stopped" notice (SH5)', () => {
  it('stays hidden, and checks nothing, while the backend answers', async () => {
    const check = vi.fn().mockResolvedValue(true);
    const { result } = renderHook(() => useBackendStatus(check, vi.fn()));
    await tick(10_000);
    expect(result.current).toBe(false);
    expect(check).not.toHaveBeenCalled();
  });

  it('shows once a request reports that the backend is down', () => {
    const { result } = renderHook(() => useBackendStatus(vi.fn(), vi.fn()));
    act(() => reportBackendDown());
    expect(result.current).toBe(true);
  });

  it('checks every 3 seconds, then goes and fetches everything again once the backend answers', async () => {
    const check = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    const onBack = vi.fn();
    const { result } = renderHook(() => useBackendStatus(check, onBack));
    act(() => reportBackendDown());

    await tick(2_999);
    expect(check).not.toHaveBeenCalled();
    await tick(1);
    expect(check).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(true);

    await tick(3_000);
    expect(result.current).toBe(false);
    expect(onBack).toHaveBeenCalledTimes(1);

    await tick(9_000);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('checks as often as it is told to', async () => {
    const check = vi.fn().mockResolvedValue(false);
    renderHook(() => useBackendStatus(check, vi.fn(), 1_000));
    act(() => reportBackendDown());
    await tick(3_000);
    expect(check).toHaveBeenCalledTimes(3);
  });

  it('stops checking once the notice is no longer on screen', async () => {
    const check = vi.fn().mockResolvedValue(false);
    const { unmount } = renderHook(() => useBackendStatus(check, vi.fn()));
    act(() => reportBackendDown());
    unmount();
    await tick(9_000);
    expect(check).not.toHaveBeenCalled();
  });

  it('ignores an answer that arrives after the notice has gone', async () => {
    const { check, answer } = slowCheck();
    const onBack = vi.fn();
    const { unmount } = renderHook(() => useBackendStatus(check, onBack));
    act(() => reportBackendDown());
    await tick(3_000);
    expect(check).toHaveBeenCalledTimes(1);

    unmount();
    answer(true);
    await tick(0);
    expect(onBack).not.toHaveBeenCalled();
  });

  it('is hidden when drawn before the page reaches the browser', () => {
    reportBackendDown();
    function Notice() {
      return <>{useBackendStatus(vi.fn(), vi.fn()) ? 'stopped' : 'running'}</>;
    }
    expect(renderToString(<Notice />)).toBe('running');
  });
});

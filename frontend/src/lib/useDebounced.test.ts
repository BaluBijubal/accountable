import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDebounced } from './useDebounced';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('a value that waits until it stops changing', () => {
  it('starts with the first value', () => {
    const { result } = renderHook(() => useDebounced('acme', 200));
    expect(result.current).toBe('acme');
  });

  it('follows the value once it has been still for the delay', () => {
    const { result, rerender } = renderHook(({ value }) => useDebounced(value, 200), { initialProps: { value: 'a' } });
    rerender({ value: 'ac' });
    act(() => vi.advanceTimersByTime(199));
    expect(result.current).toBe('a');
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe('ac');
  });

  it('starts waiting again each time the value changes', () => {
    const { result, rerender } = renderHook(({ value }) => useDebounced(value, 200), { initialProps: { value: 'a' } });
    rerender({ value: 'ac' });
    act(() => vi.advanceTimersByTime(150));
    rerender({ value: 'acm' });
    act(() => vi.advanceTimersByTime(150));
    expect(result.current).toBe('a');
    act(() => vi.advanceTimersByTime(50));
    expect(result.current).toBe('acm');
  });
});

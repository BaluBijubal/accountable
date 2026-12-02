import { act, renderHook } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMediaQuery } from './useMediaQuery';

/** A window whose width the test can change: narrower than 900px or not. */
function fakeWindow(narrow: boolean) {
  const listeners = new Set<() => void>();
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        media: query,
        matches: narrow,
        addEventListener: (_: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
      }) as unknown as MediaQueryList,
  );
  return {
    resize(nowNarrow: boolean) {
      narrow = nowNarrow;
      listeners.forEach((listener) => listener());
    },
    listening: () => listeners.size,
  };
}

const NARROW = '(max-width: 899px)';

afterEach(() => vi.restoreAllMocks());

describe('a media query', () => {
  it('says whether the window matches it', () => {
    fakeWindow(true);
    const { result } = renderHook(() => useMediaQuery(NARROW));
    expect(result.current).toBe(true);
  });

  it('follows the window as it resizes', () => {
    const window = fakeWindow(false);
    const { result } = renderHook(() => useMediaQuery(NARROW));
    expect(result.current).toBe(false);
    act(() => window.resize(true));
    expect(result.current).toBe(true);
  });

  it('stops listening once it is no longer used', () => {
    const window = fakeWindow(false);
    const { unmount } = renderHook(() => useMediaQuery(NARROW));
    expect(window.listening()).toBe(1);
    unmount();
    expect(window.listening()).toBe(0);
  });

  it('does not match when drawn before the page reaches the browser', () => {
    fakeWindow(true);
    function Layout() {
      return <>{useMediaQuery(NARROW) ? 'narrow' : 'wide'}</>;
    }
    expect(renderToString(<Layout />)).toBe('wide');
  });
});

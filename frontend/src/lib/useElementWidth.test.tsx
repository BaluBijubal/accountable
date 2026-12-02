import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useElementWidth } from './useElementWidth';

/** Stands in for the browser's ResizeObserver, so the test can resize the element. */
function fakeResizeObserver() {
  const observers: { watching: Element[]; resize: (width: number) => void; disconnect: () => void }[] = [];
  class FakeResizeObserver {
    readonly watching: Element[] = [];
    readonly disconnect = vi.fn();
    constructor(onResize: ResizeObserverCallback) {
      const resize = (width: number) =>
        onResize([{ contentRect: { width } } as ResizeObserverEntry], this as unknown as ResizeObserver);
      observers.push({ watching: this.watching, resize, disconnect: this.disconnect });
    }
    observe(node: Element) {
      this.watching.push(node);
    }
    unobserve() {}
  }
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  return observers;
}

function Chart() {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  return <div ref={ref}>{width}px wide</div>;
}

afterEach(() => vi.restoreAllMocks());

describe("an element's width", () => {
  it('is measured in whole pixels as soon as the element is drawn', () => {
    fakeResizeObserver();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 640.8 } as DOMRect);
    render(<Chart />);
    expect(screen.getByText('640px wide')).toBeInTheDocument();
  });

  it('follows the element as it resizes, and stops watching once it has gone', () => {
    const observers = fakeResizeObserver();
    const { unmount } = render(<Chart />);
    expect(observers).toHaveLength(1);
    expect(observers[0].watching).toEqual([screen.getByText('0px wide')]);

    act(() => observers[0].resize(480.4));
    expect(screen.getByText('480px wide')).toBeInTheDocument();

    unmount();
    expect(observers[0].disconnect).toHaveBeenCalled();
  });

  it('stays at 0 when there is no element to measure', () => {
    const { result } = renderHook(() => useElementWidth<HTMLDivElement>());
    act(() => result.current[0](null));
    expect(result.current[1]).toBe(0);
  });
});

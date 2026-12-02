import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SearchBox } from './SearchBox';

// The search waits for typing to stop, so these tests move the clock by hand. Typing is with
// fireEvent, as user-event waits on timers that a stopped clock never runs.
beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function setup(value = '') {
  const onChange = vi.fn();
  const view = render(<SearchBox value={value} onChange={onChange} label="Search deals" placeholder="Search deals" />);
  const box = screen.getByRole('searchbox', { name: 'Search deals' });
  const type = (text: string) => fireEvent.change(box, { target: { value: text } });
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
  return { onChange, box, type, wait, view };
}

describe('SearchBox (TB2)', () => {
  it('searches shortly after the last key, not on every key', () => {
    const { onChange, type, wait } = setup();
    type('a');
    wait(100);
    type('ac');
    wait(100);
    type('acm');
    wait(100);
    type('acme');
    wait(100);
    expect(onChange).not.toHaveBeenCalled();
    wait(100);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('acme');
  });

  it('leaves out spaces at either end, so a space alone starts no new search', () => {
    const { onChange, type, wait } = setup('acme');
    type('acme ');
    wait(500);
    expect(onChange).not.toHaveBeenCalled();
    type('  maya ');
    wait(500);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('maya');
  });

  it('clears the search with Escape', () => {
    const { onChange, box, wait } = setup('acme');
    expect(box).toHaveValue('acme');
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(box).toHaveValue('');
    wait(200);
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('leaves Escape alone when the box is already empty, so it can close what the box sits in', () => {
    const { box } = setup('');
    const escape = fireEvent.keyDown(box, { key: 'Escape' });
    expect(escape).toBe(true);
  });

  it('clears the search with Clear search, which shows only while there is text', () => {
    const { onChange, box, wait } = setup('acme');
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(box).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();
    wait(200);
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('follows the address when it changes the search, with no new search of its own', () => {
    const { onChange, box, view, wait } = setup('acme');
    view.rerender(<SearchBox value="brightwater" onChange={onChange} label="Search deals" />);
    expect(box).toHaveValue('brightwater');
    wait(500);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('says Search when no placeholder is given', () => {
    render(<SearchBox value="" onChange={vi.fn()} label="Search contacts" />);
    expect(screen.getByRole('searchbox', { name: 'Search contacts' })).toHaveAttribute('placeholder', 'Search');
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { currentTheme, switchTheme } from './theme';

const html = document.documentElement;

describe('the mode (SH7)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is light with no data-theme on the page, and dark with data-theme="dark"', () => {
    expect(currentTheme()).toBe('light');
    html.dataset.theme = 'dark';
    expect(currentTheme()).toBe('dark');
  });

  it('switches to dark: the page says so, and the browser remembers it', () => {
    switchTheme('dark');
    expect(html.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('accountable-theme')).toBe('dark');
    expect(currentTheme()).toBe('dark');
  });

  it('switches back to light: the attribute goes, and the browser remembers light', () => {
    switchTheme('dark');
    switchTheme('light');
    expect(html.hasAttribute('data-theme')).toBe(false);
    expect(localStorage.getItem('accountable-theme')).toBe('light');
    expect(currentTheme()).toBe('light');
  });

  it('still switches the page when the browser won’t store the choice', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });
    switchTheme('dark');
    expect(currentTheme()).toBe('dark');
    switchTheme('light');
    expect(currentTheme()).toBe('light');
  });
});

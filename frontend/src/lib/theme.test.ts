import { afterEach, describe, expect, it, vi } from 'vitest';
import { chooseTheme, currentTheme, followDevice } from './theme';

const html = document.documentElement;
const isDark = () => html.dataset.theme === 'dark';

/** A device whose light or dark setting the test controls, and can change while the page is open. */
function device(dark: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    get matches() {
      return dark;
    },
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  vi.spyOn(window, 'matchMedia').mockImplementation((media) => {
    expect(media).toBe('(prefers-color-scheme: dark)');
    return query as unknown as MediaQueryList;
  });
  return {
    turn(next: boolean) {
      dark = next;
      listeners.forEach((listener) => listener());
    },
    listening: () => listeners.size,
  };
}

describe('the theme (SH7)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is System in a new browser, and with a stored value other than light or dark', () => {
    expect(currentTheme()).toBe('system');
    localStorage.setItem('accountable-theme', 'sepia');
    expect(currentTheme()).toBe('system');
  });

  it('switches to Dark and Light at once, and the browser remembers the choice', () => {
    device(false);
    chooseTheme('dark');
    expect(isDark()).toBe(true);
    expect(localStorage.getItem('accountable-theme')).toBe('dark');
    expect(currentTheme()).toBe('dark');
    chooseTheme('light');
    expect(isDark()).toBe(false);
    expect(localStorage.getItem('accountable-theme')).toBe('light');
    expect(currentTheme()).toBe('light');
  });

  it('on System, follows the device, and switches as soon as the device does', () => {
    const phone = device(true);
    chooseTheme('system');
    expect(localStorage.getItem('accountable-theme')).toBe('system');
    expect(isDark()).toBe(true);
    const stop = followDevice();
    phone.turn(false);
    expect(isDark()).toBe(false);
    phone.turn(true);
    expect(isDark()).toBe(true);
    stop();
    expect(phone.listening()).toBe(0);
  });

  it('ignores the device while Light or Dark is chosen', () => {
    const phone = device(false);
    chooseTheme('light');
    const stop = followDevice();
    phone.turn(true);
    expect(isDark()).toBe(false);
    stop();
  });

  it('still switches when the browser won’t store the choice, until the next reload', () => {
    const phone = device(false);
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });
    chooseTheme('dark');
    expect(isDark()).toBe(true);
    expect(currentTheme()).toBe('dark');
    const stop = followDevice();
    phone.turn(true);
    phone.turn(false);
    expect(isDark()).toBe(true);
    stop();
    // Once the browser stores choices again, the stored one counts, so the next test starts afresh.
    setItem.mockRestore();
    chooseTheme('system');
    expect(currentTheme()).toBe('system');
  });

  it('is System when the browser won’t even read storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    });
    expect(currentTheme()).toBe('system');
  });
});

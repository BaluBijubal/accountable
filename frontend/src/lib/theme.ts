/**
 * The theme (SH7): Light, Dark or System, which follows the device's light or dark setting. The page
 * is dark when <html> has data-theme="dark", which switches every token in tokens.css at once. The
 * browser remembers the choice in local storage. A few lines in index.html read it and set
 * data-theme before the app loads, so a dark page never flashes light: they use the same key,
 * values and media query as here.
 */
export type Theme = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'accountable-theme';
const DEVICE_IS_DARK = '(prefers-color-scheme: dark)';

/** A choice the browser wouldn't store, which holds until the next reload. */
let unstored: Theme | undefined;

/** The choice the browser holds. Anything but light or dark, or nothing, means System. */
export function currentTheme(): Theme {
  if (unstored) return unstored;
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage is turned off: System.
  }
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

/** Switches the page to `theme` at once, and remembers it for the next visit. */
export function chooseTheme(theme: Theme): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
    unstored = undefined;
  } catch {
    // The browser won't store it, such as with storage turned off: the choice holds until a reload.
    unstored = theme;
  }
  showTheme();
}

/** Keeps System in step with the device as its setting changes. Returns the function that stops it. */
export function followDevice(): () => void {
  const device = window.matchMedia(DEVICE_IS_DARK);
  const changed = () => {
    if (currentTheme() === 'system') showTheme();
  };
  device.addEventListener('change', changed);
  return () => device.removeEventListener('change', changed);
}

/** Sets data-theme on <html> from the choice, reading the device's setting for System. */
function showTheme(): void {
  const theme = currentTheme();
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia(DEVICE_IS_DARK).matches);
  if (dark) document.documentElement.dataset.theme = 'dark';
  else document.documentElement.removeAttribute('data-theme');
}

/**
 * Light or dark mode (SH7). The page is dark when <html> has data-theme="dark", which switches
 * every token in tokens.css at once. The browser remembers the choice in local storage. A few
 * lines in index.html read it and set data-theme before the app loads, so a dark choice never
 * flashes light: they use the same key and values as here.
 */
export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'accountable-theme';

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

/** Switches the page to `theme` at once, and remembers it for the next visit. */
export function switchTheme(theme: Theme): void {
  if (theme === 'dark') document.documentElement.dataset.theme = 'dark';
  else document.documentElement.removeAttribute('data-theme');
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // The browser won't store it, such as with storage turned off: the switch holds until a reload.
  }
}

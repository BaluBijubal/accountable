# Spec: App shell

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Requirements

### App shell

- **SH1.** Once you're signed in (SI1), every screen has navigation to the five sections: Dashboard, Organizations, Contacts, Deals and Pipeline. The current section is highlighted, and the app opens on the Dashboard.
- **SH2.** Every section and record has its own address: `/`, `/organizations`, `/organizations/:id`, `/contacts`, `/contacts/:id`, `/deals`, `/deals/:id` and `/pipeline`. Refresh, Back and Forward all work. Signed out, each address shows the sign-in screen, and keeps the address for after you sign in (SI1).
- **SH3.** It's designed for screens 1280px wide and up, and nothing overlaps or spills out of its box down to 1024px. There's no phone layout.
  - Below 1360px wide, the navigation rail shrinks to its icons, with the section names as tooltips, so the pipeline's six columns keep their width.
  - Below 1200px wide, the dashboard's headline panels go two by two, the search boxes can shrink, and the board's spacing tightens.
- **SH4.** Opening a record that no longer exists shows "This deal no longer exists" (or "organization" or "contact") with a link back to its section. An unknown address shows "Page not found" with a link to the Dashboard.
- **SH5.** If the backend can't be reached, a message says so, and there's never a blank screen. Under `npm run dev` it says Accountable has stopped and to start it again with `npm run dev`. In the built app it says Accountable can't be reached and to check the internet connection. While the message shows, Accountable checks for the backend every 3 seconds. Once it answers, the message goes and every screen fetches its data again. The built app has a second message of the same kind, for when its sign-in service can't be reached as it opens (SI4).
- **SH6.** If a save fails, the screen goes back to how it was and says what went wrong. Nothing looks saved when it isn't.
- **SH7.** The theme is Light, Dark or System, chosen in the menu (SH10).
  - A new browser starts on System. System follows the device's light or dark setting, and switches as soon as the device does.
  - Choosing a theme switches at once, on the screen you're on, and nothing else changes. The menu stays open, so the others can be tried.
  - The browser remembers the choice, so it survives a refresh, a restart and signing out (concern 16). Accountable opens in the remembered theme, the sign-in screen included, with no flash of the other one. Another open tab switches the next time it loads.
  - Everything follows the theme: every screen, table, chip, chart, dialog, picker, tooltip, menu and message, and the "Accountable has stopped" message (SH5). The rail is Midnight in both modes.
- **SH8.** Once you're signed in, a top bar runs across every screen beside the rail, with the search box on the left and your initials on the right.
- **SH9.** The top bar's search finds organizations, contacts and deals by any part of their name, ignoring case (concern 15).
  - Results show shortly after you stop typing, in three groups, Organizations, Contacts and Deals, with up to 5 in each. A group with no results is left out. Names that start with the text come first, then the rest, each from A to Z.
  - Each result shows its name and a detail: an organization's industry, a contact's organization, and a deal's organization and stage.
  - Clicking a result, or picking it with the arrow keys and Enter, opens its page and clears the box. Escape closes the results.
  - With no results, it says "No matches for "acme"".
- **SH10.** Your initials open a menu. They're the first letters of the first and last words of your name, such as MC for Maya Chen: one letter for a one-word name, or the first letter of your email if you have no display name (PE1). The menu holds:
  - your name and email,
  - the theme: Light, Dark and System, with a tick beside the current one (SH7),
  - Sign out (SI4).

  It works with the keyboard like everything else (QA2). The initials' button carries your name, as its label for screen readers and as a tooltip. If the backend can't say who you are, such as when its database is out of reach, a person icon named "Your account" takes the initials' place, and its menu holds the theme and Sign out. Accountable asks again every 10 seconds, and your initials show once it answers.

## Design

### Frontend

- **Theme** (SH7):
  - `tokens.css` holds the light values on `:root` and the dark ones on `:root[data-theme='dark']`. It sets `color-scheme` to match, so the browser's own date pickers, selects, tick boxes and scrollbars follow too.
  - `lib/theme.ts` keeps the choice in local storage under `accountable-theme`, as `light`, `dark` or `system`. Anything else, or nothing, means `system`, which reads the `prefers-color-scheme` media query and listens for it to change. It sets `data-theme="dark"` on `<html>` when the choice comes out dark, and removes it otherwise. A few lines in `index.html` do the same before the app loads, the media query included, so a dark page never flashes light first. `index.html` also links `tokens.css` and `global.css` itself, rather than the app importing them, so the page has its color from the first frame, not white until the app's script runs. If the browser won't store the choice, the menu still switches the theme until the next reload.
  - The charts and the mark take their colors as `var(--token)`, so the whole page switches with one attribute and no screen is drawn again.
- **Top bar:** `components/TopBar.tsx` holds the search (`TopSearch.tsx`) and the menu (`UserMenu.tsx`).
  - The search is a cmdk list inside a Radix popover, like the pickers. Its box is a plain input inside cmdk's `Command`, rather than cmdk's own input, which always says its list is open: here the list is there only while the results show.
  - It asks `GET /api/search` 200ms after the last key, and never for blank text. Each text keeps its own answer, so an answer for older text never replaces a newer one, and the last answer stays on screen while the next is on its way. The first result is picked each time the results open.
  - The list is as tall as its results need, and scrolls only in a window too short for them.
  - The menu is Radix's dropdown menu, with the theme as a radio group. It's modal, as Radix's menus are: while it's open, the page behind is hidden from screen readers and Tab stays in the menu. The initials show once the backend has said who you are (`GET /api/me`), and nothing shows before it answers. If it fails, `useMe` asks again every 10 seconds (`ASK_AGAIN_EVERY` in `api/me.ts`) while the menu opens from lucide's `User` icon in the same circle. They're an image named after you inside the button, as an avatar is, so the button takes your name from it: as the button's own label, your name would hide its visible text from speech input, which axe checks (WCAG 2.5.3).

### Screens

The chosen design, `docs/mockups/4-chosen-design.html`, sets the layout and look of the shell, the dashboard and the pipeline. The other screens follow it. This section sets what each screen holds.

- **Shell:**
  - A Midnight navigation rail, 216px wide, runs down the left of every screen. It has the Accountable mark and name at the top, then the five sections, each with its icon.
  - Section names are Sea Mist. The current one is a Sea Green pill with Midnight text.
  - The rail is set apart from the page by its color, not by a line. Below 1360px wide it shrinks to its icons, 72px wide (SH3). It's Midnight in both modes.
  - The top bar is 64px high, on the page background with no line under it, and lines up with the page's padding. It stays put while the page scrolls under it. The search box is 360px wide, or narrower below 1200px, with a search icon and the placeholder "Search organizations, contacts and deals". Your initials sit in a 36px Marigold circle with Midnight text, in both modes.
  - The search results and the menu float under the box and the initials, in the panel color on `--shadow-pop`. Group names are labels in `--ink-muted`, and the row picked with the keys or under the pointer is `--hover`. The menu is 240px wide, lined up with the initials' right edge, with a `--line` divider above Sign out.
  - The page title sits at the top left of the page, under the top bar.
- **Messages:** a pill in the panel color, with a Sea Green tick, centred at the bottom of the page and clear of the rail. It goes after a few seconds, or stays until you close it if it offers Undo.

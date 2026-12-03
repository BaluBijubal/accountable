# Spec: App shell

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Requirements

### App shell

- **SH1.** Every screen has navigation to the five sections: Dashboard, Organizations, Contacts, Deals and Pipeline. The current section is highlighted, and the app opens on the Dashboard.
- **SH2.** Every section and record has its own address: `/`, `/organizations`, `/organizations/:id`, `/contacts`, `/contacts/:id`, `/deals`, `/deals/:id` and `/pipeline`. Refresh, Back and Forward all work.
- **SH3.** It's designed for screens 1280px wide and up, and nothing overlaps or spills out of its box down to 1024px. There's no phone layout.
  - Below 1360px wide, the navigation rail shrinks to its icons, with the section names as tooltips, so the pipeline's six columns keep their width.
  - Below 1200px wide, the dashboard's headline panels go two by two, the search box can shrink, and the board's spacing tightens.
- **SH4.** Opening a record that no longer exists shows "This deal no longer exists" (or "organization" or "contact") with a link back to its section. An unknown address shows "Page not found" with a link to the Dashboard.
- **SH5.** If the backend can't be reached, a message says Accountable has stopped and to start it again with `npm run dev`. There's never a blank screen. While the message shows, Accountable checks for the backend every 3 seconds. Once it answers, the message goes and every screen fetches its data again.
- **SH6.** If a save fails, the screen goes back to how it was and says what went wrong. Nothing looks saved when it isn't.
- **SH7.** A toggle at the foot of the rail switches Accountable between light and dark mode.
  - Light mode is the default. In light mode the toggle shows a moon and "Dark mode", and in dark mode a sun and "Light mode". Pressing it switches at once to the mode it names, on the screen you're on, and nothing else changes. It works with the keyboard like any other button (QA2).
  - Below 1360px wide it shows only its icon, with its name as a tooltip, like the sections (SH3).
  - The browser remembers the choice, so it survives a refresh and a restart (concern 16). Accountable opens in the remembered mode, with no flash of the other one. Another open tab switches the next time it loads.
  - Everything follows the mode: every screen, table, chip, chart, dialog, picker, tooltip and message, and the "Accountable has stopped" message (SH5). The rail is Midnight in both modes.
  - It doesn't follow the computer's own light or dark setting.

## Design

### Frontend

- **Mode** (SH7):
  - `tokens.css` holds the light values on `:root` and the dark ones on `:root[data-theme='dark']`. It sets `color-scheme` to match, so the browser's own date pickers, selects, tick boxes and scrollbars follow too.
  - `lib/theme.ts` keeps the choice in local storage under `accountable-theme`, as `light` or `dark`. Anything else, or nothing, means light. It sets `data-theme` on `<html>`, and a few lines in `index.html` do the same before the app loads, so a dark choice never flashes light first. `index.html` also links `tokens.css` and `global.css` itself, rather than the app importing them, so the page has its color from the first frame, not white until the app's script runs. If the browser won't store the choice, the toggle still works until the next reload.
  - The charts and the mark take their colors as `var(--token)`, so the whole page switches with one attribute and no screen is drawn again.

### Screens

The chosen design, `docs/mockups/4-chosen-design.html`, sets the layout and look of the shell, the dashboard and the pipeline. The other screens follow it. This section sets what each screen holds.

- **Shell:**
  - A Midnight navigation rail, 216px wide, runs down the left of every screen. It has the Accountable mark and name at the top, then the five sections, each with its icon.
  - Section names are Sea Mist. The current one is a Sea Green pill with Midnight text.
  - The rail is set apart from the page by its color, not by a line. Below 1360px wide it shrinks to its icons, 72px wide (SH3).
  - The rail is Midnight in both modes. The light and dark toggle sits at its foot, styled like a section but never highlighted (SH7).
  - The page title sits at the top left of the page.
- **Messages:** a pill in the panel color, with a Sea Green tick, centred at the bottom of the page and clear of the rail. It goes after a few seconds, or stays until you close it if it offers Undo.

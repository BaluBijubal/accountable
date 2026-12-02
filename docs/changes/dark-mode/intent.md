# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section.

The toggle sits at the foot of the navigation rail, which is on every screen. It shows an icon and "Dark mode" or "Light mode". When the rail shrinks to its icons below 1360px, the toggle shows only its icon, with the name as a tooltip.

## Constraints

- Light mode stays the default, and the app remembers the choice in the browser (localStorage). It survives a refresh and a restart. Nothing changes on the backend, and a different browser starts in light mode.
- Light mode looks exactly as it does today, apart from the toggle.
- Colors stay in one place, as tokens, with no scattered overrides.
- Text in dark mode meets the same contrast rules as spec.md.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.
4. In dark mode, as in light mode, every screen and dialog shows no console errors or warnings, and axe finds no serious or critical problems (the checks in `09-console`).

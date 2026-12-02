# Plan: dark mode

This builds what `intent.md` asks for, as `docs/spec.md` now describes it: SH7, concerns 16 to 19, the Color tokens table and the Dark mode section. Nothing changes on the backend, and there's no new dependency.

The work has two halves. First, every color in the frontend becomes a token, with light mode unchanged to the pixel. Today 73 raw colors sit in 20 files outside `tokens.css`. Second, the tokens get dark values, and the toggle switches between the two sets.

## Files that change

### New

| File | What it holds |
|---|---|
| `frontend/src/lib/theme.ts` | The mode. `currentTheme()` reads `data-theme` on `<html>`. `switchTheme()` sets it and stores the choice under `accountable-theme`, and carries on if the browser won't store it. |
| `frontend/src/lib/theme.test.ts` | Its unit tests |
| `frontend/src/components/ThemeToggle.tsx` | The toggle: a moon and "Dark mode", or a sun and "Light mode", with its name as a tooltip when the rail is narrow |
| `frontend/src/components/ThemeToggle.test.tsx` | Its unit tests |
| `frontend/src/styles/tokens.test.ts` | Guards for the tokens: no raw colors outside `tokens.css`, every `var(--…)` defined, and the contrast pairs of QA3 in both modes |
| `e2e/10-dark-mode.spec.ts` | The toggle end to end (success criterion 2) |
| `docs/changes/dark-mode/dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, `pipeline-dark.png` | The screenshots (success criterion 3) |

### Changed: the mode and the rail

| File | Change |
|---|---|
| `frontend/index.html` | A few lines before the app's script: if the stored choice is `dark`, set `data-theme="dark"` on `<html>`, so a dark choice never flashes light |
| `frontend/src/styles/tokens.css` | The new tokens from the spec's tables, such as `--rail`, `--on-bright`, `--inverse`, `--field-line`, `--focus`, `--edge` and the shadows. Then a `:root[data-theme='dark']` block with the dark values and `color-scheme: dark`. The light values stay exactly as they are. |
| `frontend/src/styles/global.css` | The focus ring reads `--focus` |
| `frontend/src/components/Shell.tsx`, `Shell.module.css` | The toggle at the foot of the rail, styled like a section but never highlighted. The rail reads `--rail` and `--rail-hover`, and the current section's text reads `--on-bright`. |
| `frontend/src/components/Shell.test.tsx` | The toggle is in the rail, after the sections |
| `frontend/src/test/setup.ts` | After each test, clear local storage and `data-theme`, so no test passes its mode to the next |

### Changed: raw colors into tokens

Each raw color moves to the token the spec's table names for its use. Midnight does four jobs today, so four tokens take them over: the rail becomes `--rail`; tooltips, the pager's current page and the + button's hover become `--inverse` and `--on-inverse`; text on Sea Green, Marigold and Coral becomes `--on-bright`; and white text on strong fills becomes `--on-strong`.

| File | Tokens it takes |
|---|---|
| `frontend/src/lib/stages.ts` | Each stage's and status's color, tint, band and band ink become `var(--stage-…)`, `var(--tint-…)`, `var(--on-bright)`, `var(--on-strong)` and `var(--on-inverse)` |
| `frontend/src/components/Mark.tsx` | `--primary` and `--on-bright` |
| `frontend/src/components/Button.module.css` | The main button's text `--on-bright`; secondary hover `--hover-button`; danger `--on-strong` and `--alert-strong-hover`; the icon buttons' tooltip and the light tone's hover `--inverse` and `--on-inverse`; the danger tone's hover `--tint-alert-hover` |
| `frontend/src/components/Chip.module.css` | `--on-strong` |
| `frontend/src/components/Dialog.module.css` | `--scrim` |
| `frontend/src/components/BackendDown.module.css` | `--veil`, `--on-strong`, and the badge's ring `--panel` |
| `frontend/src/components/Messages.module.css` | The tick's `--on-bright`, and the error icon's `--on-strong` |
| `frontend/src/components/Picker.module.css` | `--field-line` |
| `frontend/src/components/Table.module.css` | `--field-line`, `--placeholder`, `--track`, `--hover`, `--tint-pending`, `--ink-disabled`, and the current page's `--inverse` and `--on-inverse` |
| `frontend/src/components/Timeline.module.css` | `--tint-alert` |
| `frontend/src/components/Tooltip.module.css` | `--inverse` and `--on-inverse` |
| `frontend/src/forms/Form.module.css` | `--field-line` and `--placeholder`. The select's arrow becomes a mask painted in `--ink-muted`, since a color inside an image URL can't read a token. |
| `frontend/src/screens/Dashboard/Dashboard.module.css` | The chart tooltip's `--inverse` and `--on-inverse`; the tick boxes' `--control-line`, `--panel` and `--tint-new-soft` |
| `frontend/src/screens/Dashboard/ChartTooltip.tsx` | The axis labels' `--ink-muted` |
| `frontend/src/screens/Dashboard/RevenueChart.tsx` | The bars, labels, stripes (`--stripe`), gridlines and hover band (`--chart-hover`) |
| `frontend/src/screens/Dashboard/DealsWonChart.tsx` | The line, the dots' rings in `--panel`, the label, the gridlines and the hover line (`--field-line`) |
| `frontend/src/screens/Dashboard/Funnel.tsx` | The text on an empty band (`--ink-muted`) and the gaps (`--panel`) |
| `frontend/src/screens/Pipeline/Pipeline.module.css` | `--shadow-card-hover` and `--drop-gap` |
| `frontend/src/screens/RecordPage.module.css` | `--hover` |

### Changed: end-to-end tests and docs

| File | Change |
|---|---|
| `e2e/fixtures.ts` | A `mode` option, light by default. In dark mode, a script stores `dark` before every page loads. |
| `e2e/07-screens.spec.ts` | Every screen in both modes. The light files keep their names, and the dark ones end in `-dark.png`. The rail test also checks that the toggle shrinks to its icon with a tooltip below 1360px. |
| `e2e/09-console.spec.ts` | Both tests, screens and dialogs, in both modes |
| `docs/spec.md` | It already describes dark mode. It gets corrected if a value changes during the build. |
| `docs/STATUS.md` | A line after each phase |

### Not changed

The backend, the API and the database; `package.json` and both lockfiles; `docs/TECH_STACK.md`; and `frontend/public/favicon.svg`, the browser tab's icon, which is the same in both modes.

## Order of work

Each phase starts with its tests, where it has any, and ends with `npm run check:quick` passing and a line in `docs/STATUS.md`. Phases 1 to 3 also end with the light check from Phase 0 showing no change.

### Phase 0: Record light mode as it is

1. On the starting commit, before anything changes, take pictures of light mode: every screen at 1520px and 1280px. Also take the states a screen alone misses: a table row and a card on hover, an icon button's tooltip, the chart tooltip, the deal form, the delete dialog, an open picker and a message.
2. Do it with a throwaway Playwright check in `tmp/light-check/`, which git ignores. It has its own config, which reuses the end-to-end servers, and uses `toHaveScreenshot` with motion off. Run it once with `--update-snapshots` to keep the pictures. Every later run compares against them pixel for pixel.
3. The sample data and the dashboard's date move with the day. If the day changes, take the pictures again from the starting commit in a git worktree.

### Phase 1: Every color becomes a token, light mode only

1. Write `tokens.test.ts` first: no raw color outside `tokens.css`, and every `var(--…)` defined. It fails on the 73 raw colors.
2. Add the new tokens to `tokens.css` with their light values from the spec's tables. No dark values yet.
3. Move every raw color to its token, file by file, as listed above, splitting Midnight's four jobs as described there.
4. `lib/stages.ts` and the chart files pass `var(--…)` strings, so Recharts and the SVGs read the tokens.
5. The select's arrow becomes a mask, painted with `background-color: var(--ink-muted)`.
6. Done when `tokens.test.ts` and every existing test pass, and the light check matches to the pixel.

### Phase 2: The dark values and the switch underneath

1. Write `theme.test.ts`, then `lib/theme.ts`.
2. `test/setup.ts` clears local storage and `data-theme` after each test.
3. `tokens.css` gets its dark block, with the spec's dark values, the dark shadows and `color-scheme: dark`.
4. `index.html` gets the few lines that set `data-theme` before the app loads.
5. `tokens.test.ts` gains the contrast pairs of QA3, checked in both modes.
6. Look at everything in dark mode. Store `dark` by hand in Chrome's DevTools, reload, and go through every screen, dialog, picker, message, tooltip and chart, plus the "Accountable has stopped" message.
7. Tune any value that looks wrong. The Marigold and Coral tints are the likeliest. Keep every contrast pair passing, and change the spec's tables to match.
8. Done when the unit tests pass, the light check still matches, and no screen has a patch left in light colors.

### Phase 3: The toggle

1. Write `ThemeToggle.test.tsx` and the new `Shell.test.tsx` cases first.
2. Build `ThemeToggle.tsx` on `lib/theme.ts` and the existing `Tooltip`. `Shell` puts it at the foot of the rail, below the sections, so nothing above it moves.
3. Done when the unit tests pass, the light check matches with only the toggle's box masked at both widths, and the toggle works on every screen by hand.

### Phase 4: End to end in both modes

1. `e2e/fixtures.ts` gets the `mode` option.
2. `07-screens` and `09-console` run in both modes.
3. Fix whatever axe finds in dark mode by changing a token's value, never the rule. Change the spec to match.
4. Write `10-dark-mode`.
5. Measure how much longer `npm test` takes, and note it in `docs/STATUS.md`.
6. Done when the full `npm run check` passes.

### Phase 5: Finish

1. Copy the 1520px screenshots of the dashboard and the pipeline, in both modes, from `test-results/screens/` to `docs/changes/dark-mode/`, under the four names above.
2. Compare `tokens.css` with the spec's tables value by value, and fix whichever is wrong.
3. Do the hand check (see Proof), in both modes.
4. Run `npm run check` one last time and update `docs/STATUS.md`.

## Risks

1. **Light mode could change by accident in Phase 1.** 73 values move by hand, and some are nearly the same: `--hover` is `#F7FAFA` and `--hover-button` is `#F6F9FA`. A `var()` naming a token that doesn't exist fails silently, and the color just goes missing.
   - `tokens.test.ts` catches an undefined token.
   - The light check catches any changed pixel, hover states included.
2. **SVG attributes may not take `var()` everywhere.** Recharts writes colors as SVG attributes. Chrome resolves `var()` there, but a place that doesn't, such as inside the stripe pattern, would draw black.
   - The light check after Phase 1 shows it.
   - The fix is to pass the color through `style` instead.
3. **Light mode could flash on load.** The lines in `index.html` must run before the first paint, and must agree with `lib/theme.ts` on the key and the value. They're two copies of one rule, and Vitest can't see `index.html`.
   - `10-dark-mode` holds the app's own script back and checks that the page is already dark.
   - Switching, then reloading, proves the two copies agree.
4. **Nobody has seen the dark values yet.** They were worked out for contrast with a script, and the Marigold and Coral tints may look muddy on the teal page.
   - Phase 2 looks at every screen by eye.
   - `tokens.test.ts` checks the contrast pairs, and axe checks the screens in Phase 4.
   - Phase 5 brings the spec back in line with whatever changed.
5. **Black on black.** A dialog, a picker or a dragged card could lose its edge on black, and shadows barely show in dark mode. The spec's answer is `--edge` (concern 18). Phase 2 checks each one by eye, a picker inside a dialog included.
6. **Chrome draws its own controls.** Date pickers, select menus, tick boxes and scrollbars follow `color-scheme`, but their dark look is Chrome's, not the brand's. The hand check looks at them, and anything that clashes goes in `docs/STATUS.md`.
7. **Libraries could bring colors of their own.** Messages use Sonner unstyled, with our own classes, and Radix and cmdk set no colors. The raw-color guard only covers our own code, though, so the dark pass in Phase 2 looks at each one.
8. **Tests could leak their mode.** jsdom keeps local storage between the tests in one file. `test/setup.ts` clears it, and `data-theme`, after each test.
9. **The end-to-end tests take longer.** `07-screens` and `09-console` run twice, which adds to `npm run check` locally and on CI. Phase 4 measures how much and records it.
10. **The toggle could crowd a short window.** The rail hides what overflows, so on a short window the toggle could be clipped or crowd the sections. The hand check tries 1024px by 640px.
11. **The light check is a one-off tool, not a test.** Its pictures depend on Windows, Chrome and the day's sample data, so it lives in `tmp/` and is never committed. The end-to-end tests stay the lasting proof.

## Proof

### Unit tests (Vitest)

- **`lib/theme.test.ts`:**
  - With no `data-theme`, the mode is light. With `data-theme="dark"`, it's dark.
  - Switching to dark sets `data-theme="dark"` and stores `dark`. Switching back removes the attribute and stores `light`.
  - If local storage throws, switching still changes the page.
- **`components/ThemeToggle.test.tsx`:**
  - In light mode, it's a button named "Dark mode", with a moon.
  - Pressing it makes the page dark and stores the choice, and the button becomes "Light mode", with a sun. Pressing again goes back.
  - Enter and Space work it from the keyboard.
  - Below 1360px, its name shows only as a tooltip.
- **`components/Shell.test.tsx`:** the toggle is in the rail, after the five sections.
- **`styles/tokens.test.ts`:**
  - No file in `frontend/src` holds a raw color (hex, `rgb()` or `rgba()`), except `tokens.css` and the tests.
  - Every `var(--name)` in `frontend/src` is defined in `tokens.css`.
  - The dark block only sets tokens that light mode also has.
  - In both modes these pairs are 4.5:1 or more: `--ink` and `--ink-muted` on `--page` and `--panel`; `--ink` and `--ink-muted-strong` on every tint and on `--track`; each text shade on `--panel`; `--on-inverse` on `--inverse`; `--on-strong` on `--info-strong` and `--alert-strong`; `--on-bright` on Sea Green, Marigold and Coral; and `--mist` on `--rail`.
- Every existing unit test keeps passing as it is. None of them checks a color value today.

### End-to-end tests (Playwright)

- **`10-dark-mode`** (new, success criterion 2):
  - A new browser opens the dashboard in light mode, and the toggle is named "Dark mode".
  - Pressing it turns the page dark at once: `data-theme` is `dark`, and the page background is `#04232E`. The toggle is now named "Light mode".
  - Every section stays dark as you move through the rail.
  - After a reload it's still dark. With the app's own script held back, the page is already dark, so the lines in `index.html` do it on their own.
  - Pressing it again goes back to light, and a reload stays light.
  - A stored value other than `light` or `dark` opens in light mode.
- **`07-screens`:** every screen at 1520px and 1280px, in both modes. Below 1360px, the toggle shows only its icon, with its name as a tooltip.
- **`09-console`** (success criterion 4): every screen, form and dialog in both modes, with no console errors or warnings and no serious or critical problems from axe.
- Every other end-to-end test keeps passing as it is, in light mode.

### Checks outside `npm test`

- **The light check** (the constraint that light mode looks as it does today): Phase 0's pictures match to the pixel after Phases 1, 2 and 3, with only the toggle masked.
- **The screenshots** (success criterion 3): the four files in `docs/changes/dark-mode/`.
- **`npm run check`** passes (success criterion 1).
- **No new dependency:** `git diff main -- package.json package-lock.json pyproject.toml uv.lock` is empty.
- **The hand check,** in Chrome with the console open, in both modes:
  - Every screen.
  - A card dragged, and moved with the keyboard.
  - Each form, the delete dialog, a picker inside a form, "Discard changes?", and a date picker and select.
  - The tooltips, and a message with Undo.
  - The "Accountable has stopped" message, with the backend stopped.
  - Switching modes on every screen, and a reload in dark mode with no flash.
  - The narrow rail at 1280px, and a short window of 1024px by 640px.

### How the proof covers the intent

| Intent | Proved by |
|---|---|
| Light mode is the default, and the choice is remembered | `10-dark-mode`, `theme.test.ts` |
| Light mode looks exactly as it does today, apart from the toggle | The light check |
| Colors stay in one place, as tokens | `tokens.test.ts`: no raw colors, and every token defined |
| Dark text meets the spec's contrast rules | `tokens.test.ts` contrast pairs, and axe in `09-console` |
| Charts, dialogs and messages follow the mode | `07-screens` dark pictures, `09-console` dialogs, the hand check |
| No new dependencies | The `git diff` above |
| Success criteria 1 to 4 | `npm run check`, `10-dark-mode`, the four screenshots, `09-console` in both modes |

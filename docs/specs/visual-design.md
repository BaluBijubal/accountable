# Spec: Visual design

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Design

### Visual design

#### Color tokens

Every color is one of these tokens, in `tokens.css`, with a value for each mode. "Same" means the dark value is the light one. The stage colors and their tints are under [Stage and status colors](#stage-and-status-colors).

| Token | Light | Dark | Use |
|---|---|---|---|
| `--page` | `#F0F4F5` | `#04232E` | page background |
| `--panel` | `#FFFFFF` | `#000000` | panels, cards, dialogs, pickers, messages, inputs |
| `--ink` | `#073B4C` | `#CDD8DB` | main text: Midnight, or Sea Mist in dark mode (12.1:1 on white; 14.4:1 on black, 11.2:1 on the dark page) |
| `--ink-muted` | `#52717C` | `#8DA5AD` | secondary text and labels (5.2:1 on white, 4.7:1 on the page; 8.1:1 on black, 6.3:1 on the dark page) |
| `--ink-muted-strong` | `#44616B` | `#A9BCC2` | muted text on tints and grey tracks, where `--ink-muted` falls below 4.5:1: the pipeline's column headings, the status filter's counts (4.7:1 or more on every tint; 5.0:1 or more in dark mode) |
| `--line` | `#E3EAEC` | `#1B3742` | dividers inside panels, chart gridlines, the probability bar's track, behind icon buttons on hover |
| `--field-line` | `#C9D5D9` | `#3E5A64` | the edge of inputs and pickers, the deals-won chart's hover line |
| `--control-line` | `#8FA4AB` | `#4A6670` | the edge of the dashboard's tick boxes (3.4:1 on black) |
| `--placeholder` | `#7B949C` | `#6B858D` | placeholder text in inputs |
| `--ink-disabled` | `#9DB0B6` | `#4A6670` | the pager's Previous and Next when they can't be used |
| `--select-arrow` | the arrow in `#52717C` | the arrow in `#8DA5AD` | a select's arrow, an image drawn in `--ink-muted`. An image can't read a token, so it carries its own copy, and `tokens.test.ts` checks the two match |
| `--rail` | `#073B4C` | same | the rail: Midnight in both modes |
| `--rail-hover` | `rgba(205, 216, 219, 0.09)` | same | a section in the rail on hover |
| `--mist` | `#CDD8DB` | same | Sea Mist: the rail's section names (8.3:1 on Midnight) |
| `--primary` | `#06D6A0` | same | Sea Green: main buttons, the current section, the mark |
| `--primary-hover` | `#05C493` | same | main buttons on hover |
| `--secondary` | `#FFC145` | same | Marigold: your initials in the top bar |
| `--tertiary` | `#F78C6B` | same | Coral |
| `--on-bright` | `#073B4C` | same | Midnight text on Sea Green (6.4:1), Marigold (7.5:1) and Coral (5.1:1), in both modes: main buttons, the current section, the message tick, the funnel's bands, the mark, your initials |
| `--info` | `#118AB2` | same | Cerulean: fills and chart lines |
| `--alert` | `#EF476F` | same | Raspberry: fills and alert dots |
| `--info-strong` | `#1080A6` | same | Cerulean under small white text (4.5:1) |
| `--alert-strong` | `#D23E62` | same | Raspberry under small white text: Delete, Late, Overdue (4.6:1) |
| `--alert-strong-hover` | `#BE3558` | same | Delete on hover (5.5:1 under white) |
| `--on-strong` | `#FFFFFF` | same | white text on `--info-strong` and `--alert-strong`, in both modes (concern 3) |
| `--inverse` | `#073B4C` | `#CDD8DB` | tooltips, the pager's current page, a column heading's + button on hover: Midnight, or Sea Mist in dark mode |
| `--on-inverse` | `#FFFFFF` | `#073B4C` | text on `--inverse` (12.1:1; 8.3:1) |
| `--on-inverse-muted` | `#CDD8DB` | `#2C4751` | a second line on `--inverse`, such as the figures in the chart tooltip (8.3:1; 6.8:1) |
| `--focus` | `#1080A6` | `#70B9D1` | the focus ring, except in the rail, where it's `--primary` (9.6:1 on black) |
| `--green-text` | `#047E5E` | `#5DE4C1` | Sea Green as text (5.1:1 on white; 13.3:1 on black) |
| `--marigold-text` | `#8C6A26` | `#FFD786` | Marigold as text (5.0:1 on white; 15.3:1 on black) |
| `--coral-text` | `#A34A2E` | `#FAB49F` | Coral as text: the stage-change icon in timelines (5.9:1 on white, 4.8:1 on its tint; 12.1:1 on black, 8.3:1 on its tint) |
| `--info-text` | `#0F789B` | `#70B9D1` | Cerulean as text and links (5.0:1 on white; 9.6:1 on black, 7.4:1 on the dark page) |
| `--alert-text` | `#C63B5C` | `#F587A1` | Raspberry as text: late dates, overdue counts (5.0:1 on white; 8.9:1 on black) |
| `--lost` | `#7D939B` | same | the Lost stage |
| `--tint-neutral` | `#E3EAEC` | `#1C3943` | neutral chips and the note icon's background |
| `--tint-alert` | `#FDEEF2` | `#332A3B` | an overdue follow-up in a timeline |
| `--tint-alert-hover` | `#FBE4EA` | `#341019` | behind a Delete icon button on hover |
| `--tint-new-soft` | `#E6FBF5` | `#011A13` | a tick box on hover |
| `--tint-pending` | `#F4FBF8` | `#00110D` | a table row while its change saves |
| `--hover` | `#F7FAFA` | `#071F27` | a table row, or a stage on a deal's page, on hover; a search result or menu item under the pointer or picked with the keys |
| `--hover-button` | `#F6F9FA` | `#071F27` | a secondary button on hover |
| `--track` | `#E2E9EB` | `#18353F` | the status filter's track |
| `--stripe` | `#B4F2E1` | `#024B38` | the stripes on this month's revenue bar |
| `--chart-hover` | `rgba(7, 59, 76, 0.05)` | `rgba(205, 216, 219, 0.06)` | the band behind the hovered month in the revenue chart |
| `--chart-hover-edge` | `#CCCCCC` | `--line` | the edge of that band, which Recharts draws in `#CCCCCC` unless told otherwise |
| `--drop-gap` | `rgba(7, 59, 76, 0.07)` | `rgba(205, 216, 219, 0.08)` | the gap where a dragged card will land |
| `--scrim` | `rgba(7, 59, 76, 0.32)` | `rgba(0, 0, 0, 0.6)` | behind a dialog |
| `--veil` | `rgba(240, 244, 245, 0.94)` | `rgba(4, 35, 46, 0.94)` | behind the "Accountable has stopped" message |
| `--edge` | `transparent` | `#2F4B55` | the thin edge of floating things in dark mode (concern 18; 2.3:1 on black) |

In dark mode, `--ink` is 6.8:1 or more on every tint, and `--ink-muted-strong` 5.0:1 or more.

#### Stage and status colors

The tokens are `--stage-new` to `--stage-lost` for the colors and `--tint-new` to `--tint-lost` for the tints.

| Stage | Color | Tint, for column headings and chips | Dark tint |
|---|---|---|---|
| New | Sea Green | `#D2F7ED` | `#044745` |
| Qualified | Marigold | `#FFF0D0` | `#403011` |
| Proposal | Coral | `#FDE3DA` | `#3E231B` |
| Negotiation | Cerulean | `#D3E9F1` | `#073848` |
| Won | Midnight; Sea Mist in dark mode | `#D0DCE0` | `#2C4751` |
| Lost | `--lost` grey | `#E3E9EB` | `#1C3944` |

This follows concern 1. Statuses are Lead (Marigold), Qualified (Cerulean) and Customer (Sea Green). Each dark tint is its color at 20% over the dark page, except Marigold's and Coral's, which are 25% over black: over the teal page they turned olive and grey.

- Stage and status chips are a tint of their color (about 20%), with `--ink` text and a solid dot. The name always carries the meaning, and the color only helps.
- Late and Overdue chips are solid `--alert-strong` with white text, so they stand out, in both modes.
- A follow-up in a timeline sits on a tint, `--tint-new` once done and `--tint-alert` when overdue, with `--ink` text. In light mode the brand's text shades, such as `--green-text`, fall below 4.5:1 on their own tints (QA3).
- A stage color is never a border on one edge of a card.

#### Dark mode

Dark mode changes colors only. The layout, type, shapes and motion are the same in both modes, and the values are in the two tables above.

- **Surfaces come from the brand:** the page is `#04232E`, and panels, cards, dialogs, pickers, messages and inputs are black. Text is Sea Mist, the brand's ink on dark backgrounds (concern 17).
- **Some things are the same in both modes:** the Midnight rail with its Sea Mist names and Sea Green current section, the mark, and every brand fill with its text. That's Midnight on Sea Green, Marigold and Coral, and white on `--info-strong` and `--alert-strong` (concern 3).
- **Won turns Sea Mist,** since Midnight would vanish on black (concern 1). The funnel's Won band is Sea Mist with Midnight text.
- **The text shades are lighter,** as the brand asks for Sea Green and Marigold on dark backgrounds. Each is its brand color mixed toward white: 35%, or 40% for Cerulean.
- **Tints** are each color at 20% over the dark page, or 25% over black for Marigold and Coral, with Sea Mist text.
- **Tooltips,** the pager's current page and a column heading's + button on hover swap to Sea Mist with Midnight text (`--inverse`).
- **Shadows are black,** and floating things carry a thin `--edge` line, since a black shadow doesn't show on black (concern 18).
- **The browser's own controls,** such as date pickers, selects, tick boxes and scrollbars, follow the mode through `color-scheme`.

#### Type

| Use | Font | Size and weight |
|---|---|---|
| Page titles | Instrument Sans | 28px, 600 |
| Panel and section titles | Instrument Sans | 16px, 600 |
| Body and table text | Instrument Sans | 14px, 400, line height 1.5 |
| Labels and column headings | Instrument Sans | 12px, 500, `--ink-muted` |
| Your initials in the top bar | Instrument Sans | 13px, 600 |
| Headline figures | JetBrains Mono | 30px, 500 |
| The pipeline's board figures | JetBrains Mono | 20px, 500 |
| A card's value and a column's total | JetBrains Mono | 15px, 600 |
| Other money, counts, percentages and dates in tables, cards and charts | JetBrains Mono | 12 to 13px, tabular figures |
| A single accent line, such as the dashboard's date line | Instrument Serif | 20px, italic |

#### Shapes and spacing

- Panels have 16px rounded corners and no outline, and sit on the page background. Cards have 12px corners, inputs and buttons 10px, and chips are fully rounded.
- Panels have no shadow. Cards have a very soft one, a little more on hover, and a dragged card has a stronger one. Dialogs, pickers, messages and tooltips float on `--shadow-pop`. Each shadow is a token:

  | Token | Light | Dark |
  |---|---|---|
  | `--shadow-card` | `0 1px 2px rgba(7, 59, 76, 0.08)` | `0 1px 2px rgba(0, 0, 0, 0.5)` |
  | `--shadow-card-hover` | `0 2px 6px rgba(7, 59, 76, 0.12)` | `0 0 0 1px var(--line), 0 2px 6px rgba(0, 0, 0, 0.6)` |
  | `--shadow-lifted` | `0 24px 36px -14px rgba(7, 59, 76, 0.5)` | `0 0 0 1px var(--edge), 0 24px 36px -14px rgba(0, 0, 0, 0.8)` |
  | `--shadow-pop` | `0 16px 40px -12px rgba(7, 59, 76, 0.45)` | `0 0 0 1px var(--edge), 0 16px 40px -12px rgba(0, 0, 0, 0.7)` |
- Spacing is on a 4px grid. Panels have 24px of padding, with 24px gaps between them.
- Gradients are used at most once, if a mockup earns it. There are no lines on one edge of a panel and no single line across the top of the page.

#### Charts

- **Revenue won:** Sea Green bars with 6px rounded tops. This month's bar is striped and marked "So far". Only the best month carries its value on top.
- **Deals won:** a Cerulean line, 2px, with a dot on each month, ringed in the panel color. The line to this month is dashed, and its dot is hollow, because the month isn't over. The best finished month carries its count on top (the latest, if several tie). On the narrow chart, months are single letters.
- Gridlines are horizontal only, in `--line`. Axis labels are 11 to 12px in `--ink-muted`.
- Money on axes is shortened but always has its currency: $120K, $1.2M. Tooltips and labels show the exact amount: $121,450.
- Hovering over a month, a funnel band or a band segment shows its exact figures in an `--inverse` tooltip: Midnight, or Sea Mist in dark mode.
- **Sales funnel:** a centred funnel of five bands, New to Won, with a small gap between them.
  - Each band narrows from its own stage's value at the top to the next stage's at the bottom. Won is a straight-sided block at the foot.
  - The value is written inside each band: in Midnight on Sea Green, Marigold and Coral, in white on Negotiation (`#1080A6`), and in `--on-inverse` on Won, which is white on Midnight, or Midnight on Sea Mist in dark mode.
  - The stage's dot, name and deal count sit on the left. The share of the stage before ("88%, of New") sits on the right.
- The open pipeline band uses the stage colors with a 2px gap in the panel color between segments, and its legend names each one.

#### Motion

Moves take 150 to 200ms and ease out: cards settle into place, dialogs fade and scale in slightly. Figures change straight away, with no counting animation. All motion is switched off for anyone who has asked their computer for reduced motion. Switching the theme is instant, with no fade.

#### Words

- Plain business English, with short labels and no exclamation marks.
- Buttons: Add deal, Log activity, Save, Cancel, Edit, Delete, Show more, Clear search, Sign in, Sign out. The theme's choices are Light, Dark and System.
- A person is named by their display name, or by their email if they have none. The sample data is named "Sample data", in the same place.
- Money is always shown with its currency, in whole dollars: $12,500. Percentages are written like 75%.
- Dates: Dec 1, 2026. Times: Dec 1, 2026 at 3:20 PM, everywhere, Recent activity included. Follow-ups: Due today, Due tomorrow, Due in 3 days, 1 day overdue, 2 days overdue.
- Stage and status names are capitalized on chips and column headings, and lowercase in sentences ("Maya Chen is now a customer").
- Error messages say what happened and what to do: "Couldn't save the deal. Check that Accountable is still running, then try again."

### Mockups

`docs/mockups/` holds four mockups of the dashboard and the pipeline, each with a Playwright screenshot beside it. They share one set of sample data, in `shared.js`, so their figures match.

| Mockup | What it tried |
|---|---|
| `1-midnight-rail` | A Midnight rail on the left and a calm, even grid. The funnel is horizontal bars, and the board's columns sit on a grey tint. |
| `2-flow` | A white top bar and figures straight on the page. The funnel is a full-width hero flowing left to right. The board has tinted column headings and roomier cards with a probability bar. |
| `3-desk` | A Midnight top band, the day's follow-ups in a column on the left, solid brand-colored tiles, a classic centred funnel, and a dense board. |
| `4-chosen-design` | The chosen design, below. |

### Chosen design

The project owner chose `docs/mockups/4-chosen-design.html`, which combines three of the mockups:

- **Mockup 1 as the base:** the Midnight rail, and the dashboard's layout and panels.
- **Mockup 2's pipeline:** the board's figures beside the title, column headings in tinted blocks with a + button, columns straight on the page, and roomier cards with a probability bar. Its centred white message is used across the app.
- **Mockup 3's sales funnel:** the centred funnel, in place of mockup 1's horizontal bars.

What each part brings:

- **The rail** keeps the five sections in view at all times, with room to grow when Accountable becomes a Business OS with more sections.
- **The funnel** reads as a funnel at a glance, and shows how much value each stage carries on to the next.
- **The pipeline's cards** show each deal's chance of closing without anyone reading a number. The tinted headings link each column to its stage color without taking it over.

Where the app differs from the mockup, on purpose:

- **Funnel color:** the funnel's Negotiation band uses the darker Cerulean (`#1080A6`), because it carries white text (concern 3).
- **Late chip:** it sits beside the value, not the date, so the close date stays on one line in a narrow column.
- **Buttons:** the pipeline's buttons use the app's 10px corners in place of mockup 2's pills, and its cards use the app's 12px corners.
- **Legend:** the open pipeline legend is an even two-by-two grid with the values lined up.
- **Narrow screens:** the rail shrinks to its icons below 1360px, so the six columns keep their width beside it (SH3).
- **Muted text on tints:** the column headings' muted text uses `--ink-muted-strong`, for contrast (QA3).
- **Times:** Recent activity shows "Dec 1, 2026 at 3:20 PM", where the mockup has "Today, 10:42 AM".
- **Dark mode:** the mockup is light only. Dark mode keeps its layout, with the colors under [Dark mode](#dark-mode) (concern 19).
- **Top bar:** the mockup has none. The search box and your initials sit in a bar above the page title, on the page background with no line under it, and the theme moved from the foot of the rail into the menu (see [Screens](shell.md#screens)).
- **Sign in:** the mockup has no sign-in screen. It's one panel in the app's style (see [Sign-in and people](people.md#screens)).

Where the spec and the mockup differ, the spec wins, and the mockup gets corrected.

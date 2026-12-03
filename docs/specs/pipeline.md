# Spec: Pipeline and stage changes

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Requirements

### Stage changes

These apply wherever the stage changes: on the board, in the deal form or on the deal's page.

- **ST1.** A deal that moves takes the new stage's usual probability: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100% and Lost 0%. A probability typed in by hand stays until the next stage change.
- **ST2.** Moving to Won or Lost sets the close date to today. It can still be edited afterwards.
- **ST3.** Moving to Won makes the main contact a customer if they weren't one already. An automatic entry on the contact says "Became a customer when Brightwater annual subscription was won". A deal with no main contact changes no contact. Moving out of Won leaves the contact as they are.
- **ST4.** Every stage change adds an automatic entry on the deal, dated now, such as "Moved from Proposal to Negotiation".
- **ST5.** A deal added straight into Won or Lost gets today as its close date. Added into Won, it also makes its main contact a customer, as in ST3. It gets no stage-change entry.
- **ST6.** Moving out of Won or Lost keeps the close date as it is.
- **ST7.** Each move updates the deal's furthest stage (concern 2).

### Pipeline

- **PL1.** There are six columns, in stage order. The open columns show every open deal. The Won and Lost columns show the deals whose close date is in the last 30 days, and say "Last 30 days". Older won and lost deals are still in the Deals table and on the dashboard.
- **PL2.** A card shows the deal's name, organization ("No organization" if none), value, close date and probability. The probability also shows as a thin bar in the stage's color. A late deal has a Late chip beside its value and its close date in Raspberry. A won or lost card shows "Won Dec 1" or "Lost Nov 28" in place of the date and probability. Clicking a card opens the deal.
- **PL3.** A card can be dragged into any column, at any position, including another place in its own column. The other cards make room while it's dragged. It stays where it was dropped, including after a refresh. A second drag can start the moment the last one is dropped.
- **PL4.** Dropping a card in another column applies ST1 to ST4, and a message says what changed: "Moved to Won. Close date set to Dec 1, 2026. Maya Chen is now a customer." A move within the same column only changes the card's place: no entry and no change of probability.
- **PL5.** The figures:
  - The board shows the number of open deals, the open pipeline and the expected revenue.
  - Each open column shows its count, total value and expected revenue.
  - Won and Lost show their count and total value.

  They all change as soon as a card moves.
- **PL6.** Each column has Add deal, which opens the deal form at that column's stage. The new deal goes to the top of the column.
- **PL7.** Each column scrolls on its own, and the board's and the columns' headings stay in view.
- **PL8.** Cards can also be moved with the keyboard: Space to pick one up, the arrow keys to move it and Space to drop it. Each step is announced in plain English for screen readers.

## Design

### Backend rules

All of these live in `rules.py` and run inside the request's transaction.

- **Stage change** (ST1 to ST4, ST7):
  - The probability becomes the stage's usual one, unless the same request sets one.
  - Won or Lost sets the close date to today, unless the same request gives one, which must not be after today.
  - Won makes the main contact a customer and logs a `became_customer` entry.
  - A `stage_change` entry is logged on the deal.
  - The furthest stage moves forward if the new stage is further along.
- **Position**:
  - A dropped card's position is halfway between the cards above and below it.
  - At the top of a column, it's 1 less than the first card's. In an empty column, it's 0.
  - If two positions get closer than 0.000001, the column is renumbered 1, 2, 3 in the same transaction.
  - A stage change from anywhere but the board puts the deal at the top, and so does a new deal.
- **Expected revenue**: `(value * probability + 50) // 100` for each deal, then summed. This is whole-number arithmetic, matched exactly in the frontend's `expectedRevenue()`.

### Frontend

- **Pipeline:**
  - dnd-kit with a sortable list per column and the keyboard sensor on.
  - Each column draws only the cards in view with TanStack Virtual, and the card being dragged is always drawn. The drop position is worked out from the board's data, not from the cards drawn.
  - A drop updates the cache at once, so the card stays put and the totals change, then it calls `move`. The board keeps the dropped order until the cache has the move, and the lifted copy lets the pointer through as it settles, so a second drag can start straight away (PL3).
  - The tilt is on a card inside a plain box, because dnd-kit measures the box to work out where the arrow keys go.

### Screens

The chosen design, `docs/mockups/4-chosen-design.html`, sets the layout and look of the shell, the dashboard and the pipeline. The other screens follow it. This section sets what each screen holds.

- **Pipeline:**
  - The page title, with the board's figures beside it (open deals, open pipeline and expected revenue) and Add deal on the right.
  - Six columns of equal width, straight on the page background.
  - Each column's heading is a rounded block in a light tint of its stage color. It shows the stage's dot, name and count, the total value, and either the expected revenue or "Last 30 days". A + button in the panel color, in its corner, adds a deal at that stage.
  - The cards are in the panel color, as in PL2, and each column scrolls on its own.
  - A dragged card tilts slightly and lifts with a stronger shadow. Its old place fades, with a faded copy left in its old column until the drop, and the drop position opens up as a gap.

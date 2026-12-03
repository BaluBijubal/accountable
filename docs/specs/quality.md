# Spec: Speed and quality

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Requirements

### Speed

- **PF1.** With the large data set, every screen shows its data within a second of opening. Searching, sorting and paging a table take under half a second, and so does the top bar's search.
- **PF2.** Edits, drags, ticks and new records show on screen at once, before the server replies. If the save fails, they go back as they were, with a message.
- **PF3.** Dragging stays smooth with 1,000 cards on the board.

### Quality

- **QA1.** The browser console shows no errors or warnings on any screen during normal use, in either mode. Nothing is fetched from anywhere but Accountable's own server, and, in the built app, Supabase's sign-in.
- **QA2.** Every action can be done with the keyboard, and focus is always visible.
- **QA3.** Text has a contrast of at least 4.5:1, or 3:1 for large text, in both modes, using the shades under [Color tokens](visual-design.md#color-tokens). axe finds no serious or critical problems on any screen or dialog, in either mode.
- **QA4.** Every screen follows the brand skill and the [visual design](visual-design.md).

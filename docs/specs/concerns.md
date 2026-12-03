# Spec: Concerns

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Concerns

Choices that shape the product. They're numbered so code and tests can point at them, as in "concern 3".

### Decided

The project owner accepted the recommendation on each of these.

1. **Six stages, five brand colors: the open stages keep the brand's order.** The four open stages take the brand order: New is Sea Green, Qualified Marigold, Proposal Coral and Negotiation Cerulean. Won is Midnight, or Sea Mist in dark mode, where Midnight would vanish on the black panels. Lost is a neutral grey (`#7D939B`). Raspberry is kept for things that need attention: late deals, overdue follow-ups and Delete.
2. **The funnel uses each deal's furthest stage.** A lost deal only says Lost, not how far it got. The automatic stage-change entries can be edited and deleted, so they can't be relied on. So each deal stores the furthest stage it has reached, which is never shown or edited. Each funnel bar is the value of the deals created in the last 12 months that got at least that far, so the funnel narrows from New to Won.
3. **Small white text sits on slightly darker Cerulean and Raspberry.** White text on the exact brand colors is 3.96:1 and 3.62:1, below the usual 4.5:1 for small text. So buttons and chips with small white text use `#1080A6` and `#D23E62`, which look almost the same. This is an agreed exception to the brand. Fills with no text on them (chart bars, column dots, probability bars) keep the exact brand colors. The funnel's Negotiation band carries white text, so it uses `#1080A6`. The darker text shades are under [Color tokens](visual-design.md#color-tokens). These fills and their white text are the same in both modes.
4. **The reset command asks first.** `npm run seed` replaces all real data with the sample data, and there's no backup or undo. So it says what will be lost ("This deletes 212 organizations, 640 contacts, ...") and asks you to type `yes`. `npm run seed -- --yes` skips the question.
5. **A deal that lost its organization can be saved without one.** Fixing its value doesn't force a choice first. A new deal must still have an organization.
6. **Timelines follow the links as they are now.** A deal's activities show in the timeline of whoever is its main contact now, and a contact's activities show in their current organization's timeline. If a deal's main contact changes, its history moves to the new contact.

### Worth knowing

7. **Only Windows and Chrome are tested.** Chrome is what the end-to-end tests use. The code avoids anything platform-specific, so Mac, Linux, Safari and Firefox should work, but nobody has checked them.
8. **The fonts come from npm packages, not Google Fonts.** The brand says Google Fonts, but Accountable needs no internet connection. The Fontsource packages hold the same three fonts, so they look the same and work offline.
9. **The first start needs the internet once.** You need Node 24 or later and uv installed. `npm run dev` installs everything else the first time it runs. After that, Accountable never needs a connection.
10. **There's no backup, export or undo.** Everything lives in one file, `data/accountable.db`. Copying that file is the backup. Moving a deal back out of Won doesn't undo the win: the contact stays a customer. The close date also stays at the day it was won, so the deal shows as late from the next day until it gets a new date. The message after each drop says what changed.
11. **The brand's light colors are faint as chart fills.** Against white, Sea Green is 1.89:1, Marigold 1.62:1 and Coral 2.35:1, below the 3:1 usually asked of chart marks. So no chart relies on color alone: every bar and stage has its name and value beside it or on hover, and neighbouring segments are separated by a gap in the panel color. On dark mode's black panels every brand fill is 5:1 or more, but the rule is the same in both modes.
12. **The board can get long.** A few thousand deals could mean several hundred open cards. The board shows every open deal and each column scrolls on its own. Each column draws only the cards in view, because drawing every card made dragging stutter with 1,000 on the board (PF3).
13. **The sample data ages.** Its dates are set relative to the day it's seeded, so it looks current right after a reset and older as time passes.
14. **There are no database migrations yet.** The tables are created when the database is new. A later change to the tables will need migrations; the move to Supabase brings them.
15. **On SQLite, search ignores case for A to Z only.** An accented letter matches only its own case. The sample names don't use accents, and Postgres handles them when Accountable moves to Supabase.
16. **The browser remembers the mode, not the database.** The choice is kept in the browser's local storage, so it survives a refresh and a restart. But each browser keeps its own, and so does each address: `localhost:5173`, which `npm run dev` opens, and `127.0.0.1:5173` are separate, and the end-to-end tests on port 5174 start in light mode. Clearing the browser's data for the site brings back light mode. Nothing about the mode reaches the backend.
17. **Dark panels sit darker than the page.** The brand sets dark mode's page to `#04232E` and its panels and cards to black. So panels sit back from the page (1.3:1) rather than lifting off it, and the Midnight rail is the lightest surface on the screen.
18. **In dark mode, floating things get a thin edge.** Shadows barely show on black, so a dialog, a picker's list inside a dialog, or a message over a panel would have no visible edge. In dark mode, dialogs, pickers, messages, the "Accountable has stopped" card and a dragged card carry a 1px `--edge` line in their shadow, and a card on hover a `--line` one. Panels and cards resting on the page keep the brand's rule of no outline, and light mode has no edges at all.
19. **There's no dark mockup.** The chosen design is light. Dark mode keeps its layout with the colors under [Dark mode](visual-design.md#dark-mode), and `07-screens` takes every screen in both modes to check by eye.

### Smaller rules

The project owner agreed to these.

- A deal's close date is optional. A deal without one is never late.
- Values are whole US dollars, $0 or more. Probabilities are whole percentages from 0 to 100.
- A won or lost deal's close date can't be after today. Otherwise its revenue would sit in a month the charts don't show yet.
- Changing the stage in the deal form works like a drag. The probability changes to the new stage's usual one, and Won or Lost fills in today as the close date. Both can be changed before saving.
- A deal whose stage changes anywhere but the board goes to the top of its new column, and so does a new deal.
- A deal added straight into Won counts as won, so its main contact becomes a customer. It gets no stage-change entry, because nothing moved.
- Changing a deal's organization clears its main contact if that contact isn't at the new organization. A main contact who later moves to another organization stays on the deal.
- The deal stage Qualified and the contact status Qualified are unrelated. Only a win changes a contact's status, and nothing changes it back.
- New contacts start as Lead. New deals start at New, or at the stage of the column they're added in.
- The organization and contact pickers can add a missing record by name without leaving the form.
- An activity needs a description. Its time starts at now. Done can only be ticked once there's a follow-up date.
- Ticking a follow-up as done shows a message with Undo, since a tick box is easy to hit by mistake.
- Creating or editing a record adds no automatic entry. Only stage changes and becoming a customer do.
- Recent activity on the dashboard shows the 10 latest entries up to now. An entry dated in the future waits until its time comes.
- Overdue follow-ups list oldest first, and upcoming ones soonest first.
- Timelines show 50 entries, then Show more.
- The Won and Lost columns show their count and total value, with no expected revenue, which would just repeat the value or show $0.
- The charts and the funnel cover the last 12 months.
- Search matches any part of the searched fields and ignores case. Stage sorts in pipeline order, Status sorts Lead, Qualified, Customer, and blanks always sort last.
- Search, sort, filter and page are kept in the address, so a refresh or Back keeps them.
- Dates are in US style: Dec 1, 2026.
- `npm run dev` opens the browser at the dashboard once the app is ready.
- Accountable only accepts connections from the computer it runs on, since it has no sign-in.

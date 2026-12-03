# Spec: Accountable

This file describes Accountable as it is today: the problem it solves, what it does (Part 1, requirements) and how it's built (Part 2, design). It is the authority on the product. When the code and this file disagree, one of them is wrong: fix the code, or, if the behavior was meant to change, update this file. Every change that adds or alters behavior updates this file on its own branch, so it always describes the whole product. The chosen look is `docs/mockups/4-chosen-design.html`, described under [Chosen design](#chosen-design). Dark mode keeps that layout, with the colors under [Dark mode](#dark-mode).

## The problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for one person, running on their own computer. Think of it as a private Salesforce that does the everyday CRM essentials really well. It feels sharp, modern and professional, and is a pleasure to use.

### Who uses it

- One salesperson at a small B2B software company that sells subscriptions and setup projects to businesses in several industries. They use Accountable on their own computer every day. The rest of the sales team joins later.
- No other systems are involved.

### Five sections

- **Dashboard,** the landing page: how sales are going at a glance. Revenue and deals won month by month, the open pipeline and its expected revenue, a sales funnel, follow-ups that are upcoming or overdue, and recent activity (DB1 to DB8).
- **Organizations:** the companies we do business with. Each one's page shows its contacts, its deals and a timeline of everything that has happened with them (RP1).
- **Contacts:** the people we deal with, including leads and customers, with a filter by status (TB6, RP2).
- **Deals:** the potential sales, with each one's stage, value and close date. A deal still open after its close date stands out (TB7, RP3).
- **Pipeline:** the deals as cards on a board, one column per stage, moved by dragging (PL1 to PL8).

### Four kinds of record

- **Organization:** a company we do business with. It has many contacts and many deals.
- **Contact:** a person we deal with, with a status of Lead, Qualified or Customer. A lead is a contact with the Lead status, so there's no separate list of leads. A contact needn't belong to an organization, for freelancers and early leads.
- **Deal:** a potential sale, with an organization, a main contact who is one of that organization's contacts, a stage, a value in US dollars, a probability of close and a close date.
- **Activity:** something that happened, or needs to happen, with a contact or deal: a note, call or email, with an optional follow-up date.

The fields of each are under [Adding and editing](#adding-and-editing) and [Data model](#data-model).

### Ground rules

- It runs locally with one documented command that works on Mac, Linux and Windows, and needs no internet connection to use (RN1, RN5, RN6).
- Every change is kept: it's still there after a browser refresh and after a restart (RN3).
- One documented command resets the data to the sample data, to start again from scratch (RN4).
- It stays fast after a year of daily use, with a few thousand of each kind of record (PF1 to PF3).
- The look follows Accountable's brand guidelines (the brand skill), which take priority over any general design guidance (QA4).

### Not in Accountable yet

These apply throughout. None of them is built, and none should be added without a change that asks for it.

- Sign-in, user accounts, several people sharing the same data, or a record of who did what.
- Making Accountable available beyond the computer it runs on.
- A layout for phones.
- Following the computer's own light or dark setting. Accountable has its own toggle instead (SH7).
- AI features.
- Email, calendar or phone integrations.
- Currencies other than US dollars.
- Reports beyond the dashboard.
- Tags or custom fields.
- Changing the pipeline stages.
- Importing or exporting data.

## Concerns

Choices that shape the product. They're numbered so code and tests can point at them, as in "concern 3".

### Decided

The project owner accepted the recommendation on each of these.

1. **Six stages, five brand colors: the open stages keep the brand's order.** The four open stages take the brand order: New is Sea Green, Qualified Marigold, Proposal Coral and Negotiation Cerulean. Won is Midnight, or Sea Mist in dark mode, where Midnight would vanish on the black panels. Lost is a neutral grey (`#7D939B`). Raspberry is kept for things that need attention: late deals, overdue follow-ups and Delete.
2. **The funnel uses each deal's furthest stage.** A lost deal only says Lost, not how far it got. The automatic stage-change entries can be edited and deleted, so they can't be relied on. So each deal stores the furthest stage it has reached, which is never shown or edited. Each funnel bar is the value of the deals created in the last 12 months that got at least that far, so the funnel narrows from New to Won.
3. **Small white text sits on slightly darker Cerulean and Raspberry.** White text on the exact brand colors is 3.96:1 and 3.62:1, below the usual 4.5:1 for small text. So buttons and chips with small white text use `#1080A6` and `#D23E62`, which look almost the same. This is an agreed exception to the brand. Fills with no text on them (chart bars, column dots, probability bars) keep the exact brand colors. The funnel's Negotiation band carries white text, so it uses `#1080A6`. The darker text shades are under [Color tokens](#color-tokens). These fills and their white text are the same in both modes.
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
19. **There's no dark mockup.** The chosen design is light. Dark mode keeps its layout with the colors under [Dark mode](#dark-mode), and `07-screens` takes every screen in both modes to check by eye.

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

---

# Part 1: Requirements

The list under [Not in Accountable yet](#not-in-accountable-yet) applies throughout.

## Terms

| Term | Meaning |
|---|---|
| Today | The date on the computer running Accountable |
| Open deal | A deal at New, Qualified, Proposal or Negotiation |
| Closed deal | A deal at Won or Lost |
| Late deal | An open deal whose close date is before today. A deal due today isn't late. |
| Open pipeline | The total value of the open deals |
| Expected revenue | For each open deal, value times probability, rounded to the nearest dollar (halves round up), then added up |
| Month won | The calendar month of a Won deal's close date. A win counts toward the month it was won. |
| Last 12 months | This calendar month and the 11 before it |
| Last 30 days | Today and the 29 days before it |
| Overdue follow-up | Not done, with a follow-up date before today |
| Upcoming follow-up | Not done, with a follow-up date from today to 7 days from today |
| Lead | A contact with the Lead status |
| Furthest stage | The furthest stage a deal has reached, in the order New, Qualified, Proposal, Negotiation, Won. Lost isn't a step in this order. |
| Automatic entry | A timeline entry Accountable writes itself: a stage change, or a contact becoming a customer |

## App shell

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

## Tables

These apply to the Organizations, Contacts and Deals tables.

- **TB1.** Columns:
  - Organizations: Name, Industry, Website, Contacts, Open deals and Open value.
  - Contacts: Name, Organization, Job title, Email, Phone and Status.
  - Deals: Name, Organization, Main contact, Stage, Value, Probability and Close date.
- **TB2.** The search box matches any part of these fields, ignoring case:
  - Organizations: name, industry and website.
  - Contacts: name, email, phone, job title and organization name.
  - Deals: name, organization name and main contact name.

  Results update shortly after you stop typing, and searching goes back to page 1.
- **TB3.** Clicking a column heading sorts by that column, and clicking again reverses the order. The arrow shows which way it's sorted. By default, organizations and contacts sort by name from A to Z, and deals by close date, soonest first. Names sort without regard to case.
- **TB4.** Each page has 25 rows. The pager shows "26–50 of 2,340", Previous, Next and page numbers. Searching, sorting, filtering and paging cover every record, not just the page on screen. A page number past the end shows the last page.
- **TB5.** Each table has an Add button ("Add organization", "Add contact", "Add deal"). Each row has Edit and Delete. A record's name opens its page, and a linked name opens that record's page.
- **TB6.** Contacts has a status filter (All, Lead, Qualified, Customer), each with its count. It works together with the search. The counts follow the search, but not the chosen status.
- **TB7.** A late deal shows a Late chip beside its close date. A cleared link shows "No organization" or "No contact".
- **TB8.** With no records, a table says "No deals yet" and shows the Add button. With no matches, it says "No deals match "acme"" and offers Clear search.

## Adding and editing

- **FM1.** Add and Edit open the same form in a dialog. Required fields are marked. Saving with one missing says what's needed beside that field, for example "Enter a value".
- **FM2.** The organization form has Name (required), Website, Industry and Notes. Industry suggests the industries already in use. A website is kept as typed, and it's a link only if it starts with `http://` or `https://`.
- **FM3.** The contact form has Name (required), Organization, Job title, Email, Phone and Status (Lead to start with). An email, if given, must look like one.
- **FM4.** The deal form has these fields:
  - Name, Organization and Value, which are required. Value is in whole US dollars.
  - Main contact, chosen from the chosen organization's contacts. It's empty until an organization is chosen. A contact from another organization is refused: "Choose a contact at this organization".
  - Stage, which starts at New.
  - Probability, which starts at the stage's usual one.
  - Close date.
- **FM5.** An existing deal with no organization can be saved without one (concern 5).
- **FM6.** Changing the stage in the form sets the probability to the new stage's usual one. Choosing Won or Lost fills in today as the close date. Both can be changed before saving, but a Won or Lost close date can't be after today.
- **FM7.** The organization and contact pickers search as you type. They offer "Add "Name"" to create a record with just that name.
- **FM8.** After a save, the change shows at once everywhere it appears (tables, record pages, the board and the dashboard) without a reload. A short message confirms it, such as "Deal added", with a link to open the new record.
- **FM9.** Cancel or Escape closes the form. If anything was typed, it asks "Discard changes?" first. What's typed survives anything else that changes on the screen while the form is open.
- **FM10.** Limits: names, websites, industries, emails, phones and job titles up to 200 characters; notes and descriptions up to 10,000; values up to $1,000,000,000, so sums stay exact in the browser.

## Deleting

- **DE1.** Delete asks first. The dialog names the record and says, with counts, what happens to the linked records. Counts of zero are left out.
  - "Delete Brightwater Clinics? Its 4 contacts and 6 deals will be kept, with no organization. This can't be undone."
  - "Delete Maya Chen? The 2 deals with Maya Chen as main contact will be kept, with no main contact. The 9 activities logged on Maya Chen will be deleted. This can't be undone."
  - "Delete Brightwater annual subscription? Its 5 activities will be deleted. This can't be undone."
  - "Delete this activity? This can't be undone."
- **DE2.** The dialog's Delete button is Raspberry. Cancel has focus when the dialog opens.
- **DE3.** Deleting from a record's page goes back to its table.
- **DE4.** Deleting an organization clears it from its contacts and deals. Deleting a contact clears it as main contact on its deals. Activities logged on a deal stay with the deal. Activities logged on the deleted contact, or on the deleted deal, are deleted with it.

## Stage changes

These apply wherever the stage changes: on the board, in the deal form or on the deal's page.

- **ST1.** A deal that moves takes the new stage's usual probability: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100% and Lost 0%. A probability typed in by hand stays until the next stage change.
- **ST2.** Moving to Won or Lost sets the close date to today. It can still be edited afterwards.
- **ST3.** Moving to Won makes the main contact a customer if they weren't one already. An automatic entry on the contact says "Became a customer when Brightwater annual subscription was won". A deal with no main contact changes no contact. Moving out of Won leaves the contact as they are.
- **ST4.** Every stage change adds an automatic entry on the deal, dated now, such as "Moved from Proposal to Negotiation".
- **ST5.** A deal added straight into Won or Lost gets today as its close date. Added into Won, it also makes its main contact a customer, as in ST3. It gets no stage-change entry.
- **ST6.** Moving out of Won or Lost keeps the close date as it is.
- **ST7.** Each move updates the deal's furthest stage (concern 2).

## Activities and timelines

- **AC1.** Contact and deal pages have Log activity. Its form has:
  - Type: Note, Call or Email. It starts at Note.
  - Description, which is required.
  - When: a date and time, which starts at now.
  - Follow-up date, which is optional.
  - Done, which appears once there's a follow-up date. Clearing the follow-up date clears Done.
- **AC2.** A timeline lists its entries newest first by When. Each entry shows:
  - an icon for its type,
  - the description and when it happened,
  - its follow-up, if any: "Due Dec 4", "Due today", "3 days overdue" or "Done",
  - and, outside the record it was logged on, where it was logged: "on Brightwater annual subscription" or "with Maya Chen".
- **AC3.** What each timeline shows (each entry appears once):
  - A deal: the entries logged on it.
  - A contact: the entries logged on them, plus those logged on deals where they're now the main contact.
  - An organization: the entries logged on its current contacts and on its current deals.
- **AC4.** Every entry, automatic ones included, can be edited with the same form and deleted. Automatic entries have their own icon, which they keep when edited.
- **AC5.** A follow-up can be ticked as done in a timeline or on the dashboard. A message confirms it and offers Undo.
- **AC6.** A timeline shows 50 entries at first, then Show more.

## Record pages

- **RP1.** An organization's page shows:
  - its name, industry, website (which opens in a new tab) and notes,
  - its open pipeline and its revenue won, over all time,
  - its contacts (name, job title and status) and its deals (name, stage, value, close date and Late),
  - its timeline.

  It has Edit and Delete, and Add contact and Add deal, which start with this organization filled in.
- **RP2.** A contact's page shows:
  - their details and a status chip,
  - their organization ("No organization" if there's none),
  - the deals where they're the main contact,
  - their timeline.

  It has Log activity, Edit and Delete.
- **RP3.** A deal's page shows:
  - its name, stage, value and probability,
  - its expected revenue, while it's open,
  - its close date, with Late if it's late,
  - its organization and main contact,
  - a row of the six stages, where clicking one moves the deal as in ST1 to ST4,
  - its timeline.

  It has Log activity, Edit and Delete.
- **RP4.** Lists of linked records on a page show every record. They aren't paged, and they scroll if they're long.

## Pipeline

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

## Dashboard

- **DB1.** Headline figures:
  - Open pipeline: its value and the number of open deals, with a band showing how it splits across the four open stages.
  - Expected revenue.
  - Won this month: the revenue and number of deals, with last month's beside them.
  - Won in the last 12 months: the revenue and number of deals.
- **DB2.** A bar chart of revenue won each month over the last 12 months. This month's bar is marked "So far".
- **DB3.** A line chart of the number of deals won each month over the last 12 months. Hovering over a month in either chart shows that month's revenue won and deals won, and marks the same month in both.
- **DB4.** A sales funnel. For each stage from New to Won, it shows the value and number of the deals created in the last 12 months that reached at least that stage. It also shows the share of value carried on from the stage before (concern 2).
- **DB5.** Follow-ups are in two groups:
  - Overdue: oldest first, with its count in Raspberry.
  - Next 7 days: the upcoming ones, soonest first.

  Each one shows a tick box, its description, a link to its contact or deal, and its due date. A follow-up shows here from 7 days before it's due until it's ticked done. The panel scrolls if the list is long.
- **DB6.** Recent activity lists the 10 latest entries up to now, automatic ones included. Each one links to its record.
- **DB7.** The figures match the data and change without a reload after any change anywhere.
- **DB8.** With no data at all, the charts show 12 months at zero and the panels say "No follow-ups due" and "No activity yet".

## Sample data

- **SD1.** The sample data is for a fictional B2B software company that sells annual subscriptions and setup projects. Every name is made up. It makes every screen look alive the first time Accountable starts.
- **SD2.** About 30 organizations across at least eight industries, such as healthcare, logistics, retail, manufacturing, financial services, education, hospitality and construction. A few have no website or notes.
- **SD3.** About 90 contacts at every status. A few have no organization. Every main contact of a won deal is a customer.
- **SD4.** About 90 deals of $5,000 to $150,000:
  - About 35 open deals across the four open stages. Several are late, and several are due to close in the next three months.
  - About 35 won over the last 12 months, with at least one win every month and a gentle rise.
  - About 20 lost.
  - Among the won and lost, at least 4 won and 3 lost in the last 30 days.
- **SD5.** About 300 activities over the year: notes, calls and emails, stage-change entries that match each deal's history, and became-a-customer entries. About 6 follow-ups are overdue and about 8 upcoming. Some are due later, and some are done.
- **SD6.** Dates are set relative to the day the data is seeded. Seeding twice on the same day gives the same data.
- **SD7.** `npm run seed -- --large` makes a large data set for speed checks: about 3,000 organizations, contacts and deals and several thousand activities, following the same rules.

## Running and keeping data

- **RN1.** With Node 24 or later and uv installed, `npm run dev` installs whatever is missing, starts the backend and the frontend, and opens the dashboard in the browser. If Accountable is already running, it just opens the browser. If port 8000 or 5173 is taken by another program, it says which. Ctrl+C stops both servers.
- **RN2.** The data lives in `data/accountable.db`. Git ignores the whole `data/` folder, so a backup copied there isn't committed either. A new database file is created and filled with the sample data on the first start. An existing database that's empty stays empty.
- **RN3.** Every change is saved before the screen confirms it, and is still there after a refresh or a restart.
- **RN4.** `npm run seed` resets the data to the sample data after asking (concern 4). Without a terminal to ask in, it stops and points to `--yes`. It works while the app is running, and a refresh shows the reset data.
- **RN5.** The same commands work on Windows, Mac and Linux.
- **RN6.** After the first install, nothing needs the internet. The fonts are bundled and there are no CDN links.

## Speed

- **PF1.** With the large data set, every screen shows its data within a second of opening. Searching, sorting and paging a table take under half a second.
- **PF2.** Edits, drags, ticks and new records show on screen at once, before the server replies. If the save fails, they go back as they were, with a message.
- **PF3.** Dragging stays smooth with 1,000 cards on the board.

## Quality

- **QA1.** The browser console shows no errors or warnings on any screen during normal use, in either mode, and nothing is fetched from outside the computer.
- **QA2.** Every action can be done with the keyboard, and focus is always visible.
- **QA3.** Text has a contrast of at least 4.5:1, or 3:1 for large text, in both modes, using the shades under [Color tokens](#color-tokens). axe finds no serious or critical problems on any screen or dialog, in either mode.
- **QA4.** Every screen follows the brand skill and the visual design below.

---

# Part 2: Design

## Architecture

```
Browser ── React app (Vite, localhost:5173)
              │  /api/* is proxied
              ▼
           FastAPI (uvicorn, 127.0.0.1:8000)
              │  SQLAlchemy Core
              ▼
           SQLite: data/accountable.db
```

- The backend owns every rule: stage changes, deletes, timelines and the dashboard's figures. Each request runs in one transaction, so a change is either saved whole or not at all.
- The frontend shows the data and sends changes. To update the screen at once (PF2), it repeats a few calculations, such as column totals and expected revenue. The server's answer then replaces them.
- Paging, search and sort all happen in SQL, so screens stay fast however many records there are.
- One place reads the clock on each side: `clock.py` (`now()` and `today()`) on the backend, and `today()` in `format.ts` on the frontend. Both read the same computer's clock. Tests fix the clock through them.
- Every query is a SQLAlchemy Core expression that also runs on Postgres: months are grouped by date ranges, not SQLite's date functions, and search uses `ilike()`. Only `db.py` holds settings that apply only to SQLite.
- The frontend's API types are generated from FastAPI's own description of the API, so they can't drift from the backend (see [Commands](#commands-and-first-run)).

### Repo layout

```
package.json            npm workspaces (frontend); scripts: dev, prepare, test, check, check:quick, format, seed, types
scripts/dev.mjs         npm run dev: installs what's missing, starts both servers, opens the browser
scripts/parts.mjs       the parts of npm test and npm run check, run in turn and summed up, and which runs are in progress
scripts/parts.test.mjs  node --test: which runs are in progress, and the Stop hook's skip
scripts/test.mjs        npm test: the five parts of the tests
scripts/check.mjs       npm run check: formatting, lint rules, types, secrets and the tests
scripts/gitleaks.mjs    downloads the pinned gitleaks once, then scans the history and the files, or the staged changes
pyproject.toml, uv.lock, .python-version (3.12); also ruff, ty and coverage settings
playwright.config.ts    the end-to-end tests' servers, browser and reports
eslint.config.mjs, .prettierrc.json, .prettierignore, .gitleaks.toml   the checks' settings
lefthook.yml            the git pre-commit hook: formats the staged files, then lint rules, types and secrets
.github/workflows/ci.yml  CI on GitHub: gitleaks, then npm run check, on every push
.claude/settings.json   Claude Code's settings, with its two hooks:
  hooks/check-on-stop.mjs  runs npm run check:quick when Claude finishes a turn
  hooks/protect-env.mjs    blocks any edit to .env
.claude/agents/         Claude Code's two subagents, each with a hook of its own:
  reviewer.md              reviews a change against docs/REVIEW.md (hooks/reviewer-read-only.mjs)
  ui-check.md              checks the running app in the browser (hooks/ui-check-files.mjs)
.claude/skills/brand/   the brand skill: fonts, colors, surfaces and tone
backend/accountable/    the FastAPI app:
  app.py                  create_app(), the routers under /api, errors, the host check, seeding a new database
  config.py               the database path (ACCOUNTABLE_DB, or data/accountable.db)
  clock.py                now() and today(), the only place the backend reads the clock
  db.py                   the four tables, their indexes and constraints, and the engine
  stages.py               stages, usual probabilities, statuses, types and kinds
  schemas.py              Pydantic models for every request and reply
  rules.py                stage changes, positions, expected revenue, late deals, furthest stage
  listing.py              search, sort and paging for the three tables
  timeline.py             the three timeline queries
  pipeline.py             the board, its cards and figures
  dashboard.py            every dashboard figure
  seed.py, sample_names.py  the sample data and npm run seed
  openapi.py              writes frontend/openapi.json
  routers/                thin HTTP layers: health, organizations, contacts, deals, activities, pipeline, dashboard
backend/tests/          pytest
frontend/               React + Vite + TypeScript, Vitest tests beside the code
  openapi.json            the API's description, generated and committed
  index.html              sets the remembered mode before the app loads (SH7)
  src/api/                the fetch client, generated types (schema.d.ts), query and mutation hooks
  src/lib/                formatting, stages, deal figures, delete wording, pager, Zod schemas, address state, the mode
  src/components/         the shell and shared pieces: tables, pager, dialogs, pickers, timeline, chips
  src/forms/              the four forms
  src/screens/            Dashboard/, Organizations, Contacts, Deals, Pipeline/, the record pages, PageNotFound
  src/styles/             tokens.css (every color, for both modes) and global.css
e2e/                    Playwright tests
data/                   the database (git-ignored)
docs/                   this spec, the stack, status, review policy, mockups, and one folder per change in changes/
```

## Libraries

| Need | Library |
|---|---|
| Routing | React Router |
| Server data, caching, instant updates | TanStack Query |
| Tables (sorting and paging done on the server) | TanStack Table |
| Drawing only the cards in view on the board | TanStack Virtual (`@tanstack/react-virtual`) |
| Charts | Recharts |
| Drag and drop | dnd-kit (`@dnd-kit/core`, `@dnd-kit/sortable`) |
| Forms and checks | React Hook Form with Zod |
| Dialogs, popovers, tooltips | Radix UI primitives (`radix-ui`) |
| Searchable pickers | cmdk, inside a Radix popover |
| Messages | Sonner |
| Dates | date-fns |
| Icons | lucide-react |
| Fonts | Fontsource: Instrument Sans, Instrument Serif and JetBrains Mono |
| API types | openapi-typescript |
| Backend | FastAPI, Pydantic, SQLAlchemy Core, uvicorn |
| Tests | Vitest with Testing Library, pytest with FastAPI's TestClient, Playwright Test with axe (`@axe-core/playwright`) |

Styling is plain CSS Modules, with the design tokens as CSS custom properties in `tokens.css`. Every color is a token there, with its value for each mode. Components read the tokens, never raw hex values, and that includes the charts, the stage colors in `lib/stages.ts`, the mark and the select's arrow. No component picks a color by mode.

## Data model

SQLite. Every connection switches on foreign keys, WAL mode and a 5-second busy timeout, so a reset can run while the app is open. Writes start with `BEGIN IMMEDIATE`. Dates are stored as ISO text, and times are local to the computer. CHECK constraints hold the allowed values below.

**organizations**

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| name | text | required, up to 200 characters |
| website, industry | text | optional, up to 200 characters |
| notes | text | optional, up to 10,000 characters |
| created_at, updated_at | datetime | |

**contacts**

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| name | text | required |
| email, phone, job_title | text | optional |
| organization_id | integer | optional; set to empty when the organization is deleted |
| status | text | `lead`, `qualified` or `customer`; `lead` by default |
| created_at, updated_at | datetime | |

**deals**

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| name | text | required |
| organization_id | integer | required on create; set to empty when the organization is deleted |
| contact_id | integer | main contact, optional; set to empty when the contact is deleted |
| stage | text | `new`, `qualified`, `proposal`, `negotiation`, `won` or `lost` |
| value | integer | whole US dollars, 0 to 1,000,000,000 |
| probability | integer | 0 to 100 |
| close_date | date | optional |
| position | real | order within its column, smallest at the top |
| furthest_stage | text | see Terms; never shown |
| created_at, updated_at | datetime | |

**activities**

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| type | text | `note`, `call` or `email` |
| kind | text | `logged`, `stage_change` or `became_customer` |
| description | text | required, up to 10,000 characters |
| occurred_at | datetime | the When |
| follow_up_date | date | optional |
| done | boolean | false by default |
| contact_id | integer | deleted along with its contact |
| deal_id | integer | deleted along with its deal |
| created_at, updated_at | datetime | |

Exactly one of `contact_id` and `deal_id` is set. Indexes cover every foreign key, `(stage, position)`, `close_date`, `occurred_at`, and `follow_up_date` for follow-ups that aren't done.

## Backend rules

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
- **Organization and main contact**:
  - When a deal's organization changes and the request sends back the same main contact, they're kept only if they're at the new organization, and cleared otherwise.
  - A newly chosen main contact from another organization is refused: "Choose a contact at this organization".
- **Delete**:
  - The database's own rules do the unlinking (`SET NULL`) and the cascade to activities.
  - The delete-impact endpoint counts what will happen before the dialog opens.
- **Activities**: Done needs a follow-up date, and clearing the follow-up date clears Done. Editing an automatic entry keeps its kind.
- **Expected revenue**: `(value * probability + 50) // 100` for each deal, then summed. This is whole-number arithmetic, matched exactly in the frontend's `expectedRevenue()`.

## API

All JSON, under `/api`. The backend answers only requests addressed to `127.0.0.1` or `localhost`, and refuses others with 400.

Errors:

- A missing record is 404: `{"detail": "Deal not found"}`.
- A failed check, or a broken rule such as a won deal closing after today, is 422: `{"detail": [{"field": "value", "message": "Enter a value"}]}`. The messages are the same plain English as the frontend's Zod schemas.

| Method and path | Purpose |
|---|---|
| `GET /api/health` | Is the backend up (SH5) |
| `GET /api/organizations?q=&sort=&dir=&page=` | One page of the table: `{items, total, page, page_size}`. Rows include the number of contacts, open deals and open value. A page past the end returns the last page. |
| `POST /api/organizations`, `GET/PATCH/DELETE /api/organizations/{id}` | Add, read, edit, delete. Reading includes `open_count`, `open_value`, `won_value` (all time), its contacts and its deals. |
| `GET /api/organizations/{id}/delete-impact` | `{contacts, deals}` |
| `GET /api/organizations/options?q=` | Up to 20 `{id, name}` for pickers |
| `GET /api/organizations/industries` | The industries already in use (FM2) |
| `GET /api/contacts?q=&status=&sort=&dir=&page=` | As above, plus `status_counts` for the current search, ignoring the status filter |
| `POST`, `GET/PATCH/DELETE /api/contacts/{id}`, `.../delete-impact`, `/api/contacts/options?q=&organization_id=` | As above. Reading includes the organization and the deals where they're main contact. Delete impact is `{deals, activities}`. |
| `GET /api/deals?q=&sort=&dir=&page=` | As above; each row includes `expected` and `is_late` |
| `POST`, `GET/PATCH/DELETE /api/deals/{id}`, `.../delete-impact` | As above; a PATCH that changes the stage applies the stage rules. Delete impact is `{activities}`. |
| `POST /api/deals/{id}/move` | `{stage, after_id}` (`after_id` empty = top; otherwise a deal at that stage). Returns `{deal, changes}`, so the message can say what changed (PL4). |
| `GET /api/{organizations,contacts,deals}/{id}/timeline?offset=` | `{items, has_more}`, 50 at a time, newest first by `occurred_at` then `id`. Each item names the record it was logged on. |
| `POST /api/activities`, `PATCH/DELETE /api/activities/{id}` | Log, edit, delete; ticking done is a PATCH |
| `GET /api/pipeline` | Six columns of cards with their figures, and the board's figures. Won and Lost hold the last 30 days, with `expected` null. |
| `GET /api/dashboard` | Every dashboard figure in one reply |

## Frontend

- **Data:** each screen reads through TanStack Query hooks in `frontend/src/api/`. A change follows one pattern, in `api/mutations.ts`: cancel fetches in flight, keep a copy, update the cached data at once, put the copy back on failure, and refetch once the last waiting change has settled. It then invalidates whatever it affects. For example, a move invalidates the pipeline, the deal, the deals table, the dashboard and the affected timelines. So going back to a screen shows its data straight away and refreshes it quietly. The rail starts fetching a section's data as it's pointed at.
- **Errors:** `api/client.ts` turns an error reply into `ApiError`, with the messages for each field, and a connection failure into `BackendDownError`, which shows the "Accountable has stopped" message (SH5).
- **Tables:** one shared `DataTable` on TanStack Table, in manual mode, so the server sorts and pages. The search, sort, filter and page live in the address (`useTableParams`). The search waits 200ms after the last key before it asks the server.
- **Pipeline:**
  - dnd-kit with a sortable list per column and the keyboard sensor on.
  - Each column draws only the cards in view with TanStack Virtual, and the card being dragged is always drawn. The drop position is worked out from the board's data, not from the cards drawn.
  - A drop updates the cache at once, so the card stays put and the totals change, then it calls `move`. The board keeps the dropped order until the cache has the move, and the lifted copy lets the pointer through as it settles, so a second drag can start straight away (PL3).
  - The tilt is on a card inside a plain box, because dnd-kit measures the box to work out where the arrow keys go.
- **Forms:** React Hook Form with a Zod schema per record. The schemas match the backend's checks. A form fills itself in only when its dialog opens (`forms/useFillOnOpen.ts`), so a redraw or a fresh fetch can't clear what's typed (FM9).
- **Formatting:** one module, `lib/format.ts`, formats money, dates, times, follow-ups and percentages, so they look the same everywhere.
- **Mode** (SH7):
  - `tokens.css` holds the light values on `:root` and the dark ones on `:root[data-theme='dark']`. It sets `color-scheme` to match, so the browser's own date pickers, selects, tick boxes and scrollbars follow too.
  - `lib/theme.ts` keeps the choice in local storage under `accountable-theme`, as `light` or `dark`. Anything else, or nothing, means light. It sets `data-theme` on `<html>`, and a few lines in `index.html` do the same before the app loads, so a dark choice never flashes light first. `index.html` also links `tokens.css` and `global.css` itself, rather than the app importing them, so the page has its color from the first frame, not white until the app's script runs. If the browser won't store the choice, the toggle still works until the next reload.
  - The charts and the mark take their colors as `var(--token)`, so the whole page switches with one attribute and no screen is drawn again.
- **No StrictMode:** people run Accountable with `npm run dev`, React's development build, where StrictMode draws every component twice. That made screens too slow with the large data set.

## Screens

The chosen design, `docs/mockups/4-chosen-design.html`, sets the layout and look of the shell, the dashboard and the pipeline. The other screens follow it. This section sets what each screen holds.

- **Shell:**
  - A Midnight navigation rail, 216px wide, runs down the left of every screen. It has the Accountable mark and name at the top, then the five sections, each with its icon.
  - Section names are Sea Mist. The current one is a Sea Green pill with Midnight text.
  - The rail is set apart from the page by its color, not by a line. Below 1360px wide it shrinks to its icons, 72px wide (SH3).
  - The rail is Midnight in both modes. The light and dark toggle sits at its foot, styled like a section but never highlighted (SH7).
  - The page title sits at the top left of the page.
- **Dashboard,** with every panel on the page background:
  - The page title, with the date on the right in Instrument Serif italic.
  - Four headline panels in a row (two by two below 1200px). Open pipeline is the widest: its figure, the number of open deals, the band split by stage, and a two-by-two legend with each stage's value. Expected revenue, Won this month (with last month beside it) and Won in the last 12 months follow.
  - The revenue-won bar chart, about two-thirds wide, beside the deals-won line chart. The two share one tooltip.
  - The sales funnel beside the follow-ups, at equal width and height. The follow-ups list scrolls inside its panel, under Overdue and Next 7 days, with the counts as chips in the panel's header.
  - Recent activity across the full width, in two columns, each entry with a tinted icon for its type.
- **Tables:** the title with a count ("Deals · 2,340"), then search, the status filter on Contacts and Add on one line. The table follows, with the pager under it. Rows are 44px high. Numbers are right-aligned in JetBrains Mono. Edit and Delete are icon buttons at the end of each row, with their names as tooltips.
- **Record pages:** a header with the name, chips and actions, then the details and linked records on the left and the timeline on the right.
- **Pipeline:**
  - The page title, with the board's figures beside it (open deals, open pipeline and expected revenue) and Add deal on the right.
  - Six columns of equal width, straight on the page background.
  - Each column's heading is a rounded block in a light tint of its stage color. It shows the stage's dot, name and count, the total value, and either the expected revenue or "Last 30 days". A + button in the panel color, in its corner, adds a deal at that stage.
  - The cards are in the panel color, as in PL2, and each column scrolls on its own.
  - A dragged card tilts slightly and lifts with a stronger shadow. Its old place fades, with a faded copy left in its old column until the drop, and the drop position opens up as a gap.
- **Messages:** a pill in the panel color, with a Sea Green tick, centred at the bottom of the page and clear of the rail. It goes after a few seconds, or stays until you close it if it offers Undo.

## Visual design

### Color tokens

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
| `--secondary` | `#FFC145` | same | Marigold |
| `--tertiary` | `#F78C6B` | same | Coral |
| `--on-bright` | `#073B4C` | same | Midnight text on Sea Green (6.4:1), Marigold (7.5:1) and Coral (5.1:1), in both modes: main buttons, the current section, the message tick, the funnel's bands, the mark |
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
| `--hover` | `#F7FAFA` | `#071F27` | a table row, or a stage on a deal's page, on hover |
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

### Stage and status colors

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

### Dark mode

Dark mode changes colors only. The layout, type, shapes and motion are the same in both modes, and the values are in the two tables above.

- **Surfaces come from the brand:** the page is `#04232E`, and panels, cards, dialogs, pickers, messages and inputs are black. Text is Sea Mist, the brand's ink on dark backgrounds (concern 17).
- **Some things are the same in both modes:** the Midnight rail with its Sea Mist names and Sea Green current section, the mark, and every brand fill with its text. That's Midnight on Sea Green, Marigold and Coral, and white on `--info-strong` and `--alert-strong` (concern 3).
- **Won turns Sea Mist,** since Midnight would vanish on black (concern 1). The funnel's Won band is Sea Mist with Midnight text.
- **The text shades are lighter,** as the brand asks for Sea Green and Marigold on dark backgrounds. Each is its brand color mixed toward white: 35%, or 40% for Cerulean.
- **Tints** are each color at 20% over the dark page, or 25% over black for Marigold and Coral, with Sea Mist text.
- **Tooltips,** the pager's current page and a column heading's + button on hover swap to Sea Mist with Midnight text (`--inverse`).
- **Shadows are black,** and floating things carry a thin `--edge` line, since a black shadow doesn't show on black (concern 18).
- **The browser's own controls,** such as date pickers, selects, tick boxes and scrollbars, follow the mode through `color-scheme`.

### Type

| Use | Font | Size and weight |
|---|---|---|
| Page titles | Instrument Sans | 28px, 600 |
| Panel and section titles | Instrument Sans | 16px, 600 |
| Body and table text | Instrument Sans | 14px, 400, line height 1.5 |
| Labels and column headings | Instrument Sans | 12px, 500, `--ink-muted` |
| Headline figures | JetBrains Mono | 30px, 500 |
| The pipeline's board figures | JetBrains Mono | 20px, 500 |
| A card's value and a column's total | JetBrains Mono | 15px, 600 |
| Other money, counts, percentages and dates in tables, cards and charts | JetBrains Mono | 12 to 13px, tabular figures |
| A single accent line, such as the dashboard's date line | Instrument Serif | 20px, italic |

### Shapes and spacing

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

### Charts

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

### Motion

Moves take 150 to 200ms and ease out: cards settle into place, dialogs fade and scale in slightly. Figures change straight away, with no counting animation. All motion is switched off for anyone who has asked their computer for reduced motion. Switching between light and dark mode is instant, with no fade.

### Words

- Plain business English, with short labels and no exclamation marks.
- Buttons: Add deal, Log activity, Save, Cancel, Edit, Delete, Show more, Clear search, Dark mode, Light mode.
- Money is always shown with its currency, in whole dollars: $12,500. Percentages are written like 75%.
- Dates: Dec 1, 2026. Times: Dec 1, 2026 at 3:20 PM, everywhere, Recent activity included. Follow-ups: Due today, Due tomorrow, Due in 3 days, 1 day overdue, 2 days overdue.
- Stage and status names are capitalized on chips and column headings, and lowercase in sentences ("Maya Chen is now a customer").
- Error messages say what happened and what to do: "Couldn't save the deal. Check that Accountable is still running, then try again."

## Mockups

`docs/mockups/` holds four mockups of the dashboard and the pipeline, each with a Playwright screenshot beside it. They share one set of sample data, in `shared.js`, so their figures match.

| Mockup | What it tried |
|---|---|
| `1-midnight-rail` | A Midnight rail on the left and a calm, even grid. The funnel is horizontal bars, and the board's columns sit on a grey tint. |
| `2-flow` | A white top bar and figures straight on the page. The funnel is a full-width hero flowing left to right. The board has tinted column headings and roomier cards with a probability bar. |
| `3-desk` | A Midnight top band, the day's follow-ups in a column on the left, solid brand-colored tiles, a classic centred funnel, and a dense board. |
| `4-chosen-design` | The chosen design, below. |

## Chosen design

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

Where this file and the mockup differ, this file wins, and the mockup gets corrected.

## Commands and first run

| Command | What it does |
|---|---|
| `npm run dev` | `scripts/dev.mjs`: runs `npm install` if nothing is installed yet (no `node_modules/.package-lock.json`) and `uv sync`, then starts uvicorn and Vite together. It opens the browser at the dashboard once both answer, and stops both on Ctrl+C. It uses only what comes with Node, since it runs before `npm install`. |
| `npm test` | `scripts/test.mjs` installs whatever is missing (`scripts/dev.mjs --install-only`), then runs the frontend's type check, Vitest, pytest, the scripts' tests (`node --test`) and Playwright. Each part runs even if an earlier one fails, a summary says which passed, and it fails if any test fails, a test is left as `.only`, or the unit tests cover less than 80% of the code. |
| `npm run check` | `scripts/check.mjs` installs whatever is missing, then runs Prettier, ESLint, ruff format, ruff check, ty, gitleaks and every part of `npm test`. Each runs even if an earlier one fails, a summary says which passed, and it fails if any of them fails. See [Checks](#checks). |
| `npm run check:quick` | The same, without the end-to-end tests. |
| `npm run format` | Fixes the formatting: Prettier on the frontend, the end-to-end tests and the scripts, and ruff format on the backend. |
| `npm run seed` | Resets the database to the sample data after asking. Takes `-- --yes` and `-- --large`. |
| `npm run types` | Writes the API's description to `frontend/openapi.json` and regenerates `frontend/src/api/schema.d.ts` from it. Run it after any change to the API: `test_openapi.py` fails until you do. |

`docs/STATUS.md` explains how to install Node and uv, how to run the app, and that copying `data/accountable.db` is the backup.

## Checks

`npm run check` runs every check below, then the tests, and fails if any of them fails. `npm run check:quick` leaves out the end-to-end tests.

| Check | What it holds the code to |
|---|---|
| Prettier | The formatting of the frontend, the end-to-end tests, the scripts, the hooks and the CI workflow: single quotes, 120 characters a line. `.prettierignore` leaves out the two generated API files. |
| ESLint | The recommended rules of `@eslint/js`, `typescript-eslint`, React Hooks and `jsx-a11y` (accessibility). A warning fails too. |
| ruff format, ruff check | The backend's formatting (120 characters a line) and ruff's default rules. |
| Complexity | At most 15 per function: ESLint's `complexity` and ruff's C901. |
| tsc, ty | The frontend's and the backend's types. A ty warning fails too. |
| gitleaks | No secrets in any commit or in the files on disk, by gitleaks' own rules. Only the git-ignored `.env` may hold one. gitleaks' defaults skip installed Python packages by their Mac and Linux path, so `.gitleaks.toml` skips them by their Windows path too. |
| Tests | Every part of `npm test`, with at least 80% unit test coverage (see [Testing](#testing)). |

`npm run format` fixes what Prettier and ruff format find. The rest needs fixing by hand: a check is never quieted with a disable comment, an ignored file or a weaker rule.

### Hooks

Three hooks run checks without being asked:

- **Before each commit**, lefthook (`lefthook.yml`) formats the staged files with Prettier and ruff format and stages the result. Then it runs ESLint and ruff check on the staged files, tsc and ty, and gitleaks on the staged changes, and the commit fails if any of them fails. A check whose kind of file isn't staged is skipped, and the tests are left to `npm run check`, so a commit takes about 10 seconds. `npm install` installs the hook, through the `prepare` script.
- **When Claude Code finishes a turn**, `.claude/hooks/check-on-stop.mjs` runs `npm run check:quick`. If it fails, Claude is sent back with the failing parts' output, once: when Claude stops again, Claude Code marks the stop as a second one (`stop_hook_active`), and the hook lets it stop whatever the checks say, so it can't loop. The full output is kept in `node_modules/.cache/check-on-stop/`. It never runs beside another run: while `npm test` or a check is running, such as an `npm run check` left in the background, it lets Claude stop and shows a message that it skipped, since two Vitest runs refuse to share the coverage folder and a second run would slow the end-to-end tests. Such a turn ends with nothing checked by the hook, so it's on Claude to read that run's summary when it ends and fix what failed (`AGENTS.md` says so). Each run keeps a file named after its process id in `node_modules/.cache/check-runs/` (`scripts/parts.mjs`). It writes the file before it installs anything, rewrites it every 30 seconds however long a part takes, and removes it when it ends, Ctrl+C included. The hook ignores a file whose process has ended or that hasn't been rewritten for 2 minutes: a killed run stops rewriting its file, so it's noticed within 2 minutes even when Windows gives its process id to another program. `scripts/parts.test.mjs` tests all of this, the hook's skip included, though Ctrl+C only on Mac and Linux.
- **Before Claude Code changes a file**, `.claude/hooks/protect-env.mjs` blocks any edit to a file named `.env`: by the file tools, by the path they're given or the file it links to, and by a shell command that names `.env` and could write it, through a redirect or a command that writes, copies, moves or deletes files. The shell check is a pattern match on the command line, so it can't see a program that writes `.env` without naming it.

### Subagents

Two Claude Code subagents, in `.claude/agents/`, each run on Sonnet. Each file sets the tools the subagent may use and a PreToolUse hook of its own, which runs only while that subagent works. Claude Code skips a subagent's hooks until the folder is trusted.

- **reviewer** reviews the changes on a branch, a commit or a range against `docs/REVIEW.md`, after reading `AGENTS.md`, `docs/spec.md`, `docs/STANDARDS.md` and the change's own folder. It reports its findings by severity: Important (as `docs/REVIEW.md` defines it), Should fix, then at most five nits, followed by a line for each pass and what it couldn't check. It never changes anything.
  - Its tools are Read, Grep, Glob and Bash, with no tool that edits.
  - Claude Code can't limit Bash to some commands, so `.claude/hooks/reviewer-read-only.mjs` reads each command line before it runs. It splits the line into commands and words the way a shell does, quotes included, and blocks it unless every command in it reads: git's reading subcommands (such as `diff`, `log`, `show`, `status`, `grep`, `blame`, `merge-base`, and `branch` to list), `grep` on named files, `find` without `-exec` or `-delete`, and text tools such as `cat`, `head`, `wc`, `sort` and `diff`. It also blocks a redirect into a file (`2>&1` and `>/dev/null` are allowed), a command run inside the line (`$(…)` or a backtick), git's `--output`, and anything that could read `.env`: naming it to a command other than git, a pattern such as `.e*`, `grep -r` (`git grep` and the Grep tool skip ignored files), and git's `--no-index`. Git reads only what it tracks, so `git grep ".env"` still searches the code for the name. A blocked command is refused with the reason and the list of what's allowed. Anything the hook doesn't recognise is blocked, and it's a guard against mistakes, not a sandbox.
- **ui-check** checks the running app in the browser with the Playwright MCP server (`.mcp.json`). It opens each page, or the ones it's asked about, at 1520×1000 in light and dark mode, takes a screenshot of each and checks it against the brand skill (preloaded) and this spec. Then it reports what's broken, off-brand or not as the spec says, with each screenshot's path. It doesn't start the app: if `npm run dev` isn't running, it says so and stops.
  - Its tools are Read, Grep, Glob and the Playwright server's tools, less those that type, fill in forms, drag, upload files or run code outside the page. The app holds the person's real data, so it only opens dialogs and closes them, and never saves, deletes or moves a record.
  - `.claude/hooks/ui-check-files.mjs` blocks any Playwright tool whose `filename` falls outside `.playwright-mcp/`, which git ignores. The server resolves a relative name against the project, so without it a screenshot named `dashboard.png` would land in the project root, and a result could overwrite code.

### CI

On GitHub, `.github/workflows/ci.yml` runs one job, `check`, on every push to any branch, on GitHub's Ubuntu runner. It needs no secrets, and its token can only read the repo.

1. It checks out every commit and runs `scripts/gitleaks.mjs` with the runner's own Node, so a leaked secret anywhere in the history or the files fails the run before anything is installed.
2. It installs Node 26 and the latest uv. `astral-sh/setup-uv` has no major version tags, so the workflow names a release (`v10.4.1`).
3. `npm ci` and `uv sync --locked` install the packages exactly as locked, and fail if `package-lock.json` or `uv.lock` is out of date.
4. `npm run check` runs every check and test, with the Google Chrome that comes on the runner. It runs gitleaks again, which takes a few seconds.
5. If the run fails, it uploads the Playwright report as an artifact named `playwright-report`. When `CI` is set, as it is on GitHub, Playwright writes an HTML report with each failed test's trace and screenshot, as well as its usual list.

## Security

- The backend listens on 127.0.0.1 only, so nothing else on the network can reach the data. It also answers only requests addressed to `127.0.0.1` or `localhost` (Starlette's `TrustedHostMiddleware`), so a web page open in the same browser can't reach it by pointing a domain of its own at 127.0.0.1 (DNS rebinding).
- SQLAlchemy Core binds every value, and there's no raw SQL. Pydantic checks every request, including the limits in FM10. Search escapes `%` and `_`, so they match literally.
- React escapes all text. Website links open only if they start with `http://` or `https://`, with `rel="noopener noreferrer"`.
- There are no secrets. `.env` stays git-ignored for later, and so does the whole `data/` folder, which holds every contact's details. Claude Code can't edit `.env` (see [Hooks](#hooks)), gitleaks checks each commit before it's made, and on GitHub it scans the whole repo again on every push (see [CI](#ci)).

## Testing

The tests use their own database, in a temporary folder, chosen through `ACCOUNTABLE_DB`. The end-to-end tests start their own servers on other ports (8001 and 5174), so they never touch your data and can run while `npm run dev` is running. Playwright uses the installed Chrome (`channel: "chrome"`), one worker, and a 1520×1000 window.

- **Backend unit tests (pytest):** the clock is fixed at Tuesday, Dec 1, 2026, 10:00 AM.
  - every stage rule, including entries, customers, furthest stage, close dates and probabilities;
  - positions and renumbering;
  - changing a deal's organization and main contact;
  - delete unlinking, cascades and delete-impact counts;
  - each timeline query;
  - search, sort, filter and paging for each table;
  - every dashboard figure, against hand-worked data;
  - validation and the error shapes;
  - the host check;
  - that the API's types are up to date (`test_openapi.py`);
  - that the sample data keeps its promises (SD2 to SD5), that a reset works with another connection open, and that the database survives a restart.
- **Frontend unit tests (Vitest),** run in `America/Los_Angeles` to catch dates off by a day. They sit beside the code and draw each piece the way a user sees it, with the backend replaced by `src/test/fakeApi.ts`:
  - formatting of money, dates and follow-ups; expected revenue and its rounding; the pager's figures; the delete dialog's wording;
  - the API client's errors, each query and change, and the instant updates and their undoing when a save fails;
  - the shared components, the four forms (checks, what's sent, keeping what's typed) and the pickers;
  - the mode: the toggle's icon, name and tooltip, switching, what's stored, and that switching still works when the browser won't store the choice;
  - the color tokens (`styles/tokens.test.ts`): no raw color outside `tokens.css`, every `var(--…)` defined there, dark mode setting only tokens light mode has, the select's arrow matching `--ink-muted`, and the text and background pairs of QA3 at 4.5:1 or more in both modes;
  - every table, record page and dashboard panel, including empty states and errors;
  - the board: cards and figures, keyboard drops, the move sent, the message after it, the rollback, and drawing only the cards in view.
- **The scripts' tests (`node --test`),** in `scripts/parts.test.mjs`, test how a run of `npm test` or a check marks itself and how the Stop hook tells that one is in progress. Each test uses a folder of its own under `node_modules/.cache/`, except the hook's, which adds a run to the real folder of runs so that the hook never starts a check:
  - a run whose process is alive is listed; one whose process has ended, whose file hasn't been rewritten for 2 minutes, or whose file isn't named after a process id is ignored and its file removed; on Mac and Linux, a run in a process the user may not signal still counts;
  - a run rewrites its file, even after it was taken as stale, and removes it when it stops;
  - a run writes its file before it installs; when the install fails it runs no part and exits with 1; and on Mac and Linux, Ctrl+C ends it and takes its file;
  - the hook lets Claude stop without a check while a run is in progress, and at once when it was already sent back.
- **End-to-end tests (Playwright).** Every test fails on a console error or warning, or on a request that leaves the computer. The tests reset their data with the seed command. A second backend on port 8002, on the same database file, proves that a new process sees every saved change. The first nine files are numbered after the MVP's nine success criteria, which is why their comments say "Criterion 1" and so on. Later files carry on the numbering:
  1. `01-start`: the app opens on the dashboard with sample data on every screen.
  2. `02-tables`: add, search, sort, page, edit and delete on each table. Every change survives a refresh and a restart. A new deal needs a name, an organization and a value. The delete dialog's wording is right and linked records stay unlinked. Seeding again brings back the sample data.
  3. `03-filters-and-links`: the status filter works, and record pages show their links.
  4. `04-pipeline`: dragging between and within columns persists after a refresh, including drops started the moment the one before is let go. Probability and totals change at once, and the old place fades. A deal added in a column takes its stage. Late chips show. Won and Lost hold only the last 30 days.
  5. `05-timelines`: activities and follow-ups appear in the right timelines, newest first. Stage entries appear. Follow-ups show on the dashboard and can be ticked done.
  6. `06-dashboard`: dashboard figures match the API. A win counts this month, gets today's date and makes its main contact a customer.
  7. `07-screens`: a screenshot of every screen at 1520px and 1280px, in both modes, saved to `test-results/screens/`. Light mode is compared by eye with the chosen mockup, and dark mode with the colors under [Dark mode](#dark-mode). No text spills out of its box at 1024px.
  8. `08-speed`: with `--large` data, each screen shows within a second, timed inside the page from the click to the first frame with its data. A drag, an edit and an add show before the server replies.
  9. `09-console`: no console errors or warnings on any screen, form or dialog, and axe finds no serious or critical problems, in both modes.
  10. `10-dark-mode`: the app opens in light mode. The toggle switches every section to dark mode and back, and names the mode it switches to. The choice survives a reload, and a page reloaded in dark mode is dark before the app loads. A new browser starts in light mode, and so does one holding an unknown stored value.

- **Coverage:** the unit tests must cover at least 80% of the code. Vitest measures lines, statements, functions and branches in `frontend/src`, leaving out the tests and their helpers in `src/test/`, `main.tsx` (it only mounts the app) and the generated `schema.d.ts`. pytest measures statements and branches in `backend/accountable`. The scripts' tests have no coverage measure.

Passing tests isn't enough on its own: before a change is called done, someone uses it in Chrome the way a salesperson would, with the console open, and checks each screen by eye, in both modes.

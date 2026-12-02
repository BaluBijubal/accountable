# Intent: the Accountable MVP

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## Proposed outcome

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. This first version, the MVP, is a complete sales CRM for one person, running on their own computer. Think of it as a private Salesforce that does the everyday CRM essentials really well. It should feel sharp, modern and professional, and be a pleasure to use.

### Five sections

- **Dashboard**, the landing page: how sales are going at a glance. Deals won and revenue won month by month over the last 12 months, including this one, the open pipeline and its expected revenue (each deal's value times its probability of close), a sales funnel showing how much value reaches each stage, recent activity, and the follow-ups that are coming up (due in the next 7 days) or overdue (past their date and not done). It should be visually stunning, with at least a line chart, a bar chart and a visual of the pipeline. Which figures each one shows, and how, is the designer's call.
- **Organizations**: the companies we do business with. Open one to see its contacts, its deals and a timeline of everything that has happened with its contacts and deals.
- **Contacts**: the people we deal with, including leads and customers, with a filter by status. Open one to see their organization and a timeline of everything that has happened with them.
- **Deals**: the potential sales, with each one's stage, value and close date. Open one to see its details and its timeline. A deal still open after its expected close date stands out, in the table and on its pipeline card.
- **Pipeline**: the deals as cards on a board, one column per stage. Drag a card to another column to change the deal's stage, or within a column to change its place; a card can be dropped anywhere in a column, and it stays where it was dropped. A new deal can be added straight into a column, at that stage. The board shows the total value and expected revenue of the deals still open, each column shows its own, and the figures change as soon as a card moves. The Won and Lost columns show only the deals won or lost in the last 30 days, so the board stays on current work; older ones are still in the Deals table and on the dashboard.

Every table has a search box, columns you can sort by clicking their headings, 25 rows to a page with controls to move between pages, a way to add a new record, and edit and delete on each row. Searching and sorting cover every record, not only the page on screen. That's how we add a new deal, a new lead or a new customer.

Deleting asks first, and says what will happen to the records linked to the one being deleted. Linked records are kept, not deleted with it: deleting an organization keeps its contacts and deals and clears their organization, and deleting a contact keeps its deals and clears it as their main contact. The activities logged on a contact or deal are deleted with it.

From any contact or deal you can log an activity (a note, call or email) and give it a follow-up date. An activity logged on a deal also appears in its main contact's timeline, and an organization's timeline brings together the activities of all its contacts and deals. A follow-up shows on the dashboard as a task from 7 days before it's due until it's marked done, which can be done from the dashboard or from the timeline. Activities can be edited and deleted too.

Some entries appear by themselves. When a deal moves to another stage, including Won or Lost, an entry such as "Moved from Proposal to Negotiation" appears in its timeline and in the dashboard's recent activity. When a deal is won, its main contact becomes a customer if they weren't one already, and an entry in their timeline says so; they stay a customer if the deal later moves out of Won. These automatic entries can be edited and deleted like any other activity.

### Four kinds of record

- **Organization**: a company we do business with. Name, website, industry and notes. An organization has many contacts and many deals. Only the name is required.
- **Contact**: a person we deal with. Name, email, phone, job title, the organization they belong to, and a status (lead, qualified or customer). A lead is a contact with the lead status, so there's no separate list of leads. Only the name is required: a contact needn't belong to an organization, for freelancers and early leads.
- **Deal**: a potential sale. Name, the organization and the main contact it is with, its stage (New, Qualified, Proposal, Negotiation, Won or Lost), its value in US dollars, its probability of close, and its expected or actual close date. A new deal needs a name, an organization and a value. The main contact is optional, and is one of that organization's contacts. A deal whose organization has been deleted shows "No organization" until another is chosen.
  - Each stage has a usual probability of close: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100% and Lost 0%. A deal takes its new stage's probability when it moves; a probability set by hand is kept until the stage changes.
  - When a deal moves to Won or Lost, its close date becomes today, the actual close date, and it can still be edited afterwards. A win counts toward the month it was won.
- **Activity**: something that happened, or needs to happen, with a contact or deal. Type (note, call or email), the contact or deal it relates to, a description and when it happened, and optionally a follow-up date and whether it's done.

### Sample data

Accountable comes with realistic sample data for a small B2B software company that sells subscriptions and setup projects, so every screen looks alive the first time it starts: organizations across several industries, contacts at every status, deals worth roughly $5,000 to $150,000 at every stage (including deals won and lost over the past months, some of them in the last 30 days, deals expected to close in the months ahead and a few running late), and activities with some follow-ups due soon and some overdue.

### Look and feel

The look follows Accountable's brand guidelines, which take priority over any general design guidance. The MVP is light mode, designed for a laptop or desktop screen.

## Affected users and systems

- One salesperson at a small B2B software company that sells subscriptions and setup projects to businesses in several industries. They use Accountable on their own computer every day. The rest of the sales team joins later.
- No other systems are involved yet.

## Constraints

- The technology in `docs/TECH_STACK.md`.
- It runs locally with one documented command that works on Mac, Linux and Windows, and needs no internet connection to use.
- Every change is kept: it's still there after a browser refresh, and every time the app starts it shows every change made before.
- One documented command resets the data to the sample data, to start again from scratch.
- It stays fast after a year of daily use, with a few thousand of each kind of record.
- Not in the MVP: sign-in, user accounts or several users; a dark mode or a layout for phones; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data.

## Success criteria

1. Someone non-technical can start Accountable with the one documented command, open it in a browser and land on the dashboard, with sample data on every screen.
2. Organizations, contacts (leads, qualified contacts and customers) and deals can each be added, found by searching, sorted, edited and deleted from their tables, and every change is still there after a refresh and after a restart. Tables show 25 rows to a page, and searching and sorting cover every record. A new deal can't be saved without a name, an organization and a value. Deleting asks first, says what will happen to the linked records, and keeps them, unlinked. The reset command brings back the sample data.
3. Contacts can be filtered by status, and each record's page shows the records it's linked to.
4. Dragging a deal to another column on the pipeline changes its stage and sets its probability of close to that stage's usual one, and the deals list shows both. A card dropped anywhere in a column, including higher or lower in its own column, stays there after a refresh. The board's and the columns' totals and expected revenue change as soon as the card moves. A deal added in a column starts at that stage, late deals stand out, and the Won and Lost columns show only the last 30 days.
5. An activity or follow-up logged on a contact or deal appears in its timeline, newest first, and so does an entry for each change of stage. One logged on a deal also appears in its main contact's timeline and its organization's. Follow-ups show on the dashboard as upcoming (due in the next 7 days) or overdue until they're marked done.
6. The dashboard's figures match the data, and they reflect a deal marked won or a new follow-up. A deal marked won gets today as its close date, counts toward this month's deals won and revenue won, and makes its main contact a customer.
7. Every screen is sharp, modern and professional, and follows the brand. The dashboard is visually stunning, with a line chart, a bar chart and a visual of the pipeline.
8. It feels instant: with a few thousand of each kind of record, every screen shows within a second, and edits, drags and new records show at once, without reloading the page.
9. Before it's called done, someone has used it end to end in a real browser, the way a salesperson would: every section and every action above, each screen checked by eye, with no errors in the browser's console. Passing tests is necessary, but it isn't enough.

## Open questions

- Sign-in, several people sharing the same data, and a record of who did what are for a later intent.
- Making Accountable available to people beyond the computer it runs on is for later too.

# Spec: Dashboard

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Requirements

### Dashboard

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
- **DB6.** Recent activity lists the 10 latest entries up to now, automatic ones included. Each one links to its record and shows who added it (PE3).
- **DB7.** The figures match the data and change without a reload after any change you make anywhere. Other people's changes show the next time the dashboard fetches its data (concern 22).
- **DB8.** With no data at all, the charts show 12 months at zero and the panels say "No follow-ups due" and "No activity yet".

## Design

### Screens

The chosen design, `docs/mockups/4-chosen-design.html`, sets the layout and look of the shell, the dashboard and the pipeline. The other screens follow it. This section sets what each screen holds.

- **Dashboard,** with every panel on the page background:
  - The page title, with the date on the right in Instrument Serif italic.
  - Four headline panels in a row (two by two below 1200px). Open pipeline is the widest: its figure, the number of open deals, the band split by stage, and a two-by-two legend with each stage's value. Expected revenue, Won this month (with last month beside it) and Won in the last 12 months follow.
  - The revenue-won bar chart, about two-thirds wide, beside the deals-won line chart. The two share one tooltip.
  - The sales funnel beside the follow-ups, at equal width and height. The follow-ups list scrolls inside its panel, under Overdue and Next 7 days, with the counts as chips in the panel's header.
  - Recent activity across the full width, in two columns, each entry with a tinted icon for its type and who added it after its time.

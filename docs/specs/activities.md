# Spec: Activities and timelines

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Requirements

### Activities and timelines

- **AC1.** Contact and deal pages have Log activity. Its form has:
  - Type: Note, Call or Email. It starts at Note.
  - Description, which is required.
  - When: a date and time, which starts at now by the team's clock, wherever the browser is (concern 23).
  - Follow-up date, which is optional.
  - Done, which appears once there's a follow-up date. Clearing the follow-up date clears Done.
- **AC2.** A timeline lists its entries newest first by When. Each entry shows:
  - an icon for its type,
  - the description, when it happened and who added it: a person's name, or "Sample data" (PE3),
  - its follow-up, if any: "Due Dec 4", "Due today", "3 days overdue" or "Done",
  - and, outside the record it was logged on, where it was logged: "on Brightwater annual subscription" or "with Maya Chen".
- **AC3.** What each timeline shows (each entry appears once):
  - A deal: the entries logged on it.
  - A contact: the entries logged on them, plus those logged on deals where they're now the main contact.
  - An organization: the entries logged on its current contacts and on its current deals.
- **AC4.** Every entry, automatic ones included, can be edited with the same form and deleted. Automatic entries have their own icon, which they keep when edited.
- **AC5.** A follow-up can be ticked as done in a timeline or on the dashboard. A message confirms it and offers Undo.
- **AC6.** A timeline shows 50 entries at first, then Show more.

## Design

### Backend rules

All of these live in `rules.py` and run inside the request's transaction.

- **Activities**: Done needs a follow-up date, and clearing the follow-up date clears Done. Editing an automatic entry keeps its kind.
- **Who added it**: an automatic entry is added by the person whose change wrote it, such as the person who moved the deal (PE2).

# Spec: Organizations, contacts and deals

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Requirements

### Tables

These apply to the Organizations, Contacts and Deals tables.

- **TB1.** Columns:
  - Organizations: Name, Industry, Website, Contacts, Open deals and Open value.
  - Contacts: Name, Organization, Job title, Email, Phone and Status.
  - Deals: Name, Organization, Main contact, Stage, Value, Probability and Close date.
- **TB2.** The search box matches any part of these fields, ignoring case (concern 15):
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

### Adding and editing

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

### Deleting

- **DE1.** Delete asks first. The dialog names the record and says, with counts, what happens to the linked records. Counts of zero are left out.
  - "Delete Brightwater Clinics? Its 4 contacts and 6 deals will be kept, with no organization. This can't be undone."
  - "Delete Maya Chen? The 2 deals with Maya Chen as main contact will be kept, with no main contact. The 9 activities logged on Maya Chen will be deleted. This can't be undone."
  - "Delete Brightwater annual subscription? Its 5 activities will be deleted. This can't be undone."
  - "Delete this activity? This can't be undone."
- **DE2.** The dialog's Delete button is Raspberry. Cancel has focus when the dialog opens.
- **DE3.** Deleting from a record's page goes back to its table.
- **DE4.** Deleting an organization clears it from its contacts and deals. Deleting a contact clears it as main contact on its deals. Activities logged on a deal stay with the deal. Activities logged on the deleted contact, or on the deleted deal, are deleted with it.

### Record pages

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
- **RP5.** Each record's page shows who added it and when, and who last changed it and when (PE2, PE3).

## Design

### Backend rules

All of these live in `rules.py` and run inside the request's transaction.

- **Organization and main contact**:
  - When a deal's organization changes and the request sends back the same main contact, they're kept only if they're at the new organization, and cleared otherwise.
  - A newly chosen main contact from another organization is refused: "Choose a contact at this organization".
- **Delete**:
  - The database's own rules do the unlinking (`SET NULL`) and the cascade to activities.
  - The delete-impact endpoint counts what will happen before the dialog opens.

### Frontend

- **Tables:** one shared `DataTable` on TanStack Table, in manual mode, so the server sorts and pages. The search, sort, filter and page live in the address (`useTableParams`). The search waits 200ms after the last key before it asks the server.
- **Forms:** React Hook Form with a Zod schema per record. The schemas match the backend's checks. A form fills itself in only when its dialog opens (`forms/useFillOnOpen.ts`), so a redraw or a fresh fetch can't clear what's typed (FM9).

### Screens

The chosen design, `docs/mockups/4-chosen-design.html`, sets the layout and look of the shell, the dashboard and the pipeline. The other screens follow it. This section sets what each screen holds.

- **Tables:** the title with a count ("Deals · 2,340"), then search, the status filter on Contacts and Add on one line. The table follows, with the pager under it. Rows are 44px high. Numbers are right-aligned in JetBrains Mono. Edit and Delete are icon buttons at the end of each row, with their names as tooltips.
- **Record pages:** a header with the name, chips and actions, then the details and linked records on the left and the timeline on the right. The details end with Added and Last changed (see [Sign-in and people](people.md#screens)).

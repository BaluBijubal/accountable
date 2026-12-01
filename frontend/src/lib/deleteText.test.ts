import { describe, expect, it } from 'vitest';
import { activityDeleteText, contactDeleteText, dealDeleteText, organizationDeleteText } from './deleteText';

describe('the delete wording (DE1)', () => {
  it('matches each example word for word', () => {
    expect(organizationDeleteText('Brightwater Clinics', { contacts: 4, deals: 6 }).full).toBe(
      "Delete Brightwater Clinics? Its 4 contacts and 6 deals will be kept, with no organization. This can't be undone.",
    );
    expect(contactDeleteText('Maya Chen', { deals: 2, activities: 9 }).full).toBe(
      "Delete Maya Chen? The 2 deals with Maya Chen as main contact will be kept, with no main contact. The 9 activities logged on Maya Chen will be deleted. This can't be undone.",
    );
    expect(dealDeleteText('Brightwater annual subscription', { activities: 5 }).full).toBe(
      "Delete Brightwater annual subscription? Its 5 activities will be deleted. This can't be undone.",
    );
    expect(activityDeleteText().full).toBe("Delete this activity? This can't be undone.");
  });

  it('leaves out counts of zero', () => {
    expect(organizationDeleteText('Halden Freight', { contacts: 0, deals: 3 }).full).toBe(
      "Delete Halden Freight? Its 3 deals will be kept, with no organization. This can't be undone.",
    );
    expect(organizationDeleteText('Halden Freight', { contacts: 2, deals: 0 }).full).toBe(
      "Delete Halden Freight? Its 2 contacts will be kept, with no organization. This can't be undone.",
    );
    expect(organizationDeleteText('Halden Freight', { contacts: 0, deals: 0 }).full).toBe(
      "Delete Halden Freight? This can't be undone.",
    );
    expect(contactDeleteText('Owen Park', { deals: 0, activities: 3 }).full).toBe(
      "Delete Owen Park? The 3 activities logged on Owen Park will be deleted. This can't be undone.",
    );
    expect(dealDeleteText('Setup project', { activities: 0 }).full).toBe("Delete Setup project? This can't be undone.");
  });

  it('gets singular and plural right', () => {
    expect(organizationDeleteText('Acme', { contacts: 1, deals: 1 }).full).toBe(
      "Delete Acme? Its 1 contact and 1 deal will be kept, with no organization. This can't be undone.",
    );
    expect(contactDeleteText('Maya Chen', { deals: 1, activities: 1 }).full).toBe(
      "Delete Maya Chen? The 1 deal with Maya Chen as main contact will be kept, with no main contact. The 1 activity logged on Maya Chen will be deleted. This can't be undone.",
    );
    expect(dealDeleteText('Setup project', { activities: 1 }).full).toBe(
      "Delete Setup project? Its 1 activity will be deleted. This can't be undone.",
    );
  });
});

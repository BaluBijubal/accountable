/** Small records for the screens' tests (two organizations, two contacts and two deals), and their helpers. */
import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import type {
  Contact,
  ContactDetail,
  ContactPage,
  Deal,
  DealDetail,
  DealSummary,
  OrganizationDetail,
  OrganizationRow,
  StatusCounts,
  TimelinePage,
} from '../api/types';
import type { FakeRequest } from './fakeApi';

const stamp = { created_at: '2026-11-01T10:00:00', updated_at: '2026-11-01T10:00:00' };

/** Who added a record and who last changed it, on its page (RP5). */
export const who = { added_by: 'Robin Voss', changed_by: 'Tess Marsh' };

export const brightwater: OrganizationRow = {
  id: 1,
  name: 'Brightwater Clinics',
  industry: 'Healthcare',
  website: 'https://www.brightwater.example/',
  contact_count: 4,
  open_count: 3,
  open_value: 42_000,
};

/** Just added: no industry, website, contacts or deals. */
export const halden: OrganizationRow = {
  id: 2,
  name: 'Halden Freight',
  industry: null,
  website: null,
  contact_count: 0,
  open_count: 0,
  open_value: 0,
};

export const maya: Contact = {
  id: 5,
  name: 'Maya Chen',
  email: 'maya@brightwater.example',
  phone: '+1 555 0100',
  job_title: 'Head of Operations',
  organization_id: 1,
  organization: { id: 1, name: 'Brightwater Clinics' },
  status: 'customer',
  ...stamp,
};

/** A lead with nothing filled in but the name. */
export const tom: Contact = {
  id: 6,
  name: 'Tom Reyes',
  email: null,
  phone: null,
  job_title: null,
  organization_id: null,
  organization: null,
  status: 'lead',
  ...stamp,
};

/** Open, and late: its close date has passed. */
export const subscription: Deal = {
  id: 3,
  name: 'Brightwater annual subscription',
  organization_id: 1,
  organization: { id: 1, name: 'Brightwater Clinics' },
  contact_id: 5,
  contact: { id: 5, name: 'Maya Chen' },
  stage: 'proposal',
  value: 18_500,
  probability: 50,
  close_date: '2026-11-20',
  position: 1,
  expected: 9_250,
  is_late: true,
  ...stamp,
};

/** Its organization and main contact were deleted, and it has no close date. */
export const tracking: Deal = {
  id: 4,
  name: 'Fleet tracking pilot',
  organization_id: null,
  organization: null,
  contact_id: null,
  contact: null,
  stage: 'new',
  value: 7_200,
  probability: 10,
  close_date: null,
  position: 2,
  expected: 720,
  is_late: false,
  ...stamp,
};

export function summary(deal: Deal): DealSummary {
  const { id, name, stage, value, probability, close_date, is_late } = deal;
  return { id, name, stage, value, probability, close_date, is_late };
}

export const brightwaterDetail: OrganizationDetail = {
  id: 1,
  name: 'Brightwater Clinics',
  website: 'https://www.brightwater.example/',
  industry: 'Healthcare',
  notes: 'Renews every January.',
  ...stamp,
  ...who,
  open_count: 3,
  open_value: 42_000,
  won_value: 120_000,
  contacts: [
    { id: 5, name: 'Maya Chen', job_title: 'Head of Operations', status: 'customer' },
    { id: 6, name: 'Tom Reyes', job_title: null, status: 'lead' },
  ],
  deals: [summary(subscription), summary({ ...tracking, stage: 'won', close_date: '2026-10-02' })],
};

export const mayaDetail: ContactDetail = { ...maya, ...who, deals: [summary(subscription)] };

export const subscriptionDetail: DealDetail = { ...subscription, ...who };

/** One page of a table, as the API sends it. */
export function tablePage<T>(items: T[], total: number, page: number) {
  return { items, total, page, page_size: 25 };
}

export function contactPage(items: Contact[], total: number, counts: StatusCounts): ContactPage {
  return { ...tablePage(items, total, 1), status_counts: counts };
}

export const noTimeline: TimelinePage = { items: [], has_more: false };

/** A timeline with one call, logged on Maya Chen. */
export const callWithMaya: TimelinePage = {
  items: [
    {
      id: 11,
      type: 'call',
      kind: 'logged',
      description: 'Called about the renewal',
      occurred_at: '2026-11-18T15:20:00',
      follow_up_date: null,
      done: false,
      contact_id: 5,
      deal_id: null,
      record: { kind: 'contact', id: 5, name: 'Maya Chen' },
      added_by: 'Tess Marsh',
      ...stamp,
    },
  ],
  has_more: false,
};

/** The requests made, as "GET /api/deals?page=2". */
export const asked = (requests: FakeRequest[]) => requests.map((r) => `${r.method} ${r.path}`);

/** A table's row, found by the record's name. */
export const rowOf = (name: string) => screen.findByRole('row', { name: new RegExp(name) });

/**
 * Holds every POST until the returned function is called, so a new record can be seen on screen
 * before the server answers. Call it after `fakeApi`, whose answers it passes on.
 */
export function holdPosts() {
  const answer = fetch;
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    if (init?.method === 'POST') await held;
    return answer(input, init);
  });
  return release;
}

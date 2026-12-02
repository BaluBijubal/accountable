import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { activitySchema, contactSchema, dealSchema, organizationSchema } from './schemas';

function errors(result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  if (result.success) return {};
  return Object.fromEntries(result.error!.issues.map((i) => [String(i.path[0]), i.message]));
}

const deal = {
  name: 'Annual subscription',
  organization_id: 1,
  contact_id: null,
  stage: 'new' as const,
  value: '12,500',
  probability: '10',
  close_date: '',
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 1, 10, 0));
});
afterEach(() => vi.useRealTimers());

describe('required fields', () => {
  it('says what a new deal needs', () => {
    const result = dealSchema().safeParse({ ...deal, name: ' ', organization_id: null, value: '' });
    expect(errors(result)).toEqual({
      name: 'Enter a name',
      organization_id: 'Choose an organization',
      value: 'Enter a value',
    });
  });

  it('lets an existing deal with no organization save without one', () => {
    expect(dealSchema({ requireOrganization: false }).safeParse({ ...deal, organization_id: null }).success).toBe(true);
  });

  it('needs a name for organizations and contacts', () => {
    expect(errors(organizationSchema.safeParse({ name: '', website: '', industry: '', notes: '' }))).toEqual({
      name: 'Enter a name',
    });
    const contact = { name: '', email: '', phone: '', job_title: '', organization_id: null, status: 'lead' };
    expect(errors(contactSchema.safeParse(contact))).toEqual({ name: 'Enter a name' });
  });
});

describe('values', () => {
  it.each([
    ['12,500', 12_500],
    ['$12,500', 12_500],
    ['0', 0],
    ['1,000,000,000', 1_000_000_000],
  ])('takes %s as whole dollars', (text, value) => {
    const result = dealSchema().safeParse({ ...deal, value: text });
    expect(result.success && result.data.value).toBe(value);
  });

  it.each(['12.50', '-5', 'abc', '1,000,000,001'])('refuses %s', (text) => {
    expect(errors(dealSchema().safeParse({ ...deal, value: text }))).toEqual({
      value: 'Enter a whole number of dollars, from $0 to $1,000,000,000',
    });
  });
});

describe('probability', () => {
  it.each([
    ['0', 0],
    ['75', 75],
    ['100', 100],
    ['60%', 60],
  ])('takes %s', (text, value) => {
    const result = dealSchema().safeParse({ ...deal, probability: text });
    expect(result.success && result.data.probability).toBe(value);
  });

  it.each(['101', '-1', '12.5', ''])('refuses %s', (text) => {
    expect(errors(dealSchema().safeParse({ ...deal, probability: text }))).toEqual({
      probability: 'Enter a whole number from 0 to 100',
    });
  });
});

describe('email', () => {
  const contact = { name: 'Maya', email: '', phone: '', job_title: '', organization_id: null, status: 'lead' as const };
  it('has to look like one if given', () => {
    expect(contactSchema.safeParse({ ...contact, email: 'maya@bw.com' }).success).toBe(true);
    expect(contactSchema.safeParse(contact).success).toBe(true);
    expect(errors(contactSchema.safeParse({ ...contact, email: 'maya@bw' }))).toEqual({
      email: 'Enter an email address like name@example.com',
    });
  });
});

describe('close dates', () => {
  it("won't let a won or lost deal close after today", () => {
    for (const stage of ['won', 'lost'] as const) {
      expect(errors(dealSchema().safeParse({ ...deal, stage, close_date: '2026-12-02' }))).toEqual({
        close_date: "A won or lost deal can't close after today",
      });
      expect(dealSchema().safeParse({ ...deal, stage, close_date: '2026-12-01' }).success).toBe(true);
    }
    expect(dealSchema().safeParse({ ...deal, stage: 'proposal', close_date: '2027-03-01' }).success).toBe(true);
  });

  it('saves an empty close date as none', () => {
    const result = dealSchema().safeParse(deal);
    expect(result.success && result.data.close_date).toBe(null);
  });
});

describe('activities', () => {
  const activity = {
    type: 'call' as const,
    description: 'Called',
    occurred_at: '2026-12-01T10:00',
    follow_up_date: '',
    done: false,
  };

  it('needs a description and a time', () => {
    expect(errors(activitySchema.safeParse({ ...activity, description: '  ', occurred_at: '' }))).toEqual({
      description: 'Enter a description',
      occurred_at: 'Enter a date and time',
    });
  });

  it('needs a follow-up date before Done', () => {
    expect(errors(activitySchema.safeParse({ ...activity, done: true }))).toEqual({
      done: 'Add a follow-up date before ticking Done',
    });
    expect(activitySchema.safeParse({ ...activity, done: true, follow_up_date: '2026-12-04' }).success).toBe(true);
  });
});

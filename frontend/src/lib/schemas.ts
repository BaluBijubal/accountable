/**
 * The Zod schemas for the four forms. They match the backend's checks and use the same
 * plain-English messages (backend/accountable/schemas.py), so a mistake is caught before saving.
 * Form fields are strings while you type; the schemas turn them into what the API takes.
 */
import { z } from 'zod';
import type { ActivityType, Stage, Status } from '../api/types';
import { todayISO } from './format';
import { ACTIVITY_TYPES, STAGES, STATUSES } from './stages';

export const MESSAGES = {
  name: 'Enter a name',
  nameTooLong: 'Use 200 characters or fewer',
  textTooLong: 'Use 10,000 characters or fewer',
  organization: 'Choose an organization',
  value: 'Enter a value',
  valueFormat: 'Enter a whole number of dollars, from $0 to $1,000,000,000',
  probability: 'Enter a whole number from 0 to 100',
  email: 'Enter an email address like name@example.com',
  closeAfterToday: "A won or lost deal can't close after today",
  description: 'Enter a description',
  occurredAt: 'Enter a date and time',
  doneNeedsDate: 'Add a follow-up date before ticking Done',
} as const;

const NAME_MAX = 200;
const TEXT_MAX = 10_000;
const VALUE_MAX = 1_000_000_000;
// The same simple check as the backend's: something, an @, something, a dot, something.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const name = z.string().trim().min(1, MESSAGES.name).max(NAME_MAX, MESSAGES.nameTooLong);
const short = z
  .string()
  .trim()
  .max(NAME_MAX, MESSAGES.nameTooLong)
  .transform((v) => v || null);
const long = z
  .string()
  .trim()
  .max(TEXT_MAX, MESSAGES.textTooLong)
  .transform((v) => v || null);
const optionalDate = z
  .string()
  .trim()
  .transform((v) => v || null);

/** Whole dollars. Commas and a leading $ are allowed as you type: "$12,500". */
export function parseMoney(text: string): number | null {
  const cleaned = text.trim().replace(/^\$/, '').replace(/,/g, '');
  if (!/^\d+$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return n <= VALUE_MAX ? n : null;
}

export function parseWhole(text: string, max: number): number | null {
  const cleaned = text.trim().replace(/%$/, '');
  if (!/^\d+$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return n <= max ? n : null;
}

// ------------------------------------------------------------------ organizations

export const organizationSchema = z.object({
  name,
  website: short,
  industry: short,
  notes: long,
});
export type OrganizationFormValues = z.input<typeof organizationSchema>;

// ------------------------------------------------------------------ contacts

export const contactSchema = z.object({
  name,
  email: z
    .string()
    .trim()
    .max(NAME_MAX, MESSAGES.nameTooLong)
    .refine((v) => v === '' || EMAIL.test(v), MESSAGES.email)
    .transform((v) => v || null),
  phone: short,
  job_title: short,
  organization_id: z.number().int().nullable(),
  status: z.enum(STATUSES satisfies readonly Status[]),
});
export type ContactFormValues = z.input<typeof contactSchema>;

// ------------------------------------------------------------------ deals

/**
 * A new deal needs an organization. An existing deal that has lost its organization can be
 * saved without one (FM5), so the edit form passes `requireOrganization: false` for it.
 */
export function dealSchema({ requireOrganization = true } = {}) {
  return z
    .object({
      name,
      organization_id: z.number().int().nullable(),
      contact_id: z.number().int().nullable(),
      stage: z.enum(STAGES satisfies readonly Stage[]),
      value: z.string(),
      probability: z.string(),
      close_date: optionalDate,
    })
    .superRefine((deal, ctx) => {
      if (requireOrganization && deal.organization_id === null) {
        ctx.addIssue({ code: 'custom', path: ['organization_id'], message: MESSAGES.organization });
      }
      if (deal.value.trim() === '') {
        ctx.addIssue({ code: 'custom', path: ['value'], message: MESSAGES.value });
      } else if (parseMoney(deal.value) === null) {
        ctx.addIssue({ code: 'custom', path: ['value'], message: MESSAGES.valueFormat });
      }
      if (parseWhole(deal.probability, 100) === null) {
        ctx.addIssue({ code: 'custom', path: ['probability'], message: MESSAGES.probability });
      }
      if ((deal.stage === 'won' || deal.stage === 'lost') && deal.close_date && deal.close_date > todayISO()) {
        ctx.addIssue({ code: 'custom', path: ['close_date'], message: MESSAGES.closeAfterToday });
      }
    })
    .transform((deal) => ({
      ...deal,
      value: parseMoney(deal.value)!,
      probability: parseWhole(deal.probability, 100)!,
    }));
}
export type DealFormValues = z.input<ReturnType<typeof dealSchema>>;
export type DealFormOutput = z.output<ReturnType<typeof dealSchema>>;

// ------------------------------------------------------------------ activities

export const activitySchema = z
  .object({
    type: z.enum(ACTIVITY_TYPES satisfies readonly ActivityType[]),
    description: z.string().trim().min(1, MESSAGES.description).max(TEXT_MAX, MESSAGES.textTooLong),
    occurred_at: z.string().trim().min(1, MESSAGES.occurredAt),
    follow_up_date: optionalDate,
    done: z.boolean(),
  })
  .superRefine((activity, ctx) => {
    if (activity.done && !activity.follow_up_date) {
      ctx.addIssue({ code: 'custom', path: ['done'], message: MESSAGES.doneNeedsDate });
    }
  });
export type ActivityFormValues = z.input<typeof activitySchema>;
export type ActivityFormOutput = z.output<typeof activitySchema>;

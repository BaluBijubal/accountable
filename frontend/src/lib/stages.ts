/** Stages, probabilities, colors, tints and status colors (spec, Stage and status colors). */
import type { ActivityKind, ActivityType, Stage, Status } from '../api/types';

export const STAGES = [
  'new',
  'qualified',
  'proposal',
  'negotiation',
  'won',
  'lost',
] as const satisfies readonly Stage[];
export const OPEN_STAGES = ['new', 'qualified', 'proposal', 'negotiation'] as const satisfies readonly Stage[];
export const FUNNEL_STAGES = ['new', 'qualified', 'proposal', 'negotiation', 'won'] as const satisfies readonly Stage[];

/** Every color is a token from tokens.css, so it follows the mode. */
type StageInfo = {
  name: string;
  /** Each stage's usual probability of close (ST1). */
  probability: number;
  /** The exact brand color: dots, bars and fills with no text on them. */
  color: string;
  /** A light tint: column headings and chips. */
  tint: string;
  /** The fill and ink for a funnel band that carries text (concern 3). */
  band: string;
  bandInk: string;
};

export const STAGE: Record<Stage, StageInfo> = {
  new: {
    name: 'New',
    probability: 10,
    color: 'var(--stage-new)',
    tint: 'var(--tint-new)',
    band: 'var(--stage-new)',
    bandInk: 'var(--on-bright)',
  },
  qualified: {
    name: 'Qualified',
    probability: 25,
    color: 'var(--stage-qualified)',
    tint: 'var(--tint-qualified)',
    band: 'var(--stage-qualified)',
    bandInk: 'var(--on-bright)',
  },
  proposal: {
    name: 'Proposal',
    probability: 50,
    color: 'var(--stage-proposal)',
    tint: 'var(--tint-proposal)',
    band: 'var(--stage-proposal)',
    bandInk: 'var(--on-bright)',
  },
  negotiation: {
    name: 'Negotiation',
    probability: 75,
    color: 'var(--stage-negotiation)',
    tint: 'var(--tint-negotiation)',
    band: 'var(--info-strong)',
    bandInk: 'var(--on-strong)',
  },
  won: {
    name: 'Won',
    probability: 100,
    color: 'var(--stage-won)',
    tint: 'var(--tint-won)',
    band: 'var(--stage-won)',
    bandInk: 'var(--on-inverse)',
  },
  lost: {
    name: 'Lost',
    probability: 0,
    color: 'var(--stage-lost)',
    tint: 'var(--tint-lost)',
    band: 'var(--stage-lost)',
    bandInk: 'var(--on-bright)',
  },
};

export const STATUSES = ['lead', 'qualified', 'customer'] as const satisfies readonly Status[];

/** Lead is Marigold, Qualified Cerulean and Customer Sea Green, with the stage tints of those colors. */
export const STATUS: Record<Status, { name: string; color: string; tint: string }> = {
  lead: { name: 'Lead', color: 'var(--secondary)', tint: 'var(--tint-qualified)' },
  qualified: { name: 'Qualified', color: 'var(--info)', tint: 'var(--tint-negotiation)' },
  customer: { name: 'Customer', color: 'var(--primary)', tint: 'var(--tint-new)' },
};

export const ACTIVITY_TYPES = ['note', 'call', 'email'] as const satisfies readonly ActivityType[];
export const ACTIVITY_TYPE_NAME: Record<ActivityType, string> = { note: 'Note', call: 'Call', email: 'Email' };

/** The look of a timeline entry: its type, or its kind for automatic entries (AC4). */
export function entryLook(type: ActivityType, kind: ActivityKind): 'note' | 'call' | 'email' | 'stage' | 'customer' {
  if (kind === 'stage_change') return 'stage';
  if (kind === 'became_customer') return 'customer';
  return type;
}

export function isOpen(stage: Stage): boolean {
  return stage !== 'won' && stage !== 'lost';
}

export function isClosed(stage: Stage): stage is 'won' | 'lost' {
  return stage === 'won' || stage === 'lost';
}

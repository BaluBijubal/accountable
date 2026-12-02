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
  new: { name: 'New', probability: 10, color: '#06D6A0', tint: '#D2F7ED', band: '#06D6A0', bandInk: '#073B4C' },
  qualified: {
    name: 'Qualified',
    probability: 25,
    color: '#FFC145',
    tint: '#FFF0D0',
    band: '#FFC145',
    bandInk: '#073B4C',
  },
  proposal: {
    name: 'Proposal',
    probability: 50,
    color: '#F78C6B',
    tint: '#FDE3DA',
    band: '#F78C6B',
    bandInk: '#073B4C',
  },
  negotiation: {
    name: 'Negotiation',
    probability: 75,
    color: '#118AB2',
    tint: '#D3E9F1',
    band: '#1080A6',
    bandInk: '#FFFFFF',
  },
  won: { name: 'Won', probability: 100, color: '#073B4C', tint: '#D0DCE0', band: '#073B4C', bandInk: '#FFFFFF' },
  lost: { name: 'Lost', probability: 0, color: '#7D939B', tint: '#E3E9EB', band: '#7D939B', bandInk: '#073B4C' },
};

export const STATUSES = ['lead', 'qualified', 'customer'] as const satisfies readonly Status[];

export const STATUS: Record<Status, { name: string; color: string; tint: string }> = {
  lead: { name: 'Lead', color: '#FFC145', tint: '#FFF0D0' },
  qualified: { name: 'Qualified', color: '#118AB2', tint: '#D3E9F1' },
  customer: { name: 'Customer', color: '#06D6A0', tint: '#D2F7ED' },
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

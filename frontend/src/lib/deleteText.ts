/** The delete dialog's wording (DE1). Counts of zero are left out. */
import type { ContactImpact, DealImpact, OrganizationImpact } from '../api/types';
import { plural } from './format';

const FINAL = "This can't be undone.";

export type DeleteText = { question: string; consequences: string[]; final: string; full: string };

function text(question: string, consequences: string[]): DeleteText {
  return { question, consequences, final: FINAL, full: [question, ...consequences, FINAL].join(' ') };
}

function joinAnd(parts: string[]): string {
  return parts.length === 2 ? `${parts[0]} and ${parts[1]}` : parts.join('');
}

export function organizationDeleteText(name: string, impact: OrganizationImpact): DeleteText {
  const parts = [
    impact.contacts ? plural(impact.contacts, 'contact', 'contacts') : '',
    impact.deals ? plural(impact.deals, 'deal', 'deals') : '',
  ].filter(Boolean);
  const consequences = parts.length ? [`Its ${joinAnd(parts)} will be kept, with no organization.`] : [];
  return text(`Delete ${name}?`, consequences);
}

export function contactDeleteText(name: string, impact: ContactImpact): DeleteText {
  const consequences: string[] = [];
  if (impact.deals) {
    consequences.push(
      `The ${plural(impact.deals, 'deal', 'deals')} with ${name} as main contact will be kept, with no main contact.`,
    );
  }
  if (impact.activities) {
    consequences.push(`The ${plural(impact.activities, 'activity', 'activities')} logged on ${name} will be deleted.`);
  }
  return text(`Delete ${name}?`, consequences);
}

export function dealDeleteText(name: string, impact: DealImpact): DeleteText {
  const consequences = impact.activities
    ? [`Its ${plural(impact.activities, 'activity', 'activities')} will be deleted.`]
    : [];
  return text(`Delete ${name}?`, consequences);
}

export function activityDeleteText(): DeleteText {
  return text('Delete this activity?', []);
}

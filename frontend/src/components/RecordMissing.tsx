import { ButtonLink } from './Button';
import { EmptyState } from './EmptyState';

const SECTION = {
  organization: ['/organizations', 'Organizations'],
  contact: ['/contacts', 'Contacts'],
  deal: ['/deals', 'Deals'],
} as const;

/** A record that no longer exists, with a link back to its section (SH4). */
export function RecordMissing({ kind }: { kind: keyof typeof SECTION }) {
  const [to, name] = SECTION[kind];
  return (
    <EmptyState title={`This ${kind} no longer exists`} body="It may have been deleted.">
      <ButtonLink to={to} variant="primary">
        Go to {name}
      </ButtonLink>
    </EmptyState>
  );
}

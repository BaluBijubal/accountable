import { longDate, personName } from '../lib/format';
import { Dot } from './Dot';

type Stamped = { added_by: string | null; changed_by: string | null; created_at: string; updated_at: string };

/**
 * The last two rows of a record's details: who added it and who last changed it, each with the
 * date, such as "Robin Voss · Dec 1, 2026" (RP5, PE3). They go inside the details' <dl>.
 */
export function AddedAndChanged({ record }: { record: Stamped }) {
  return (
    <>
      <dt>Added</dt>
      <dd>
        {personName(record.added_by)} <Dot /> {longDate(record.created_at)}
      </dd>
      <dt>Last changed</dt>
      <dd>
        {personName(record.changed_by)} <Dot /> {longDate(record.updated_at)}
      </dd>
    </>
  );
}

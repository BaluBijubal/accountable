import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AddedAndChanged } from './AddedAndChanged';

const row = (label: string) => screen.getByText(label).nextSibling;

describe('Added and Last changed (RP5)', () => {
  it('gives each a name and a date', () => {
    render(
      <dl>
        <AddedAndChanged
          record={{
            added_by: 'Robin Voss',
            changed_by: 'sam@example.com',
            created_at: '2026-11-01T10:00:00',
            updated_at: '2026-12-01T15:20:00',
          }}
        />
      </dl>,
    );
    expect(row('Added')).toHaveTextContent('Robin Voss · Nov 1, 2026');
    expect(row('Last changed')).toHaveTextContent('sam@example.com · Dec 1, 2026');
  });

  it('says "Sample data" where no one added or changed it (SD8)', () => {
    render(
      <dl>
        <AddedAndChanged
          record={{
            added_by: null,
            changed_by: null,
            created_at: '2026-11-01T10:00:00',
            updated_at: '2026-11-01T10:00:00',
          }}
        />
      </dl>,
    );
    expect(row('Added')).toHaveTextContent('Sample data · Nov 1, 2026');
    expect(row('Last changed')).toHaveTextContent('Sample data · Nov 1, 2026');
  });
});

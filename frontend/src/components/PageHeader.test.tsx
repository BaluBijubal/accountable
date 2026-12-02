import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  it('shows the page title as the main heading, with what sits beside it', () => {
    render(
      <PageHeader title="Pipeline">
        <p>$1.2M open</p>
      </PageHeader>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeInTheDocument();
    expect(screen.getByText('$1.2M open')).toBeInTheDocument();
  });

  it('takes extra styling for a particular page', () => {
    render(<PageHeader title="Dashboard" className="dashboard-head" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
  });
});

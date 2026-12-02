import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('shows the title, the explanation and the action that fixes it', () => {
    render(
      <EmptyState title="No deals yet" body="Add one to start the pipeline.">
        <button type="button">Add deal</button>
      </EmptyState>,
    );
    expect(screen.getByRole('heading', { name: 'No deals yet' })).toBeInTheDocument();
    expect(screen.getByText('Add one to start the pipeline.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add deal' })).toBeInTheDocument();
  });

  it('can be just a title, in a smaller space', () => {
    render(<EmptyState compact title="No activity yet" />);
    expect(screen.getByRole('heading', { name: 'No activity yet' })).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

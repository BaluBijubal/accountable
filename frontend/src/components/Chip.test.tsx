import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Chip, LateChip, StageChip, StatusChip } from './Chip';

describe('Chips', () => {
  it('names the stage', () => {
    render(<StageChip stage="negotiation" />);
    expect(screen.getByText('Negotiation')).toBeInTheDocument();
  });

  it('names the status', () => {
    render(<StatusChip status="customer" />);
    expect(screen.getByText('Customer')).toBeInTheDocument();
  });

  it('says Late for a late deal (TB7)', () => {
    render(<LateChip />);
    expect(screen.getByText('Late')).toBeInTheDocument();
  });

  it('shows a count, plain or as an alert', () => {
    render(
      <>
        <Chip>12</Chip>
        <Chip tone="alert">3</Chip>
      </>,
    );
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });
});

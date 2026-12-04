import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { FunnelStage } from '../../api/types';
import { renderWithApp } from '../../test/render';
import { Funnel } from './Funnel';
import { FUNNEL, giveChartsRoom } from '../../test/dashboard';

giveChartsRoom();

const funnel = () => screen.getByRole('img', { name: /^Sales funnel/ });

/** The funnel's rows, top to bottom: each stage's name and deal count on the left, its share on the right. */
function rows() {
  const [names, shares] = within(funnel()).getAllByRole('list', { hidden: true });
  return within(names)
    .getAllByRole('listitem', { hidden: true })
    .map((row, i) => [row.textContent, within(shares).getAllByRole('listitem', { hidden: true })[i].textContent]);
}

/** The band Recharts draws for a stage, which it names after the stage. */
const band = (name: string) => funnel().querySelector(`[name="${name}"]`)!;

describe('the sales funnel (DB4)', () => {
  it('writes the value reached inside each band, New to Won', () => {
    renderWithApp(<Funnel stages={FUNNEL} />);
    const values = ['$520,000', '$457,600', '$301,000', '$210,700', '$121,450'];
    for (const value of values) expect(within(funnel()).getByText(value)).toBeInTheDocument();
  });

  it('names each stage with its deal count, and the share of the stage before, like 88% of New', () => {
    renderWithApp(<Funnel stages={FUNNEL} />);
    expect(rows()).toEqual([
      ['New40 deals', ''],
      ['Qualified34 deals', '88%of New'],
      ['Proposal22 deals', '66%of Qualified'],
      ['Negotiation15 deals', '70%of Proposal'],
      ['Won9 deals', '58%of Negotiation'],
    ]);
  });

  it("tells screen readers each stage's value and deal count", () => {
    renderWithApp(<Funnel stages={FUNNEL} />);
    const description = funnel().getAttribute('aria-label');
    expect(description).toMatch(
      /^Sales funnel: value of deals created in the last 12 months that reached each stage\./,
    );
    expect(description).toContain('New: $520,000 in 40 deals.');
    expect(description).toContain('Qualified: $457,600 in 34 deals, 88% of New.');
    expect(description).toContain('Proposal: $301,000 in 22 deals, 66% of Qualified.');
    expect(description).toContain('Negotiation: $210,700 in 15 deals, 70% of Proposal.');
    expect(description).toContain('Won: $121,450 in 9 deals');
  });

  it('shows the exact figures of a band on hover', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithApp(<Funnel stages={FUNNEL} />);
    await user.hover(band('Proposal'));
    expect(await within(funnel()).findByText('$301,000 in 22 deals reached this stage')).toBeInTheDocument();
  });

  it('shows $0 for a stage no deal reached, and one deal in the singular', () => {
    const stages: FunnelStage[] = [
      ...FUNNEL.slice(0, 3),
      { stage: 'negotiation', count: 1, value: 210_700, share: 70 },
      { stage: 'won', count: 0, value: 0, share: 0 },
    ];
    renderWithApp(<Funnel stages={stages} />);
    expect(within(funnel()).getByText('$0')).toBeInTheDocument();
    expect(rows()[3]).toEqual(['Negotiation1 deal', '70%of Proposal']);
    expect(rows()[4]).toEqual(['Won0 deals', '0%of Negotiation']);
  });

  it('says so instead of drawing bands when no deals were created in the last 12 months', () => {
    renderWithApp(<Funnel stages={FUNNEL.map(({ stage }) => ({ stage, count: 0, value: 0, share: null }))} />);
    expect(within(funnel()).getByText('No deals created in the last 12 months')).toBeInTheDocument();
    expect(within(funnel()).queryByText('$0')).not.toBeInTheDocument();
    expect(rows().map(([name]) => name)).toEqual([
      'New0 deals',
      'Qualified0 deals',
      'Proposal0 deals',
      'Negotiation0 deals',
      'Won0 deals',
    ]);
  });
});

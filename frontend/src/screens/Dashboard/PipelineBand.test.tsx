import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderWithApp } from '../../test/render';
import { PipelineBand } from './PipelineBand';
import { dashboardReply, emptyDashboardReply } from '../../test/dashboard';

const band = () => screen.getByRole('group', { name: 'The open pipeline by stage' });
const legend = () =>
  within(screen.getByRole('list'))
    .getAllByRole('listitem')
    .map((item) => item.textContent);

describe('the open pipeline band (DB1)', () => {
  it('splits the pipeline across the open stages that have deals, naming each part', () => {
    renderWithApp(<PipelineBand open={dashboardReply().open} />);
    const parts = within(band()).getAllByRole('img');
    expect(parts.map((part) => part.getAttribute('aria-label'))).toEqual([
      'New: $120,000 in 4 deals',
      'Qualified: $96,200 in 1 deal',
      'Negotiation: $270,000 in 7 deals',
    ]);
  });

  it('names every open stage in the legend, with its value', () => {
    renderWithApp(<PipelineBand open={dashboardReply().open} />);
    expect(legend()).toEqual(['New$120,000', 'Qualified$96,200', 'Proposal$0', 'Negotiation$270,000']);
  });

  it('shows the exact figures of a part on hover', async () => {
    const user = userEvent.setup();
    renderWithApp(<PipelineBand open={dashboardReply().open} />);
    await user.hover(within(band()).getByRole('img', { name: 'Negotiation: $270,000 in 7 deals' }));
    const tooltip = await screen.findByRole('tooltip', {}, { timeout: 2000 });
    expect(tooltip).toHaveTextContent('Negotiation: $270,000 in 7 deals');
  });

  it('draws no parts when nothing is open, and the legend shows each stage at $0', () => {
    renderWithApp(<PipelineBand open={emptyDashboardReply().open} />);
    expect(within(band()).queryAllByRole('img')).toHaveLength(0);
    expect(legend()).toEqual(['New$0', 'Qualified$0', 'Proposal$0', 'Negotiation$0']);
  });
});

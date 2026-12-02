import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithApp } from '../../test/render';
import { HeadlinePanels } from './HeadlinePanels';
import { dashboardReply, emptyDashboardReply } from '../../test/dashboard';

/** The headline panel with this heading. */
const panel = (heading: string) => screen.getByRole('heading', { name: heading }).parentElement!;

describe('the headline figures (DB1)', () => {
  it('shows the open pipeline with its number of open deals and how it splits by stage', () => {
    renderWithApp(<HeadlinePanels data={dashboardReply()} />);
    expect(screen.getByRole('region', { name: 'Headline figures' })).toBeInTheDocument();
    expect(panel('Open pipeline')).toHaveTextContent('$486,200');
    expect(panel('Open pipeline')).toHaveTextContent('12 open deals');
    expect(screen.getByRole('group', { name: 'The open pipeline by stage' })).toBeInTheDocument();
  });

  it('shows the expected revenue of the open deals', () => {
    renderWithApp(<HeadlinePanels data={dashboardReply()} />);
    expect(panel('Expected revenue')).toHaveTextContent('$201,350');
    expect(panel('Expected revenue')).toHaveTextContent('Open deals, value times probability');
  });

  it("shows what was won this month, with last month's beside it", () => {
    renderWithApp(<HeadlinePanels data={dashboardReply()} />);
    expect(panel('Won this month')).toHaveTextContent('$15,000');
    expect(panel('Won this month')).toHaveTextContent('1 deal. Last month $70,000 from 5 deals');
  });

  it('shows what was won in the last 12 months', () => {
    renderWithApp(<HeadlinePanels data={dashboardReply()} />);
    expect(panel('Won in the last 12 months')).toHaveTextContent('$557,650');
    expect(panel('Won in the last 12 months')).toHaveTextContent('38 deals');
  });

  it('counts one open deal in the singular, and shows zeros when nothing is open or won', () => {
    const data = emptyDashboardReply();
    renderWithApp(<HeadlinePanels data={{ ...data, open: { ...data.open, count: 1 } }} />);
    expect(panel('Open pipeline')).toHaveTextContent(/1 open deal(?!s)/);
    expect(panel('Expected revenue')).toHaveTextContent('$0');
    expect(panel('Won this month')).toHaveTextContent('0 deals. Last month $0 from 0 deals');
    expect(panel('Won in the last 12 months')).toHaveTextContent('0 deals');
  });
});

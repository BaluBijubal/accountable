import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithApp } from '../../test/render';
import { RecentActivity } from './RecentActivity';
import { RECENT } from '../../test/dashboard';

const recent = () => screen.getByRole('region', { name: 'Recent activity' });

describe('the recent activity (DB6)', () => {
  it('lists the entries newest first, each with what it was, when it happened and who added it (PE3)', () => {
    renderWithApp(<RecentActivity entries={RECENT} />);
    expect(within(recent()).getByText('Newest first')).toBeInTheDocument();
    const entries = within(recent()).getAllByRole('listitem');
    expect(entries.map((entry) => entry.textContent)).toEqual([
      'CallTalked through pricingwith Maya ChenDec 1, 2026 at 3:20 PM · Robin Voss',
      'Stage changeMoved from Proposal to Negotiationon Brightwater annual subscriptionNov 30, 2026 at 9:05 AM · Tess Marsh',
      'Became a customerMaya Chen is now a customerwith Maya ChenNov 28, 2026 at 11:45 AM · Sample data',
    ]);
  });

  it('links each entry to its contact or deal', () => {
    renderWithApp(<RecentActivity entries={RECENT} />);
    const links = within(recent()).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['with Maya Chen', '/contacts/3'],
      ['on Brightwater annual subscription', '/deals/7'],
      ['with Maya Chen', '/contacts/3'],
    ]);
  });

  it('says No activity yet when there is none', () => {
    renderWithApp(<RecentActivity entries={[]} />);
    expect(within(recent()).getByRole('heading', { name: 'No activity yet' })).toBeInTheDocument();
    expect(within(recent()).queryByRole('listitem')).not.toBeInTheDocument();
  });
});

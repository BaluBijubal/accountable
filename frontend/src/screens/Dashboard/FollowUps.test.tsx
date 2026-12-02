import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { FollowUp } from '../../api/types';
import type { FakeRequest } from '../../test/fakeApi';
import { OVERDUE, dashboardReply, fixTheClock, giveChartsRoom, showDashboard } from '../../test/dashboard';

fixTheClock();
giveChartsRoom();

const followUps = () => screen.getByRole('region', { name: 'Follow-ups' });

/** The follow-ups listed under a group's heading, each as its text: description, record and due date. */
function listed(group: 'Overdue' | 'Next 7 days') {
  const list = within(followUps()).getByRole('heading', { name: group }).nextElementSibling as HTMLElement;
  return within(list)
    .getAllByRole('listitem')
    .map((item) => item.textContent);
}

/** A backend whose follow-ups leave the dashboard when ticked done, and come back when reopened. */
function backend() {
  const done = new Set<number>();
  const stillDue = (item: FollowUp) => !done.has(item.id);
  return {
    'GET /api/dashboard': () => {
      const { overdue, upcoming } = dashboardReply().follow_ups;
      return {
        ...dashboardReply(),
        follow_ups: { overdue: overdue.filter(stillDue), upcoming: upcoming.filter(stillDue) },
      };
    },
    'PATCH /api/activities/21': ({ body }: FakeRequest) => {
      const tick = body as { done: boolean };
      if (tick.done) done.add(21);
      else done.delete(21);
      return { ...OVERDUE[0], done: tick.done };
    },
  };
}

describe('the follow-ups (DB5)', () => {
  it('counts the overdue ones and those due in the next 7 days', async () => {
    await showDashboard();
    expect(within(followUps()).getByText('2 overdue')).toBeInTheDocument();
    expect(within(followUps()).getByText('2 in the next 7 days')).toBeInTheDocument();
  });

  it('lists the overdue ones first, oldest first, then the next 7 days, soonest first', async () => {
    await showDashboard();
    const headings = within(followUps()).getAllByRole('heading', { level: 3 });
    expect(headings.map((heading) => heading.textContent)).toEqual(['Overdue', 'Next 7 days']);
    expect(listed('Overdue')).toEqual([
      'Send the revised quoteon Brightwater annual subscription7 days overdue',
      'Call about the renewalwith Maya Chen1 day overdue',
    ]);
    expect(listed('Next 7 days')).toEqual([
      'Check in after the demowith Maya ChenDue today',
      'Book the kickoff callon Brightwater annual subscriptionDue in 3 days',
    ]);
  });

  it('links each one to its contact or deal', async () => {
    await showDashboard();
    const links = within(followUps()).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['on Brightwater annual subscription', '/deals/7'],
      ['with Maya Chen', '/contacts/3'],
      ['with Maya Chen', '/contacts/3'],
      ['on Brightwater annual subscription', '/deals/7'],
    ]);
  });

  it('ticks one done at once, saves it and offers Undo, which brings it back (AC5)', async () => {
    const { requests, user } = await showDashboard(dashboardReply(), backend());
    await user.click(within(followUps()).getByRole('checkbox', { name: 'Mark done: Send the revised quote' }));

    expect(within(followUps()).queryByText('Send the revised quote')).not.toBeInTheDocument();
    expect(within(followUps()).getByText('1 overdue')).toBeInTheDocument();
    expect(requests).toContainEqual({ method: 'PATCH', path: '/api/activities/21', body: { done: true } });
    const message = (await screen.findByText('Follow-up done.')).parentElement!;
    expect(message).toHaveTextContent('Follow-up done. Send the revised quote');

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() =>
      expect(requests).toContainEqual({ method: 'PATCH', path: '/api/activities/21', body: { done: false } }),
    );
    expect(await within(followUps()).findByText('Send the revised quote')).toBeInTheDocument();
    expect(within(followUps()).getByText('2 overdue')).toBeInTheDocument();
  });

  it('says when nothing is due in the next 7 days', async () => {
    await showDashboard({ ...dashboardReply(), follow_ups: { overdue: OVERDUE, upcoming: [] } });
    expect(within(followUps()).getByText('Nothing due in the next 7 days.')).toBeInTheDocument();
    expect(within(followUps()).getByText('0 in the next 7 days')).toBeInTheDocument();
    expect(listed('Overdue')).toHaveLength(2);
  });

  it('leaves out the Overdue group and its count when nothing is overdue', async () => {
    await showDashboard({
      ...dashboardReply(),
      follow_ups: { overdue: [], upcoming: dashboardReply().follow_ups.upcoming },
    });
    expect(within(followUps()).queryByRole('heading', { name: 'Overdue' })).not.toBeInTheDocument();
    expect(within(followUps()).queryByText(/overdue/)).not.toBeInTheDocument();
    expect(listed('Next 7 days')).toHaveLength(2);
  });

  it('says No follow-ups due when there are none', async () => {
    await showDashboard({ ...dashboardReply(), follow_ups: { overdue: [], upcoming: [] } });
    expect(within(followUps()).getByRole('heading', { name: 'No follow-ups due' })).toBeInTheDocument();
    expect(within(followUps()).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(followUps()).getByText('0 in the next 7 days')).toBeInTheDocument();
  });
});

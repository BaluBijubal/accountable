import { useState } from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Activity, RecordRef } from '../api/types';
import { nowInput } from '../lib/format';
import { fakeApi, type FakeRequest } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { ActivityForm } from './ActivityForm';

const maya: RecordRef = { kind: 'contact', id: 5, name: 'Maya Chen' };
const renewal: RecordRef = { kind: 'deal', id: 3, name: 'Brightwater renewal' };

const call: Activity = {
  id: 7,
  type: 'call',
  kind: 'logged',
  description: 'Talked through the renewal',
  occurred_at: '2026-11-20T09:30:00',
  follow_up_date: '2026-11-27',
  done: true,
  contact_id: 5,
  deal_id: null,
  record: maya,
  added_by: 'Robin Voss',
  created_at: '2026-11-20T09:30:00',
  updated_at: '2026-11-20T09:30:00',
};

const saved = (requests: FakeRequest[], method: string) =>
  waitFor(() => {
    const request = requests.find((r) => r.method === method);
    expect(request).toBeDefined();
    return request!;
  });

const done = () => screen.queryByRole('checkbox', { name: 'Done' });

describe('the activity form (AC1)', () => {
  it('logs a note on a contact, now', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'POST /api/activities': { ...call, id: 8 } });
    const onOpenChange = vi.fn();
    const before = nowInput();
    renderWithApp(<ActivityForm open onOpenChange={onOpenChange} record={maya} />);
    const after = nowInput();
    expect(screen.getByRole('dialog', { name: 'Log activity' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Note' })).toBeChecked();
    const when = (screen.getByLabelText(/^When/) as HTMLInputElement).value;
    expect([before, after]).toContain(when);
    expect(done()).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Description/), 'Sent the price list');
    await user.click(screen.getByRole('button', { name: 'Log activity' }));

    const post = await saved(requests, 'POST');
    expect(post.path).toBe('/api/activities');
    expect(post.body).toEqual({
      type: 'note',
      description: 'Sent the price list',
      occurred_at: `${when}:00`,
      follow_up_date: null,
      done: false,
      contact_id: 5,
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('logs a call on a deal, with a follow-up date', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'POST /api/activities': { ...call, id: 8 } });
    renderWithApp(<ActivityForm open onOpenChange={vi.fn()} record={renewal} />);
    await user.click(screen.getByRole('radio', { name: 'Call' }));
    await user.type(screen.getByLabelText(/^Description/), 'Called about the renewal');
    await user.type(screen.getByLabelText('Follow-up date'), '2026-12-04');
    await user.click(screen.getByRole('button', { name: 'Log activity' }));

    const post = await saved(requests, 'POST');
    expect(post.body).toMatchObject({
      type: 'call',
      description: 'Called about the renewal',
      follow_up_date: '2026-12-04',
      done: false,
      deal_id: 3,
    });
    expect(post.body).not.toHaveProperty('contact_id');
  });

  it('needs a description', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({});
    const onOpenChange = vi.fn();
    renderWithApp(<ActivityForm open onOpenChange={onOpenChange} record={maya} />);
    await user.click(screen.getByRole('button', { name: 'Log activity' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a description');
    expect(screen.getByLabelText(/^Description/)).toHaveAttribute('aria-invalid', 'true');
    expect(requests.filter((r) => r.method !== 'GET')).toEqual([]);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("starts at the team's now, wherever this browser is (concern 23)", async () => {
    // The tests' browser is in Los Angeles, 8 hours behind the team in London.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T10:20:00Z'));
    const user = userEvent.setup({ delay: null });
    fakeApi({ 'GET /api/config': { supabase_url: null, supabase_publishable_key: null, utc_offset: 0 } });
    function LogActivity() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Log</button>
          <ActivityForm open={open} onOpenChange={setOpen} record={maya} />
        </>
      );
    }
    const { client } = renderWithApp(<LogActivity />);
    await waitFor(() => expect(client.getQueryData(['config'])).toBeDefined());
    await user.click(screen.getByRole('button', { name: 'Log' }));
    expect(screen.getByLabelText(/^When/)).toHaveValue('2026-12-01T10:20');
    vi.useRealTimers();
  });

  it('offers Done once there is a follow-up date, and clearing the date clears Done', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithApp(<ActivityForm open onOpenChange={vi.fn()} record={maya} />);
    const followUp = screen.getByLabelText('Follow-up date');

    await user.type(followUp, '2026-12-04');
    await user.click(done()!);
    expect(done()).toBeChecked();

    await user.clear(followUp);
    expect(done()).not.toBeInTheDocument();
    await user.type(followUp, '2026-12-05');
    expect(done()).not.toBeChecked();
  });

  it('edits an entry, starting with what it has (AC4)', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'PATCH /api/activities/7': call });
    renderWithApp(<ActivityForm open onOpenChange={vi.fn()} record={maya} activity={{ ...call, done: false }} />);
    expect(screen.getByRole('dialog', { name: 'Edit activity' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Call' })).toBeChecked();
    expect(screen.getByLabelText(/^Description/)).toHaveValue('Talked through the renewal');
    expect(screen.getByLabelText(/^When/)).toHaveValue('2026-11-20T09:30');
    expect(screen.getByLabelText('Follow-up date')).toHaveValue('2026-11-27');
    expect(done()).not.toBeChecked();

    await user.click(done()!);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const patch = await saved(requests, 'PATCH');
    expect(patch.path).toBe('/api/activities/7');
    expect(patch.body).toEqual({
      type: 'call',
      description: 'Talked through the renewal',
      occurred_at: '2026-11-20T09:30:00',
      follow_up_date: '2026-11-27',
      done: true,
    });
  });

  it('keeps Done ticked when editing a follow-up that is done (AC4)', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'PATCH /api/activities/7': call });
    renderWithApp(<ActivityForm open onOpenChange={vi.fn()} record={maya} activity={call} />);
    expect(done()).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Save' }));

    const patch = await saved(requests, 'PATCH');
    expect(patch.body).toMatchObject({ follow_up_date: '2026-11-27', done: true });
  });

  it('edits an entry with no follow-up, without a Done', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'PATCH /api/activities/7': call });
    const note: Activity = { ...call, type: 'note', follow_up_date: null, done: false };
    renderWithApp(<ActivityForm open onOpenChange={vi.fn()} record={maya} activity={note} />);
    expect(screen.getByRole('radio', { name: 'Note' })).toBeChecked();
    expect(screen.getByLabelText('Follow-up date')).toHaveValue('');
    expect(done()).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save' }));

    const patch = await saved(requests, 'PATCH');
    expect(patch.body).toMatchObject({ type: 'note', follow_up_date: null, done: false });
  });
});

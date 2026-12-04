import { say } from '../components/Messages';
import { api } from './client';
import { keys } from './keys';
import { temporaryId, useInstantMutation } from './mutations';
import { prependToTimeline, updateTimelines } from './timeline';
import type { Activity, ActivityCreate, ActivityUpdate, Dashboard, Me, RecordRef } from './types';

export function useLogActivity() {
  return useInstantMutation<{ body: ActivityCreate; record: RecordRef }, Activity>({
    mutationFn: ({ body }) => api.post<Activity>('/activities', body),
    touches: [keys.timelines, keys.dashboard],
    what: 'log the activity',
    apply: (qc, { body, record }) => {
      const now = new Date().toISOString();
      const entry: Activity = {
        id: temporaryId(),
        type: body.type ?? 'note',
        kind: 'logged',
        description: body.description,
        occurred_at: body.occurred_at ?? now,
        follow_up_date: body.follow_up_date ?? null,
        done: body.done ?? false,
        contact_id: body.contact_id ?? null,
        deal_id: body.deal_id ?? null,
        record,
        // The signed-in person adds it, so their name shows at once.
        added_by: qc.getQueryData<Me>(keys.me)?.name ?? null,
        created_at: now,
        updated_at: now,
      };
      prependToTimeline(qc, record.kind === 'deal' ? 'deals' : 'contacts', record.id, entry);
    },
    onSuccess: () => say({ title: 'Activity logged.' }),
  });
}

export function useEditActivity() {
  return useInstantMutation<{ id: number; body: ActivityUpdate }, Activity>({
    mutationFn: ({ id, body }) => api.patch<Activity>(`/activities/${id}`, body),
    touches: [keys.timelines, keys.dashboard],
    what: 'save the activity',
    apply: (qc, { id, body }) => {
      const patch = { ...(body as Partial<Activity>) };
      if (patch.follow_up_date === null) patch.done = false;
      updateTimelines(qc, (items) => items.map((a) => (a.id === id ? { ...a, ...patch } : a)));
    },
    onSuccess: () => say({ title: 'Activity saved.' }),
  });
}

export function useDeleteActivity() {
  return useInstantMutation<{ id: number }, void>({
    mutationFn: ({ id }) => api.delete(`/activities/${id}`),
    touches: [keys.timelines, keys.dashboard],
    what: 'delete the activity',
    apply: (qc, { id }) => {
      updateTimelines(qc, (items) => items.filter((a) => a.id !== id));
      qc.setQueryData<Dashboard>(keys.dashboard, (d) =>
        d
          ? {
              ...d,
              recent: d.recent.filter((r) => r.id !== id),
              follow_ups: {
                overdue: d.follow_ups.overdue.filter((f) => f.id !== id),
                upcoming: d.follow_ups.upcoming.filter((f) => f.id !== id),
              },
            }
          : d,
      );
    },
    onSuccess: () => say({ title: 'Activity deleted.' }),
  });
}

/**
 * Ticking a follow-up as done, from a timeline or the dashboard (AC5). A tick box is easy to hit
 * by mistake, so the message offers Undo.
 */
export function useTickFollowUp() {
  const mutation = useInstantMutation<{ id: number; done: boolean; description: string; quiet?: boolean }, Activity>({
    mutationFn: ({ id, done }) => api.patch<Activity>(`/activities/${id}`, { done }),
    touches: [keys.timelines, keys.dashboard],
    what: (v) => (v.done ? 'mark the follow-up as done' : 'reopen the follow-up'),
    apply: (qc, { id, done }) => {
      updateTimelines(qc, (items) => items.map((a) => (a.id === id ? { ...a, done } : a)));
      if (done) {
        qc.setQueryData<Dashboard>(keys.dashboard, (d) =>
          d
            ? {
                ...d,
                follow_ups: {
                  overdue: d.follow_ups.overdue.filter((f) => f.id !== id),
                  upcoming: d.follow_ups.upcoming.filter((f) => f.id !== id),
                },
              }
            : d,
        );
      }
    },
    onSuccess: (_, vars) => {
      if (vars.quiet) return;
      if (vars.done) {
        say(
          { title: 'Follow-up done.', detail: vars.description },
          { undo: () => mutation.mutate({ id: vars.id, done: false, description: vars.description, quiet: true }) },
        );
      }
    },
  });
  return mutation;
}

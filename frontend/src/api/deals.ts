import { keepPreviousData, useQuery, type QueryClient } from '@tanstack/react-query';
import { say } from '../components/Messages';
import { applyMove, addCard, expectedRevenue, isLate, replaceCard } from '../lib/deals';
import { longDate, percent, todayISO } from '../lib/format';
import { STAGE, isClosed } from '../lib/stages';
import { api, query } from './client';
import { keys, type TableParams } from './keys';
import { patchInPages, prependToPages, removeFromPages, temporaryId, useInstantMutation } from './mutations';
import type {
  Deal,
  DealDetail,
  DealCreate,
  DealImpact,
  DealPage,
  DealUpdate,
  MoveResult,
  Pipeline,
  PipelineCard,
  Ref,
  Stage,
  StageChanges,
} from './types';

export function useDealList(params: TableParams) {
  return useQuery({
    queryKey: keys.dealList(params),
    queryFn: () => api.get<DealPage>(`/deals${query(params)}`),
    placeholderData: keepPreviousData,
  });
}

export function useDeal(id: number, enabled = true) {
  return useQuery({ queryKey: keys.deal(id), queryFn: () => api.get<DealDetail>(`/deals/${id}`), enabled });
}

export const dealImpact = (id: number) => api.get<DealImpact>(`/deals/${id}/delete-impact`);

/** What a drop changed, in words (PL4): "Moved to Won. Close date set to Dec 1, 2026. Maya Chen is now a customer." */
export function moveMessage(changes: StageChanges): { title: string; detail?: string } {
  const to = changes.to_stage!;
  const parts: string[] = [];
  if (!isClosed(to) && changes.probability !== null) parts.push(`Probability set to ${percent(changes.probability)}.`);
  if (changes.close_date_set) parts.push(`Close date set to ${longDate(changes.close_date_set)}.`);
  if (changes.became_customer) parts.push(`${changes.became_customer.name} is now a customer.`);
  return { title: `Moved to ${STAGE[to].name}.`, detail: parts.join(' ') || undefined };
}

function toCard(
  deal: Pick<Deal, 'id' | 'name' | 'organization' | 'value' | 'probability' | 'close_date' | 'stage'>,
): PipelineCard {
  return {
    id: deal.id,
    name: deal.name,
    organization: deal.organization,
    value: deal.value,
    probability: deal.probability,
    close_date: deal.close_date,
    is_late: isLate(deal.stage, deal.close_date, todayISO()),
  };
}

/** Is a deal on the board? Every open deal is; Won and Lost only for the last 30 days. */
function onBoard(stage: Stage, closeDate: string | null): boolean {
  if (!isClosed(stage)) return true;
  if (!closeDate) return false;
  const today = new Date(`${todayISO()}T00:00:00`);
  const since = new Date(today);
  since.setDate(since.getDate() - 29);
  const closed = new Date(`${closeDate}T00:00:00`);
  return closed >= since && closed <= today;
}

function patchDealEverywhere(qc: QueryClient, id: number, patch: Partial<Deal>) {
  patchInPages<Deal>(qc, ['deals', 'list'], id, patch);
  qc.setQueryData<DealDetail>(keys.deal(id), (d) => (d ? { ...d, ...patch } : d));
}

type DealVars = { body: DealCreate; organization: Ref | null; contact: Ref | null };

export function useAddDeal() {
  return useInstantMutation<DealVars, Deal>({
    mutationFn: ({ body }) => api.post<Deal>('/deals', body),
    touches: [keys.deals, keys.pipeline],
    what: 'add the deal',
    apply: (qc, { body, organization, contact }) => {
      const stage = body.stage ?? 'new';
      const probability = body.probability ?? STAGE[stage].probability;
      const close = body.close_date ?? (isClosed(stage) ? todayISO() : null);
      const now = new Date().toISOString();
      const deal: Deal = {
        id: temporaryId(),
        name: body.name,
        organization_id: body.organization_id,
        organization,
        contact_id: body.contact_id ?? null,
        contact,
        stage,
        value: body.value,
        probability,
        close_date: close,
        position: 0,
        expected: expectedRevenue(body.value, probability),
        is_late: isLate(stage, close, todayISO()),
        created_at: now,
        updated_at: now,
      };
      prependToPages(qc, ['deals', 'list'], deal);
      if (onBoard(stage, close))
        qc.setQueryData<Pipeline>(keys.pipeline, (p) => (p ? addCard(p, toCard(deal), stage) : p));
    },
    onSuccess: (deal) =>
      say({ title: 'Deal added.', detail: deal.name }, { link: { to: `/deals/${deal.id}`, label: 'Open' } }),
  });
}

type EditVars = { id: number; body: DealUpdate; organization?: Ref | null; contact?: Ref | null; before: Deal };

export function useEditDeal() {
  return useInstantMutation<EditVars, Deal>({
    mutationFn: ({ id, body }) => api.patch<Deal>(`/deals/${id}`, body),
    touches: [keys.deals, keys.pipeline],
    what: 'save the deal',
    apply: (qc, { id, body, organization, contact, before }) => {
      const next: Deal = { ...before, ...(body as Partial<Deal>) };
      if (organization !== undefined) next.organization = organization;
      if (contact !== undefined) next.contact = contact;
      next.expected = expectedRevenue(next.value, next.probability);
      next.is_late = isLate(next.stage, next.close_date, todayISO());
      patchDealEverywhere(qc, id, next);
      qc.setQueryData<Pipeline>(keys.pipeline, (p) => {
        if (!p) return p;
        if (!onBoard(next.stage, next.close_date)) return replaceCard(p, id, null);
        if (next.stage !== before.stage) {
          // A stage change from the form puts the deal at the top of its new column.
          return addCard(replaceCard(p, id, null), toCard(next), next.stage);
        }
        return replaceCard(p, id, toCard(next), next.stage);
      });
    },
    onSuccess: () => say({ title: 'Deal saved.' }),
  });
}

type MoveVars = { id: number; stage: Stage; afterId: number | null; from: Stage };

export function useMoveDeal() {
  return useInstantMutation<MoveVars, MoveResult>({
    mutationFn: ({ id, stage, afterId }) => api.post<MoveResult>(`/deals/${id}/move`, { stage, after_id: afterId }),
    touches: (vars) => [keys.pipeline, keys.deal(vars.id), ['deals', 'list']],
    what: 'move the deal',
    apply: (qc, { id, stage, afterId, from }) => {
      const today = todayISO();
      qc.setQueryData<Pipeline>(keys.pipeline, (p) => (p ? applyMove(p, id, stage, afterId, today) : p));
      if (stage !== from) {
        const probability = STAGE[stage].probability;
        qc.setQueryData<DealDetail>(keys.deal(id), (d) => {
          if (!d) return d;
          const close = isClosed(stage) ? today : d.close_date;
          return {
            ...d,
            stage,
            probability,
            close_date: close,
            expected: expectedRevenue(d.value, probability),
            is_late: isLate(stage, close, today),
          };
        });
        patchInPages<Deal>(qc, ['deals', 'list'], id, { stage, probability });
      }
    },
    onSuccess: (result) => {
      if (result.changes.stage_changed) say(moveMessage(result.changes));
    },
  });
}

export function useDeleteDeal() {
  return useInstantMutation<{ id: number; name: string }, void>({
    mutationFn: ({ id }) => api.delete(`/deals/${id}`),
    touches: [keys.deals, keys.pipeline],
    what: 'delete the deal',
    forget: ({ id }) => [keys.deal(id), keys.timeline('deals', id)],
    apply: (qc, { id }) => {
      removeFromPages<Deal>(qc, ['deals', 'list'], id);
      qc.setQueryData<Pipeline>(keys.pipeline, (p) => (p ? replaceCard(p, id, null) : p));
    },
    onSuccess: (_, { name }) => say({ title: 'Deal deleted.', detail: name }),
  });
}

/** Query keys. Each part of the API keeps its data under its own first word. */
export type TableParams = { q: string; sort: string; dir: 'asc' | 'desc'; page: number; status?: string };
export type TimelineKind = 'organizations' | 'contacts' | 'deals';

export const keys = {
  organizations: ['organizations'] as const,
  organizationList: (p: TableParams) => ['organizations', 'list', p] as const,
  organization: (id: number) => ['organizations', 'detail', id] as const,
  organizationOptions: (q: string) => ['organizations', 'options', q] as const,
  industries: ['organizations', 'industries'] as const,

  contacts: ['contacts'] as const,
  contactList: (p: TableParams) => ['contacts', 'list', p] as const,
  contact: (id: number) => ['contacts', 'detail', id] as const,
  contactOptions: (q: string, organizationId: number | null) => ['contacts', 'options', q, organizationId] as const,

  deals: ['deals'] as const,
  dealList: (p: TableParams) => ['deals', 'list', p] as const,
  deal: (id: number) => ['deals', 'detail', id] as const,

  timelines: ['timeline'] as const,
  timeline: (kind: TimelineKind, id: number) => ['timeline', kind, id] as const,

  pipeline: ['pipeline'] as const,
  dashboard: ['dashboard'] as const,

  me: ['me'] as const,
  config: ['config'] as const,
  search: (q: string) => ['search', q] as const,
};

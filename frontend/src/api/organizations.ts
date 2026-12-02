import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { say } from '../components/Messages';
import { api, query } from './client';
import { keys, type TableParams } from './keys';
import { patchInPages, prependToPages, removeFromPages, temporaryId, useInstantMutation } from './mutations';
import type {
  Option,
  Organization,
  OrganizationCreate,
  OrganizationDetail,
  OrganizationImpact,
  OrganizationPage,
  OrganizationRow,
  OrganizationUpdate,
} from './types';

export function useOrganizationList(params: TableParams) {
  return useQuery({
    queryKey: keys.organizationList(params),
    queryFn: () => api.get<OrganizationPage>(`/organizations${query(params)}`),
    placeholderData: keepPreviousData,
  });
}

/** `enabled` is false while the page is being left after a delete, so it never asks for the deleted record. */
export function useOrganization(id: number, enabled = true) {
  return useQuery({
    queryKey: keys.organization(id),
    queryFn: () => api.get<OrganizationDetail>(`/organizations/${id}`),
    enabled,
  });
}

export function useOrganizationOptions(q: string, enabled = true) {
  return useQuery({
    queryKey: keys.organizationOptions(q),
    queryFn: () => api.get<Option[]>(`/organizations/options${query({ q })}`),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useIndustries() {
  return useQuery({ queryKey: keys.industries, queryFn: () => api.get<string[]>('/organizations/industries') });
}

export const organizationImpact = (id: number) => api.get<OrganizationImpact>(`/organizations/${id}/delete-impact`);

export function useAddOrganization({ quiet = false }: { quiet?: boolean } = {}) {
  return useInstantMutation<OrganizationCreate, Organization>({
    mutationFn: (body) => api.post<Organization>('/organizations', body),
    touches: [keys.organizations],
    what: 'add the organization',
    apply: (qc, body) => {
      const row: OrganizationRow = {
        id: temporaryId(),
        name: body.name,
        industry: body.industry ?? null,
        website: body.website ?? null,
        contact_count: 0,
        open_count: 0,
        open_value: 0,
      };
      prependToPages(qc, ['organizations', 'list'], row);
    },
    onSuccess: (org) => {
      if (!quiet)
        say(
          { title: 'Organization added.', detail: org.name },
          { link: { to: `/organizations/${org.id}`, label: 'Open' } },
        );
    },
  });
}

export function useEditOrganization() {
  return useInstantMutation<{ id: number; body: OrganizationUpdate }, Organization>({
    mutationFn: ({ id, body }) => api.patch<Organization>(`/organizations/${id}`, body),
    touches: [keys.organizations],
    what: 'save the organization',
    apply: (qc, { id, body }) => {
      patchInPages<OrganizationRow>(qc, ['organizations', 'list'], id, body as Partial<OrganizationRow>);
      qc.setQueryData<OrganizationDetail>(keys.organization(id), (org) =>
        org ? ({ ...org, ...body } as OrganizationDetail) : org,
      );
    },
    onSuccess: () => say({ title: 'Organization saved.' }),
  });
}

export function useDeleteOrganization() {
  return useInstantMutation<{ id: number; name: string }, void>({
    mutationFn: ({ id }) => api.delete(`/organizations/${id}`),
    touches: [keys.organizations],
    what: 'delete the organization',
    forget: ({ id }) => [keys.organization(id), keys.timeline('organizations', id)],
    apply: (qc, { id }) => removeFromPages<OrganizationRow>(qc, ['organizations', 'list'], id),
    onSuccess: (_, { name }) => say({ title: 'Organization deleted.', detail: name }),
  });
}

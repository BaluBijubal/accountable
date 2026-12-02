import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { say } from '../components/Messages';
import { api, query } from './client';
import { keys, type TableParams } from './keys';
import { patchInPages, prependToPages, removeFromPages, temporaryId, useInstantMutation } from './mutations';
import type {
  Contact,
  ContactCreate,
  ContactDetail,
  ContactImpact,
  ContactPage,
  ContactUpdate,
  Option,
  Ref,
} from './types';

export function useContactList(params: TableParams) {
  return useQuery({
    queryKey: keys.contactList(params),
    queryFn: () => api.get<ContactPage>(`/contacts${query(params)}`),
    placeholderData: keepPreviousData,
  });
}

export function useContact(id: number, enabled = true) {
  return useQuery({ queryKey: keys.contact(id), queryFn: () => api.get<ContactDetail>(`/contacts/${id}`), enabled });
}

export function useContactOptions(q: string, organizationId: number | null, enabled = true) {
  return useQuery({
    queryKey: keys.contactOptions(q, organizationId),
    queryFn: () => api.get<Option[]>(`/contacts/options${query({ q, organization_id: organizationId })}`),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export const contactImpact = (id: number) => api.get<ContactImpact>(`/contacts/${id}/delete-impact`);

type ContactVars = { body: ContactCreate; organization: Ref | null };

export function useAddContact({ quiet = false }: { quiet?: boolean } = {}) {
  return useInstantMutation<ContactVars, Contact>({
    mutationFn: ({ body }) => api.post<Contact>('/contacts', body),
    touches: [keys.contacts],
    what: 'add the contact',
    apply: (qc, { body, organization }) => {
      const now = new Date().toISOString();
      const row: Contact = {
        id: temporaryId(),
        name: body.name,
        email: body.email ?? null,
        phone: body.phone ?? null,
        job_title: body.job_title ?? null,
        organization_id: body.organization_id ?? null,
        organization,
        status: body.status ?? 'lead',
        created_at: now,
        updated_at: now,
      };
      prependToPages(qc, ['contacts', 'list'], row);
    },
    onSuccess: (contact) => {
      if (!quiet)
        say(
          { title: 'Contact added.', detail: contact.name },
          { link: { to: `/contacts/${contact.id}`, label: 'Open' } },
        );
    },
  });
}

export function useEditContact() {
  return useInstantMutation<{ id: number; body: ContactUpdate; organization?: Ref | null }, Contact>({
    mutationFn: ({ id, body }) => api.patch<Contact>(`/contacts/${id}`, body),
    touches: [keys.contacts],
    what: 'save the contact',
    apply: (qc, { id, body, organization }) => {
      const patch: Partial<Contact> = { ...(body as Partial<Contact>) };
      if (organization !== undefined) patch.organization = organization;
      patchInPages<Contact>(qc, ['contacts', 'list'], id, patch);
      qc.setQueryData<ContactDetail>(keys.contact(id), (c) => (c ? { ...c, ...patch } : c));
    },
    onSuccess: () => say({ title: 'Contact saved.' }),
  });
}

export function useDeleteContact() {
  return useInstantMutation<{ id: number; name: string }, void>({
    mutationFn: ({ id }) => api.delete(`/contacts/${id}`),
    touches: [keys.contacts],
    what: 'delete the contact',
    forget: ({ id }) => [keys.contact(id), keys.timeline('contacts', id)],
    apply: (qc, { id }) => removeFromPages<Contact>(qc, ['contacts', 'list'], id),
    onSuccess: (_, { name }) => say({ title: 'Contact deleted.', detail: name }),
  });
}

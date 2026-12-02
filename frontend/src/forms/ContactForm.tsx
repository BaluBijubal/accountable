import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAddContact, useEditContact } from '../api/contacts';
import type { Contact, Ref } from '../api/types';
import { FormDialog } from '../components/FormDialog';
import { OrganizationPicker } from '../components/Picker';
import { contactSchema, type ContactFormValues } from '../lib/schemas';
import { STATUS, STATUSES } from '../lib/stages';
import { described, Field, formStyles as s } from './Field';
import { useFillOnOpen } from './useFillOnOpen';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone' | 'job_title' | 'organization' | 'status'>;
  /** Add contact on an organization's page starts with that organization filled in. */
  organization?: Ref | null;
};

/** Name (required), Organization, Job title, Email, Phone and Status, which starts at Lead (FM3). */
export function ContactForm({ open, onOpenChange, contact, organization }: Props) {
  const add = useAddContact();
  const edit = useEditContact();
  const [org, setOrg] = useState<Ref | null>(null);
  const form = useForm<ContactFormValues, unknown, ReturnType<typeof contactSchema.parse>>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: '', email: '', phone: '', job_title: '', organization_id: null, status: 'lead' },
  });
  const { register, handleSubmit, reset, control, formState } = form;
  const errors = formState.errors;

  useFillOnOpen(open, () => {
    const startOrg = contact ? contact.organization : (organization ?? null);
    setOrg(startOrg);
    reset({
      name: contact?.name ?? '',
      email: contact?.email ?? '',
      phone: contact?.phone ?? '',
      job_title: contact?.job_title ?? '',
      organization_id: startOrg?.id ?? null,
      status: contact?.status ?? 'lead',
    });
  });

  const submit = handleSubmit((values) => {
    if (contact) edit.mutate({ id: contact.id, body: values, organization: org });
    else add.mutate({ body: values, organization: org });
    onOpenChange(false);
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={contact ? 'Edit contact' : 'Add contact'}
      dirty={formState.isDirty}
      onSubmit={submit}
    >
      <div className={s.grid}>
        <Field label="Name" htmlFor="contact-name" required error={errors.name?.message} wide>
          <input
            className={s.input}
            autoComplete="off"
            aria-required="true"
            {...described('contact-name', errors.name?.message)}
            {...register('name')}
          />
        </Field>
        <Field label="Organization" htmlFor="contact-organization" error={errors.organization_id?.message}>
          <Controller
            control={control}
            name="organization_id"
            render={({ field }) => (
              <OrganizationPicker
                id="contact-organization"
                value={org}
                placeholder="No organization"
                clearLabel="No organization"
                onChange={(ref) => {
                  setOrg(ref);
                  field.onChange(ref?.id ?? null);
                }}
              />
            )}
          />
        </Field>
        <Field label="Job title" htmlFor="contact-job" error={errors.job_title?.message}>
          <input
            className={s.input}
            autoComplete="off"
            {...described('contact-job', errors.job_title?.message)}
            {...register('job_title')}
          />
        </Field>
        <Field label="Email" htmlFor="contact-email" error={errors.email?.message}>
          <input
            className={s.input}
            type="email"
            autoComplete="off"
            {...described('contact-email', errors.email?.message)}
            {...register('email')}
          />
        </Field>
        <Field label="Phone" htmlFor="contact-phone" error={errors.phone?.message}>
          <input
            className={s.input}
            type="tel"
            autoComplete="off"
            {...described('contact-phone', errors.phone?.message)}
            {...register('phone')}
          />
        </Field>
        <Field label="Status" htmlFor="contact-status">
          <select className={s.select} id="contact-status" {...register('status')}>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS[status].name}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </FormDialog>
  );
}

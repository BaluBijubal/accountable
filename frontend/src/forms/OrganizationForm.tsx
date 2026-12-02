import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAddOrganization, useEditOrganization, useIndustries } from '../api/organizations';
import type { Organization } from '../api/types';
import { FormDialog } from '../components/FormDialog';
import { organizationSchema, type OrganizationFormValues } from '../lib/schemas';
import { described, Field, formStyles as s } from './Field';
import { useFillOnOpen } from './useFillOnOpen';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The organization to edit; none to add one. */
  organization?: Pick<Organization, 'id' | 'name' | 'website' | 'industry' | 'notes'>;
};

const blank: OrganizationFormValues = { name: '', website: '', industry: '', notes: '' };

/** Name (required), Website, Industry and Notes. Industry suggests the industries already in use (FM2). */
export function OrganizationForm({ open, onOpenChange, organization }: Props) {
  const add = useAddOrganization();
  const edit = useEditOrganization();
  const industries = useIndustries();
  const form = useForm<OrganizationFormValues, unknown, ReturnType<typeof organizationSchema.parse>>({
    resolver: zodResolver(organizationSchema),
    defaultValues: blank,
  });
  const { register, handleSubmit, reset, formState } = form;
  const errors = formState.errors;

  useFillOnOpen(open, () =>
    reset(
      organization
        ? {
            name: organization.name,
            website: organization.website ?? '',
            industry: organization.industry ?? '',
            notes: organization.notes ?? '',
          }
        : blank,
    ),
  );

  const submit = handleSubmit((values) => {
    if (organization) edit.mutate({ id: organization.id, body: values });
    else add.mutate(values);
    onOpenChange(false);
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={organization ? 'Edit organization' : 'Add organization'}
      dirty={formState.isDirty}
      onSubmit={submit}
    >
      <div className={s.grid}>
        <Field label="Name" htmlFor="org-name" required error={errors.name?.message} wide>
          <input
            className={s.input}
            autoComplete="off"
            aria-required="true"
            {...described('org-name', errors.name?.message)}
            {...register('name')}
          />
        </Field>
        <Field label="Website" htmlFor="org-website" error={errors.website?.message}>
          <input
            className={s.input}
            placeholder="https://"
            autoComplete="off"
            {...described('org-website', errors.website?.message)}
            {...register('website')}
          />
        </Field>
        <Field label="Industry" htmlFor="org-industry" error={errors.industry?.message}>
          <input
            className={s.input}
            list="industries"
            autoComplete="off"
            {...described('org-industry', errors.industry?.message)}
            {...register('industry')}
          />
          <datalist id="industries">
            {industries.data?.map((industry) => (
              <option key={industry} value={industry} />
            ))}
          </datalist>
        </Field>
        <Field label="Notes" htmlFor="org-notes" error={errors.notes?.message} wide>
          <textarea
            className={s.textarea}
            rows={4}
            {...described('org-notes', errors.notes?.message)}
            {...register('notes')}
          />
        </Field>
      </div>
    </FormDialog>
  );
}

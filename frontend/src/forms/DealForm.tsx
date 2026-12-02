import { useState } from 'react';
import { Controller, useForm, useWatch, type Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { useAddDeal, useEditDeal } from '../api/deals';
import { keys } from '../api/keys';
import type { ContactDetail, Deal, Ref, Stage } from '../api/types';
import { FormDialog } from '../components/FormDialog';
import { ContactPicker, OrganizationPicker } from '../components/Picker';
import { count, todayISO } from '../lib/format';
import { dealSchema, type DealFormOutput, type DealFormValues } from '../lib/schemas';
import { STAGE, STAGES, isClosed } from '../lib/stages';
import { described, Field, formStyles as s } from './Field';
import { useFillOnOpen } from './useFillOnOpen';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The deal to edit; none to add one. */
  deal?: Deal;
  /** A new deal's starting stage (the column it's added in) and organization (its page). */
  stage?: Stage;
  organization?: Ref | null;
};

function startValues(deal: Deal | undefined, stage: Stage, organization: Ref | null): DealFormValues {
  if (deal) {
    return {
      name: deal.name,
      organization_id: deal.organization_id,
      contact_id: deal.contact_id,
      stage: deal.stage,
      value: count(deal.value),
      probability: String(deal.probability),
      close_date: deal.close_date ?? '',
    };
  }
  return {
    name: '',
    organization_id: organization?.id ?? null,
    contact_id: null,
    stage,
    value: '',
    probability: String(STAGE[stage].probability),
    close_date: isClosed(stage) ? todayISO() : '',
  };
}

/**
 * Name, Organization and Value are required (FM4). Main contact is chosen from the organization's
 * contacts. Changing the stage sets its usual probability, and Won or Lost fills in today as the
 * close date; both can be changed again before saving (FM6).
 */
export function DealForm({ open, onOpenChange, deal, stage = 'new', organization = null }: Props) {
  const add = useAddDeal();
  const edit = useEditDeal();
  const [org, setOrg] = useState<Ref | null>(null);
  const [contact, setContact] = useState<Ref | null>(null);
  // An existing deal that has lost its organization can be saved without one (FM5).
  const requireOrganization = !deal || deal.organization_id !== null;
  const form = useForm<DealFormValues, unknown, DealFormOutput>({
    resolver: zodResolver(dealSchema({ requireOrganization })),
    defaultValues: startValues(deal, stage, organization),
  });
  const { register, handleSubmit, reset, control, setValue, getValues, formState } = form;
  const errors = formState.errors;
  const qc = useQueryClient();

  useFillOnOpen(open, () => {
    setOrg(deal ? deal.organization : organization);
    setContact(deal ? deal.contact : null);
    reset(startValues(deal, stage, organization));
  });

  /**
   * The main contact is one of the organization's contacts, so choosing another organization
   * clears it at once. A main contact can have moved to the new organization since they were
   * chosen, though: then they come back, as long as no other contact has been picked meanwhile.
   */
  const changeOrganization = (next: Ref | null) => {
    const kept = contact;
    setOrg(next);
    if (next?.id === org?.id || !kept) return;
    setContact(null);
    setValue('contact_id', null, { shouldDirty: true });
    if (!next) return;
    qc.fetchQuery({
      queryKey: keys.contact(kept.id),
      queryFn: () => api.get<ContactDetail>(`/contacts/${kept.id}`),
    }).then(
      (found) => {
        const unchanged = getValues('organization_id') === next.id && getValues('contact_id') === null;
        if (found.organization_id === next.id && unchanged) {
          setContact(kept);
          setValue('contact_id', kept.id, { shouldDirty: true });
        }
      },
      () => {
        /* The contact has gone, so it stays cleared. */
      },
    );
  };

  const changeStage = (next: Stage) => {
    setValue('stage', next, { shouldDirty: true });
    setValue('probability', String(STAGE[next].probability), { shouldDirty: true });
    if (isClosed(next))
      setValue('close_date', todayISO(), { shouldDirty: true, shouldValidate: formState.isSubmitted });
  };

  const submit = handleSubmit((values) => {
    if (deal) {
      edit.mutate({ id: deal.id, body: values, organization: org, contact, before: deal });
    } else {
      add.mutate({ body: { ...values, organization_id: values.organization_id! }, organization: org, contact });
    }
    onOpenChange(false);
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={deal ? 'Edit deal' : 'Add deal'}
      dirty={formState.isDirty}
      onSubmit={submit}
    >
      <div className={s.grid}>
        <Field label="Name" htmlFor="deal-name" required error={errors.name?.message} wide>
          <input
            className={s.input}
            autoComplete="off"
            aria-required="true"
            {...described('deal-name', errors.name?.message)}
            {...register('name')}
          />
        </Field>
        <OrganizationField control={control} value={org} required={requireOrganization} onChange={changeOrganization} />
        <MainContactField control={control} value={contact} onChange={setContact} />
        <StageField control={control} onChange={changeStage} />
        <Field label="Value" htmlFor="deal-value" required error={errors.value?.message}>
          <div className={s.adorned}>
            <span className={s.adornment} aria-hidden="true">
              $
            </span>
            <input
              className={`${s.input} ${s.mono}`}
              inputMode="numeric"
              autoComplete="off"
              aria-required="true"
              {...described('deal-value', errors.value?.message)}
              {...register('value')}
            />
          </div>
        </Field>
        <Field label="Probability" htmlFor="deal-probability" error={errors.probability?.message}>
          <div className={`${s.adorned} ${s.suffix}`}>
            <input
              className={`${s.input} ${s.mono}`}
              inputMode="numeric"
              autoComplete="off"
              {...described('deal-probability', errors.probability?.message)}
              {...register('probability')}
            />
            <span className={s.adornment} aria-hidden="true">
              %
            </span>
          </div>
        </Field>
        <Field label="Close date" htmlFor="deal-close" error={errors.close_date?.message}>
          <input
            className={s.input}
            type="date"
            {...described('deal-close', errors.close_date?.message)}
            {...register('close_date')}
          />
        </Field>
      </div>
    </FormDialog>
  );
}

type DealControl = Control<DealFormValues, unknown, DealFormOutput>;

type OrganizationFieldProps = {
  control: DealControl;
  value: Ref | null;
  required: boolean;
  onChange: (organization: Ref | null) => void;
};

function OrganizationField({ control, value, required, onChange }: OrganizationFieldProps) {
  return (
    <Controller
      control={control}
      name="organization_id"
      render={({ field, fieldState }) => (
        <Field label="Organization" htmlFor="deal-organization" required={required} error={fieldState.error?.message}>
          <OrganizationPicker
            id="deal-organization"
            value={value}
            placeholder={required ? 'Choose an organization' : 'No organization'}
            invalid={fieldState.invalid}
            describedBy={fieldState.invalid ? 'deal-organization-error' : undefined}
            onChange={(ref) => {
              field.onChange(ref?.id ?? null);
              onChange(ref);
            }}
          />
        </Field>
      )}
    />
  );
}

type MainContactFieldProps = {
  control: DealControl;
  value: Ref | null;
  onChange: (contact: Ref | null) => void;
};

/** The main contact is chosen from the chosen organization's contacts, so it waits for one (FM4). */
function MainContactField({ control, value, onChange }: MainContactFieldProps) {
  const organizationId = useWatch({ control, name: 'organization_id' });
  return (
    <Controller
      control={control}
      name="contact_id"
      render={({ field, fieldState }) => (
        <Field
          label="Main contact"
          htmlFor="deal-contact"
          error={fieldState.error?.message}
          hint={organizationId === null ? 'Choose an organization first.' : undefined}
        >
          <ContactPicker
            id="deal-contact"
            organizationId={organizationId}
            value={value}
            placeholder="No main contact"
            clearLabel="No main contact"
            onChange={(ref) => {
              onChange(ref);
              field.onChange(ref?.id ?? null);
            }}
          />
        </Field>
      )}
    />
  );
}

function StageField({ control, onChange }: { control: DealControl; onChange: (stage: Stage) => void }) {
  return (
    <Field label="Stage" htmlFor="deal-stage">
      <Controller
        control={control}
        name="stage"
        render={({ field }) => (
          <select
            className={s.select}
            id="deal-stage"
            value={field.value}
            onChange={(e) => onChange(e.target.value as Stage)}
          >
            {STAGES.map((st) => (
              <option key={st} value={st}>
                {STAGE[st].name}
              </option>
            ))}
          </select>
        )}
      />
    </Field>
  );
}

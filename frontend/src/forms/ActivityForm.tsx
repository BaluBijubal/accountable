import type { ChangeEvent } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { FileText, Mail, Phone } from 'lucide-react';
import { useEditActivity, useLogActivity } from '../api/activities';
import { useTeamUtcOffset } from '../api/teamClock';
import type { Activity, ActivityType, RecordRef } from '../api/types';
import { FormDialog } from '../components/FormDialog';
import { nowInput, toDateTimeInput } from '../lib/format';
import { activitySchema, type ActivityFormOutput, type ActivityFormValues } from '../lib/schemas';
import { ACTIVITY_TYPES, ACTIVITY_TYPE_NAME } from '../lib/stages';
import { described, Field, formStyles as s } from './Field';
import { useFillOnOpen } from './useFillOnOpen';

const ICON: Record<ActivityType, typeof FileText> = { note: FileText, call: Phone, email: Mail };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The contact or deal to log it on. */
  record: RecordRef;
  /** The entry to edit, automatic ones included (AC4); none to log a new one. */
  activity?: Activity;
};

/** Type (Note to start with), Description, When (now to start with), Follow-up date, and Done once there's a follow-up date (AC1). */
export function ActivityForm({ open, onOpenChange, record, activity }: Props) {
  const log = useLogActivity();
  const edit = useEditActivity();
  const teamUtcOffset = useTeamUtcOffset();
  const form = useForm<ActivityFormValues, unknown, ActivityFormOutput>({
    resolver: zodResolver(activitySchema),
    defaultValues: { type: 'note', description: '', occurred_at: '', follow_up_date: '', done: false },
  });
  const { register, handleSubmit, reset, control, formState, setValue } = form;
  const errors = formState.errors;
  const followUp = useWatch({ control, name: 'follow_up_date' });

  useFillOnOpen(open, () =>
    reset({
      type: activity?.type ?? 'note',
      description: activity?.description ?? '',
      // When is the team's time, as every time shown is, so it starts at the team's now (concern 23).
      occurred_at: activity ? toDateTimeInput(activity.occurred_at) : nowInput(teamUtcOffset),
      follow_up_date: activity?.follow_up_date ?? '',
      done: activity?.done ?? false,
    }),
  );

  // Clearing the follow-up date clears Done. It's done as the date changes, not in an effect,
  // which would also run as the form opens and untick an entry whose follow-up is done.
  const clearDoneWithoutDate = (event: ChangeEvent<HTMLInputElement>) => {
    if (!event.target.value) setValue('done', false);
  };

  const submit = handleSubmit((values) => {
    const body = {
      ...values,
      occurred_at: `${values.occurred_at}:00`,
      done: values.follow_up_date ? values.done : false,
    };
    if (activity) edit.mutate({ id: activity.id, body });
    else {
      const link = record.kind === 'deal' ? { deal_id: record.id } : { contact_id: record.id };
      log.mutate({ body: { ...body, ...link }, record });
    }
    onOpenChange(false);
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={activity ? 'Edit activity' : 'Log activity'}
      dirty={formState.isDirty}
      onSubmit={submit}
      submitLabel={activity ? 'Save' : 'Log activity'}
    >
      <div className={s.grid}>
        <fieldset className={`${s.field} ${s.wide}`} style={{ border: 0 }}>
          <legend className={s.label} style={{ marginBottom: 6 }}>
            Type
          </legend>
          <div className={s.segments}>
            {ACTIVITY_TYPES.map((type) => {
              const Icon = ICON[type];
              return (
                <label key={type} className={s.segment}>
                  <input type="radio" value={type} {...register('type')} />
                  <span>
                    <Icon size={15} aria-hidden="true" />
                    {ACTIVITY_TYPE_NAME[type]}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <Field label="Description" htmlFor="activity-description" required error={errors.description?.message} wide>
          <textarea
            className={s.textarea}
            rows={4}
            aria-required="true"
            {...described('activity-description', errors.description?.message)}
            {...register('description')}
          />
        </Field>
        <Field label="When" htmlFor="activity-when" required error={errors.occurred_at?.message}>
          <input
            className={s.input}
            type="datetime-local"
            {...described('activity-when', errors.occurred_at?.message)}
            {...register('occurred_at')}
          />
        </Field>
        <Field label="Follow-up date" htmlFor="activity-follow-up" error={errors.follow_up_date?.message}>
          <input
            className={s.input}
            type="date"
            {...described('activity-follow-up', errors.follow_up_date?.message)}
            {...register('follow_up_date', { onChange: clearDoneWithoutDate })}
          />
        </Field>
        {followUp && (
          <div className={`${s.field} ${s.wide}`}>
            <label className={s.check}>
              <input type="checkbox" {...register('done')} />
              Done
            </label>
            {errors.done && <p className={s.error}>{errors.done.message}</p>}
          </div>
        )}
      </div>
    </FormDialog>
  );
}

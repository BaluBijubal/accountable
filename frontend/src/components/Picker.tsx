/**
 * A searchable picker: cmdk inside a Radix popover. It searches as you type, and offers
 * Add "Name" to create a record with just that name without leaving the form (FM7).
 */
import { useState } from 'react';
import { Command } from 'cmdk';
import { Popover } from 'radix-ui';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { api } from '../api/client';
import { useContactOptions } from '../api/contacts';
import { useAddOrganization, useOrganizationOptions } from '../api/organizations';
import type { Contact, Option, Ref } from '../api/types';
import { useDebounced } from '../lib/useDebounced';
import { sayError } from './Messages';
import s from './Picker.module.css';

type BaseProps = {
  id: string;
  value: Ref | null;
  onChange: (value: Ref | null) => void;
  placeholder: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  clearLabel?: string;
};

type Props = BaseProps & {
  noun: string;
  options: Option[] | undefined;
  loading: boolean;
  query: string;
  onQueryChange: (q: string) => void;
  onOpenChange?: (open: boolean) => void;
  onAdd?: (name: string) => Promise<Ref>;
};

export function Picker({
  noun,
  options,
  loading,
  query,
  onQueryChange,
  onOpenChange,
  onAdd,
  onChange,
  clearLabel,
  ...field
}: Props) {
  const [open, setOpen] = useState(false);
  const popupId = `${field.id}-choices`;

  const changeOpen = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
    if (!next) onQueryChange('');
  };

  const choose = (ref: Ref | null) => {
    onChange(ref);
    changeOpen(false);
  };

  const adder = useAdder(noun, choose, onAdd);

  return (
    <Popover.Root open={open} onOpenChange={changeOpen}>
      <PickerTrigger {...field} open={open} popupId={popupId} />
      <Popover.Portal>
        {/* The popover puts focus in its first field, the search box, as it opens. */}
        <Popover.Content id={popupId} className={s.popover} align="start" sideOffset={6}>
          <Command shouldFilter={false} label={`Choose ${noun}`} className={s.command}>
            <Command.Input
              className={s.search}
              value={query}
              onValueChange={onQueryChange}
              placeholder={`Search ${noun}s`}
            />
            <Choices
              noun={noun}
              value={field.value}
              clearLabel={clearLabel}
              options={options}
              loading={loading}
              typed={query.trim()}
              onChoose={choose}
              adder={adder}
            />
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

type TriggerProps = Omit<BaseProps, 'onChange' | 'clearLabel'> & { open: boolean; popupId: string };

/**
 * The field itself, showing the choice. It's a combobox that opens a dialog, rather than a plain
 * button, so it can be marked invalid like the other fields, and the choice reads as its value.
 */
function PickerTrigger({ id, value, placeholder, disabled, invalid, describedBy, open, popupId }: TriggerProps) {
  return (
    <Popover.Trigger asChild disabled={disabled}>
      <button
        id={id}
        type="button"
        role="combobox"
        className={s.trigger}
        aria-expanded={open}
        aria-controls={open ? popupId : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        data-empty={!value || undefined}
      >
        <span className={s.value}>{value ? value.name : placeholder}</span>
        <ChevronsUpDown size={16} aria-hidden="true" />
      </button>
    </Popover.Trigger>
  );
}

type Adder = { busy: boolean; add: (name: string) => void } | null;

/** Add "Name": creates a record with just the typed name, then chooses it. None without `onAdd`. */
function useAdder(noun: string, choose: (ref: Ref) => void, onAdd?: (name: string) => Promise<Ref>): Adder {
  const [busy, setBusy] = useState(false);
  if (!onAdd) return null;
  const add = async (name: string) => {
    setBusy(true);
    try {
      choose(await onAdd(name));
    } catch {
      sayError(`Couldn't add the ${noun}. Check that Accountable is still running, then try again.`);
    } finally {
      setBusy(false);
    }
  };
  return { busy, add };
}

type ChoicesProps = Pick<BaseProps, 'value' | 'clearLabel'> &
  Pick<Props, 'noun' | 'options' | 'loading'> & {
    typed: string;
    onChoose: (ref: Ref | null) => void;
    adder: Adder;
  };

/** The list: "No main contact" to clear the choice, the options found, and Add "Name". */
function Choices({ value, clearLabel, noun, options, loading, typed, onChoose, adder }: ChoicesProps) {
  const empty = !loading && options?.length === 0 ? emptyText(noun, typed, adder !== null) : null;
  return (
    <Command.List className={s.list}>
      {empty && <div className={s.empty}>{empty}</div>}
      {value && clearLabel && (
        <Command.Item className={s.item} value="__clear" onSelect={() => onChoose(null)}>
          <span className={s.muted}>{clearLabel}</span>
        </Command.Item>
      )}
      {options?.map((option) => (
        <Command.Item
          key={option.id}
          className={s.item}
          value={String(option.id)}
          onSelect={() => onChoose({ id: option.id, name: option.name })}
        >
          <span>{option.name}</span>
          {value?.id === option.id && <Check size={16} aria-hidden="true" />}
        </Command.Item>
      ))}
      {adder && typed && !hasName(options, typed) && (
        <Command.Item
          className={`${s.item} ${s.add}`}
          value="__add"
          onSelect={() => adder.add(typed)}
          disabled={adder.busy}
        >
          <Plus size={16} aria-hidden="true" />
          <span>Add "{typed}"</span>
        </Command.Item>
      )}
    </Command.List>
  );
}

/** What a list with no options says. With a search it offers Add "Name" instead, if it can. */
function emptyText(noun: string, typed: string, canAdd: boolean): string | null {
  if (!typed) return `No ${noun}s yet`;
  return canAdd ? null : `No ${noun}s match`;
}

function hasName(options: Option[] | undefined, name: string): boolean {
  return options?.some((o) => o.name.toLowerCase() === name.toLowerCase()) ?? false;
}

export function OrganizationPicker(props: BaseProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const q = useDebounced(query, 150);
  const options = useOrganizationOptions(q, open);
  const add = useAddOrganization({ quiet: true });
  return (
    <Picker
      {...props}
      noun="organization"
      query={query}
      onQueryChange={setQuery}
      onOpenChange={setOpen}
      options={options.data}
      loading={options.isFetching && !options.data}
      onAdd={async (name) => {
        const org = await add.mutateAsync({ name });
        return { id: org.id, name: org.name };
      }}
    />
  );
}

export function ContactPicker({ organizationId, ...props }: BaseProps & { organizationId: number | null }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const q = useDebounced(query, 150);
  const options = useContactOptions(q, organizationId, open && organizationId !== null);
  return (
    <Picker
      {...props}
      disabled={props.disabled || organizationId === null}
      noun="contact"
      query={query}
      onQueryChange={setQuery}
      onOpenChange={setOpen}
      options={options.data}
      loading={options.isFetching && !options.data}
      onAdd={async (name) => {
        const contact = await api.post<Contact>('/contacts', { name, organization_id: organizationId });
        return { id: contact.id, name: contact.name };
      }}
    />
  );
}

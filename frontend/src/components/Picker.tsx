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
  id,
  value,
  onChange,
  placeholder,
  disabled,
  invalid,
  describedBy,
  clearLabel,
  noun,
  options,
  loading,
  query,
  onQueryChange,
  onOpenChange,
  onAdd,
}: Props) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const typed = query.trim();
  const exact = options?.some((o) => o.name.toLowerCase() === typed.toLowerCase());

  const changeOpen = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
    if (!next) onQueryChange('');
  };

  const choose = (ref: Ref | null) => {
    onChange(ref);
    changeOpen(false);
  };

  const add = async () => {
    if (!onAdd || !typed) return;
    setAdding(true);
    try {
      choose(await onAdd(typed));
    } catch {
      sayError(`Couldn't add the ${noun}. Check that Accountable is still running, then try again.`);
    } finally {
      setAdding(false);
    }
  };

  return (
    <Popover.Root open={open} onOpenChange={changeOpen}>
      <Popover.Trigger asChild disabled={disabled}>
        <button
          id={id}
          type="button"
          className={s.trigger}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          data-empty={!value || undefined}
        >
          <span className={s.value}>{value ? value.name : placeholder}</span>
          <ChevronsUpDown size={16} aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className={s.popover} align="start" sideOffset={6}>
          <Command shouldFilter={false} label={`Choose ${noun}`} className={s.command}>
            <Command.Input
              className={s.search}
              value={query}
              onValueChange={onQueryChange}
              placeholder={`Search ${noun}s`}
              autoFocus
            />
            <Command.List className={s.list}>
              {!loading && options?.length === 0 && !typed && <div className={s.empty}>No {noun}s yet</div>}
              {!loading && options?.length === 0 && typed && !onAdd && <div className={s.empty}>No {noun}s match</div>}
              {value && clearLabel && (
                <Command.Item className={s.item} value="__clear" onSelect={() => choose(null)}>
                  <span className={s.muted}>{clearLabel}</span>
                </Command.Item>
              )}
              {options?.map((option) => (
                <Command.Item
                  key={option.id}
                  className={s.item}
                  value={String(option.id)}
                  onSelect={() => choose({ id: option.id, name: option.name })}
                >
                  <span>{option.name}</span>
                  {value?.id === option.id && <Check size={16} aria-hidden="true" />}
                </Command.Item>
              ))}
              {onAdd && typed && !exact && (
                <Command.Item className={`${s.item} ${s.add}`} value="__add" onSelect={add} disabled={adding}>
                  <Plus size={16} aria-hidden="true" />
                  <span>Add "{typed}"</span>
                </Command.Item>
              )}
            </Command.List>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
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

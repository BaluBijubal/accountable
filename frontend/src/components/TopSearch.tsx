/**
 * The top bar's search (SH9): organizations, contacts and deals by any part of their name. The
 * results are a cmdk list in a Radix popover under the box, like the pickers' (FM7).
 *
 * The box is a plain input inside cmdk's Command rather than cmdk's own input: cmdk's always says
 * it's expanded and points at its list, and here the list is only there while the results show.
 */
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Command, useCommandState } from 'cmdk';
import { Popover } from 'radix-ui';
import { Search } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useSearch, type Answer } from '../api/search';
import { STAGE } from '../lib/stages';
import s from './TopBar.module.css';

export const PLACEHOLDER = 'Search organizations, contacts and deals';

export function TopSearch() {
  const [text, setText] = useState('');
  const [closed, setClosed] = useState(false);
  const answer = useSearch(text);
  const navigate = useNavigate();
  const box = useRef<HTMLDivElement>(null);
  const resultsId = useId();
  const open = !closed && text.trim() !== '' && answer !== undefined;

  const type = (next: string) => {
    setText(next);
    setClosed(false);
  };
  const openRecord = (to: string) => {
    setText('');
    void navigate(to);
  };

  return (
    // cmdk picks the first result as the results open, unless it still holds a pick from the last
    // time, which closing them doesn't clear: so while they're closed, it's told nothing is picked.
    <Command shouldFilter={false} value={open ? undefined : ''} className={s.search}>
      <Popover.Root open={open} onOpenChange={(next) => setClosed(!next)}>
        <Popover.Anchor asChild>
          <div className={s.box} ref={box}>
            <Search size={16} aria-hidden="true" className={s.icon} />
            <SearchInput text={text} onType={type} open={open} resultsId={resultsId} onFocus={() => setClosed(false)} />
          </div>
        </Popover.Anchor>
        <Popover.Portal>
          <Popover.Content
            id={resultsId}
            // Not a dialog, as Radix has it: the focus stays in the box, and the list is what it controls.
            role={undefined}
            className={s.results}
            align="start"
            sideOffset={6}
            // Typing carries on in the box: the results never take the focus.
            onOpenAutoFocus={(e) => e.preventDefault()}
            onCloseAutoFocus={(e) => e.preventDefault()}
            onInteractOutside={(e) => {
              if (box.current?.contains(e.target as Node)) e.preventDefault();
            }}
          >
            {answer && <Results answer={answer} onOpen={openRecord} />}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </Command>
  );
}

type InputProps = {
  text: string;
  onType: (text: string) => void;
  onFocus: () => void;
  open: boolean;
  resultsId: string;
};

/**
 * The box. The arrow keys and Enter reach cmdk's Command, which holds it, and move through the list.
 * It names the picked result as its active one, found by cmdk's value: cmdk's own note of the
 * picked result's id is left empty when it picks the first one as the results open. It looks again
 * after every change, since cmdk's value outlives a list that's gone, as with No matches.
 */
function SearchInput({ text, onType, onFocus, open, resultsId }: InputProps) {
  const input = useRef<HTMLInputElement>(null);
  const picked = useCommandState((state) => state.value);
  useLayoutEffect(() => {
    const results = open && picked ? document.getElementById(resultsId) : null;
    const item = results?.querySelector(`[cmdk-item][data-value="${picked}"]`);
    if (item) input.current?.setAttribute('aria-activedescendant', item.id);
    else input.current?.removeAttribute('aria-activedescendant');
  });
  return (
    <input
      ref={input}
      className={s.input}
      type="text"
      role="combobox"
      aria-label="Search"
      aria-autocomplete="list"
      aria-expanded={open}
      aria-controls={open ? resultsId : undefined}
      autoComplete="off"
      spellCheck={false}
      placeholder={PLACEHOLDER}
      value={text}
      onChange={(e) => onType(e.target.value)}
      onFocus={onFocus}
    />
  );
}

/** Three groups, Organizations, Contacts and Deals, leaving out an empty one, or No matches. */
function Results({ answer, onOpen }: { answer: Answer; onOpen: (to: string) => void }) {
  const { q, organizations, contacts, deals } = answer;
  if (organizations.length + contacts.length + deals.length === 0) {
    return <p className={s.empty}>No matches for "{q}"</p>;
  }
  return (
    <Command.List className={s.list} label="Search results">
      {organizations.length > 0 && (
        <Command.Group heading="Organizations" className={s.group}>
          {organizations.map((o) => (
            <Hit key={o.id} kind="organization" id={o.id} name={o.name} detail={o.industry} onOpen={onOpen} />
          ))}
        </Command.Group>
      )}
      {contacts.length > 0 && (
        <Command.Group heading="Contacts" className={s.group}>
          {contacts.map((c) => (
            <Hit key={c.id} kind="contact" id={c.id} name={c.name} detail={c.organization_name} onOpen={onOpen} />
          ))}
        </Command.Group>
      )}
      {deals.length > 0 && (
        <Command.Group heading="Deals" className={s.group}>
          {deals.map((d) => (
            <Hit
              key={d.id}
              kind="deal"
              id={d.id}
              name={d.name}
              detail={[d.organization_name, STAGE[d.stage].name].filter(Boolean).join(' · ')}
              onOpen={onOpen}
            />
          ))}
        </Command.Group>
      )}
    </Command.List>
  );
}

type HitProps = {
  kind: 'organization' | 'contact' | 'deal';
  id: number;
  name: string;
  detail: string | null;
  onOpen: (to: string) => void;
};

/** One result: its name, then its detail. Clicking it, or Enter, opens its page. */
function Hit({ kind, id, name, detail, onOpen }: HitProps) {
  return (
    <Command.Item className={s.hit} value={`${kind}-${id}`} onSelect={() => onOpen(`/${kind}s/${id}`)}>
      <span className={s.name}>{name}</span>
      {detail && <span className={s.detail}>{detail}</span>}
    </Command.Item>
  );
}

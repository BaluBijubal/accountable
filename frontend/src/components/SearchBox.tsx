import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import s from './Table.module.css';

type Props = { value: string; onChange: (q: string) => void; label: string; placeholder?: string };

/**
 * Search updates 200ms after the last key (TB2). Searching must take under half a second from the
 * last key to the results (PF1); a 300ms wait left too little time for the fetch and redraw.
 */
export function SearchBox({ value, onChange, label, placeholder }: Props) {
  const [text, setText] = useState(value);
  const last = useRef(value);

  // The address can change the search too: Clear search, Back, or a link.
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(value);
    }
  }, [value]);

  useEffect(() => {
    if (text.trim() === last.current.trim()) return;
    const timer = window.setTimeout(() => {
      last.current = text.trim();
      onChange(text.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [text, onChange]);

  return (
    <div className={s.search}>
      <Search size={16} aria-hidden="true" className={s.searchIcon} />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder ?? 'Search'}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && text) {
            e.preventDefault();
            setText('');
          }
        }}
      />
      {text && (
        <button type="button" className={s.searchClear} aria-label="Clear search" onClick={() => setText('')}>
          <X size={14} />
        </button>
      )}
    </div>
  );
}

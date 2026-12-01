import { useEffect, useEffectEvent } from 'react';

/**
 * Fills a form each time its dialog opens, and only then. What the form is given (the record to
 * edit, or the organization a new record starts with) can change while it's open: the page can
 * draw again with a new copy, or the record can be fetched again. That never clears what was typed.
 */
export function useFillOnOpen(open: boolean, fill: () => void) {
  const onOpen = useEffectEvent(fill);
  useEffect(() => {
    if (open) onOpen();
  }, [open]);
}

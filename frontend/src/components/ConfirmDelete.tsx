import { useCallback, useState, type ReactNode } from 'react';
import { AlertDialog } from 'radix-ui';
import { ApiError, BackendDownError } from '../api/client';
import type { DeleteText } from '../lib/deleteText';
import { Button } from './Button';
import { sayError } from './Messages';
import s from './Dialog.module.css';

export type DeleteRequest<I> = {
  /** Counts what will happen to the linked records, before the dialog opens. */
  loadImpact?: () => Promise<I>;
  text: (impact: I) => DeleteText;
  onDelete: () => void;
};

type Open = { text: DeleteText; onDelete: () => void };

type Props = { open: Open | null; onClose: () => void };

/** Delete asks first and says what happens to the linked records (DE1). Cancel has focus, and Delete is Raspberry (DE2). */
export function ConfirmDelete({ open, onClose }: Props) {
  return (
    <AlertDialog.Root open={open !== null} onOpenChange={(next) => !next && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={s.overlay} />
        <AlertDialog.Content className={`${s.content} ${s.confirm}`}>
          <AlertDialog.Title className={s.title}>{open?.text.question}</AlertDialog.Title>
          <AlertDialog.Description asChild>
            <div className={s.confirmText} style={{ marginTop: 12 }}>
              {open?.text.consequences.map((line) => (
                <p key={line}>{line}</p>
              ))}
              <p>{open?.text.final}</p>
            </div>
          </AlertDialog.Description>
          <footer className={s.footer}>
            <AlertDialog.Cancel asChild>
              <Button variant="ghost">Cancel</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button
                variant="danger"
                onClick={() => {
                  open?.onDelete();
                  onClose();
                }}
              >
                Delete
              </Button>
            </AlertDialog.Action>
          </footer>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

/** `ask(request)` fetches the delete impact, then opens the dialog. Render `dialog` once. */
export function useConfirmDelete(): { ask: <I>(request: DeleteRequest<I>) => Promise<void>; dialog: ReactNode } {
  const [open, setOpen] = useState<Open | null>(null);
  const ask = useCallback(async <I,>(request: DeleteRequest<I>) => {
    try {
      const impact = request.loadImpact ? await request.loadImpact() : (undefined as I);
      setOpen({ text: request.text(impact), onDelete: request.onDelete });
    } catch (error) {
      if (error instanceof BackendDownError) return;
      if (error instanceof ApiError && error.notFound) sayError("Couldn't delete it. It no longer exists.");
      else sayError("Couldn't check what would be deleted. Check that Accountable is still running, then try again.");
    }
  }, []);
  return { ask, dialog: <ConfirmDelete open={open} onClose={() => setOpen(null)} /> };
}

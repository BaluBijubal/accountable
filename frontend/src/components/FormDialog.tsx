import { useState, type FormEvent, type ReactNode } from 'react';
import { AlertDialog } from 'radix-ui';
import { Button } from './Button';
import { Dialog } from './Dialog';
import s from './Dialog.module.css';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  /** Something was typed. Closing then asks "Discard changes?" first (FM9). */
  dirty: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  submitLabel?: string;
  width?: number;
  children: ReactNode;
};

/** Add and Edit open the same form in a dialog (FM1). Cancel or Escape closes it (FM9). */
export function FormDialog({
  open,
  onOpenChange,
  title,
  dirty,
  onSubmit,
  submitLabel = 'Save',
  width,
  children,
}: Props) {
  const [asking, setAsking] = useState(false);

  const close = (next: boolean) => {
    if (!next && dirty) setAsking(true);
    else onOpenChange(next);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={close} title={title} width={width}>
        <form onSubmit={onSubmit} noValidate>
          {children}
          <footer className={s.footer}>
            <Button variant="ghost" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              {submitLabel}
            </Button>
          </footer>
        </form>
      </Dialog>
      <AlertDialog.Root open={asking} onOpenChange={setAsking}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className={s.overlay} />
          <AlertDialog.Content className={`${s.content} ${s.confirm}`}>
            <AlertDialog.Title className={s.title}>Discard changes?</AlertDialog.Title>
            <AlertDialog.Description className={s.confirmText} asChild>
              <p>What you typed in this form won't be saved.</p>
            </AlertDialog.Description>
            <footer className={s.footer}>
              <AlertDialog.Cancel asChild>
                <Button variant="ghost">Keep editing</Button>
              </AlertDialog.Cancel>
              <AlertDialog.Action asChild>
                <Button
                  variant="danger"
                  onClick={() => {
                    setAsking(false);
                    onOpenChange(false);
                  }}
                >
                  Discard
                </Button>
              </AlertDialog.Action>
            </footer>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  );
}

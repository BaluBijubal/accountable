import type { ReactNode } from 'react';
import { Dialog as RadixDialog } from 'radix-ui';
import { X } from 'lucide-react';
import s from './Dialog.module.css';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  width?: number;
};

/** A dialog that fades and scales in slightly, with its title and a close button. */
export function Dialog({ open, onOpenChange, title, description, children, width = 560 }: Props) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={s.overlay} />
        <RadixDialog.Content
          className={s.content}
          style={{ width }}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <header className={s.head}>
            <RadixDialog.Title className={s.title}>{title}</RadixDialog.Title>
            <RadixDialog.Close className={s.close} aria-label="Close">
              <X size={18} />
            </RadixDialog.Close>
          </header>
          {description && <RadixDialog.Description className={s.description}>{description}</RadixDialog.Description>}
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

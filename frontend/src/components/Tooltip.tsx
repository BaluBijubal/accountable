import type { ReactNode } from 'react';
import { Tooltip as RadixTooltip } from 'radix-ui';
import s from './Tooltip.module.css';

type Props = {
  label: ReactNode;
  children: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  /** When false, the child shows with no tooltip. */
  enabled?: boolean;
};

/** An --inverse tooltip: Midnight, or Sea Mist in dark mode. The child must be a focusable element that can take a ref. */
export function Tooltip({ label, children, side = 'top', enabled = true }: Props) {
  if (!enabled) return <>{children}</>;
  return (
    <RadixTooltip.Root>
      <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
      <RadixTooltip.Portal>
        <RadixTooltip.Content className={s.tip} side={side} sideOffset={6}>
          {label}
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  );
}

export const TooltipProvider = RadixTooltip.Provider;

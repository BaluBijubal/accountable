/**
 * Shows and hides the "Accountable has stopped" notice (SH5). Any request that can't reach the
 * backend reports it. While the notice shows, `/api/health` is checked every 3 seconds, and once
 * the backend answers the notice goes and every screen fetches its data again.
 */
import { useEffect, useSyncExternalStore } from 'react';

let down = false;
const listeners = new Set<() => void>();

function set(value: boolean) {
  if (down === value) return;
  down = value;
  listeners.forEach((listener) => listener());
}

export function reportBackendDown() {
  set(true);
}

export function reportBackendUp() {
  set(false);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True while the backend can't be reached. Checks every 3 seconds and calls `onBack` when it answers. */
export function useBackendStatus(check: () => Promise<boolean>, onBack: () => void, every = 3000): boolean {
  const isDown = useSyncExternalStore(
    subscribe,
    () => down,
    () => false,
  );
  useEffect(() => {
    if (!isDown) return;
    let stopped = false;
    const timer = window.setInterval(async () => {
      if (await check()) {
        if (stopped) return;
        reportBackendUp();
        onBack();
      }
    }, every);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [isDown, check, onBack, every]);
  return isDown;
}

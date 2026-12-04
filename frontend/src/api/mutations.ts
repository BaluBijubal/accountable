/**
 * The shared pattern for instant updates (PF2, SH6). Every change works the same way:
 *
 * - onMutate cancels any data being fetched for the queries it changes, saves a copy of them,
 *   and updates the cache, so the screen changes at once.
 * - onError puts the copy back and says what went wrong.
 * - onSettled marks every query stale, but only when no other change is still waiting, so a
 *   fetch that started before a second change can't land after it. Queries on screen fetch
 *   again at once, and the rest when they're next shown.
 * - Changes are never retried.
 * - A change that answers after its person has signed out touches nothing of the next session.
 */
import { useMutation, useQueryClient, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { sayError } from '../components/Messages';
import { ApiError, BackendDownError, currentSignIn, SignedOutError, type SignIn } from './client';

type Saved = [QueryKey, unknown][];

export type InstantOptions<V, R> = {
  mutationFn: (vars: V) => Promise<R>;
  /** The query keys (or key prefixes) the change touches. */
  touches: QueryKey[] | ((vars: V) => QueryKey[]);
  /** Update the cache at once. */
  apply?: (qc: QueryClient, vars: V) => void;
  /** What couldn't be done, for the message: "save the deal", "move the deal". */
  what: string | ((vars: V) => string);
  onSuccess?: (result: R, vars: V) => void;
  /** Return true to handle an error yourself (the cache is still put back). */
  onError?: (error: Error, vars: V) => boolean | void;
  /**
   * The queries of a record this change deleted. They're left out of the refetch, because the
   * page that showed the record can still be on screen for a moment, and then dropped.
   */
  forget?: (vars: V) => QueryKey[];
};

/** Does `key` start with `prefix`? */
function startsWith(key: QueryKey, prefix: QueryKey): boolean {
  return prefix.every((part, i) => JSON.stringify(part) === JSON.stringify(key[i]));
}

export function failureMessage(error: Error, what: string): string {
  if (error instanceof ApiError) {
    if (error.notFound) return `Couldn't ${what}. It no longer exists.`;
    if (error.status === 422) return `Couldn't ${what}. ${error.message}`;
  }
  return `Couldn't ${what}. Check that Accountable is still running, then try again.`;
}

type Context = {
  saved: Saved;
  /** The sign-in the change started under. */
  signIn: SignIn | null;
};

/**
 * Signing out clears the cache, but a change already on its way still answers afterwards. Once
 * someone else has signed in, or nobody is, its rollback, its message and its refetch would land
 * in their session, so they're dropped. A change that never got as far as `onMutate` has nothing
 * of an earlier session to put back.
 */
function sameSignIn(context: Context | undefined): boolean {
  return context === undefined || context.signIn === currentSignIn();
}

export function useInstantMutation<V, R>(options: InstantOptions<V, R>) {
  const qc = useQueryClient();
  return useMutation<R, Error, V, Context>({
    mutationFn: options.mutationFn,
    retry: false,
    onMutate: async (vars) => {
      const signIn = currentSignIn();
      const keys = typeof options.touches === 'function' ? options.touches(vars) : options.touches;
      await Promise.all(keys.map((queryKey) => qc.cancelQueries({ queryKey })));
      const saved: Saved = keys.flatMap((queryKey) => qc.getQueriesData({ queryKey }));
      options.apply?.(qc, vars);
      return { saved, signIn };
    },
    onError: (error, vars, context) => {
      if (!sameSignIn(context)) return;
      context?.saved.forEach(([key, data]) => qc.setQueryData(key, data));
      if (options.onError?.(error, vars)) return;
      // When the backend has stopped, the full-page notice says so. When the session has ended,
      // the sign-in screen does (SI5), with no second message.
      if (error instanceof BackendDownError || error instanceof SignedOutError) return;
      const what = typeof options.what === 'function' ? options.what(vars) : options.what;
      sayError(failureMessage(error, what));
    },
    onSuccess: (result, vars, context) => {
      if (sameSignIn(context)) options.onSuccess?.(result, vars);
    },
    onSettled: (_result, error, vars, context) => {
      if (!sameSignIn(context)) return;
      const gone = !error && options.forget ? options.forget(vars) : [];
      // This change still counts as waiting while it settles, so 1 means it was the last.
      if (qc.isMutating() <= 1) {
        void qc.invalidateQueries({ predicate: (query) => !gone.some((key) => startsWith(query.queryKey, key)) });
      }
      gone.forEach((queryKey) => qc.removeQueries({ queryKey }));
    },
  });
}

// ------------------------------------------------------------------ cache helpers

type Paged<T> = { items: T[]; total: number };

/** Change every cached table page under `prefix`. */
export function updatePages<T>(qc: QueryClient, prefix: QueryKey, change: (page: Paged<T>) => Paged<T>) {
  qc.setQueriesData<Paged<T>>({ queryKey: prefix }, (page) =>
    page && Array.isArray(page.items) ? change(page) : page,
  );
}

/** A new record shows at the top of the current page until the table fetches again (FM8). */
export function prependToPages<T>(qc: QueryClient, prefix: QueryKey, row: T) {
  updatePages<T>(qc, prefix, (page) => ({ ...page, items: [row, ...page.items], total: page.total + 1 }));
}

export function patchInPages<T extends { id: number }>(
  qc: QueryClient,
  prefix: QueryKey,
  id: number,
  patch: Partial<T>,
) {
  updatePages<T>(qc, prefix, (page) =>
    page.items.some((r) => r.id === id)
      ? { ...page, items: page.items.map((r) => (r.id === id ? { ...r, ...patch } : r)) }
      : page,
  );
}

export function removeFromPages<T extends { id: number }>(qc: QueryClient, prefix: QueryKey, id: number) {
  updatePages<T>(qc, prefix, (page) =>
    page.items.some((r) => r.id === id)
      ? { ...page, items: page.items.filter((r) => r.id !== id), total: page.total - 1 }
      : page,
  );
}

/** A temporary id for a record that exists only on screen until the server replies. */
let nextTemporaryId = -1;
export function temporaryId(): number {
  return nextTemporaryId--;
}

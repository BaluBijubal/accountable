import type { ReactNode } from 'react';
import { render } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { makeQueryClient } from '../api/queryClient';
import { SessionContext, type SessionValue } from '../auth/SessionProvider';
import { TooltipProvider } from '../components/Tooltip';
import { fakeSession } from './session';

/**
 * Render a piece of the app with its query client, tooltips, a router and a session, which is
 * a signed-in fake unless the test passes its own.
 */
export function renderWithApp(ui: ReactNode, path = '/', { session = fakeSession() }: { session?: SessionValue } = {}) {
  const client = makeQueryClient();
  const router = createMemoryRouter([{ path: '*', element: ui }], { initialEntries: [path] });
  const result = render(
    <QueryClientProvider client={client}>
      <SessionContext.Provider value={session}>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </SessionContext.Provider>
    </QueryClientProvider>,
  );
  return { ...result, client, router, session };
}

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { makeQueryClient } from './api/queryClient';
import { TooltipProvider } from './components/Tooltip';
import { fakeApi } from './test/fakeApi';

describe('App (SH1, SH2)', () => {
  it('opens on the Dashboard, and each section has its own address', async () => {
    const user = userEvent.setup();
    // No backend: every request gets a 404, so the screens show their headings and empty states.
    fakeApi({});
    render(
      <QueryClientProvider client={makeQueryClient()}>
        <TooltipProvider>
          <App />
        </TooltipProvider>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');

    await user.click(screen.getByRole('link', { name: 'Contacts' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Contacts' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/contacts');
  });
});

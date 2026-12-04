import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderWithApp } from '../test/render';
import { PageNotFound } from './PageNotFound';

describe('an unknown address (SH4)', () => {
  it('says the page was not found, with a link to the Dashboard', async () => {
    const user = userEvent.setup({ delay: null });
    const { router } = renderWithApp(<PageNotFound />, '/nowhere');

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByText("There's nothing at this address.")).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Go to the Dashboard' }));
    expect(router.state.location.pathname).toBe('/');
  });
});

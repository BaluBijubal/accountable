import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderWithApp } from '../test/render';
import { RecordMissing } from './RecordMissing';

describe('RecordMissing (SH4)', () => {
  it('says the deal no longer exists, with a link back to Deals', async () => {
    const user = userEvent.setup({ delay: null });
    const { router } = renderWithApp(<RecordMissing kind="deal" />, '/deals/404');
    expect(screen.getByRole('heading', { name: 'This deal no longer exists' })).toBeInTheDocument();
    expect(screen.getByText('It may have been deleted.')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Go to Deals' }));
    expect(router.state.location.pathname).toBe('/deals');
  });

  it.each([
    ['organization', 'This organization no longer exists', 'Go to Organizations', '/organizations'],
    ['contact', 'This contact no longer exists', 'Go to Contacts', '/contacts'],
  ] as const)('names a missing %s and links to its section', (kind, title, link, to) => {
    renderWithApp(<RecordMissing kind={kind} />);
    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: link })).toHaveAttribute('href', to);
  });
});

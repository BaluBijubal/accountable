import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Me } from '../api/types';
import { fakeApi, reply } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { fakeSession } from '../test/session';
import { UserMenu } from './UserMenu';

const ROBIN: Me = { name: 'Robin Voss', email: 'robin@example.com' };
const SAM: Me = { name: 'sam@example.com', email: 'sam@example.com' };

function renderMenu(me: Me = ROBIN) {
  fakeApi({ 'GET /api/me': me });
  const session = fakeSession();
  renderWithApp(<UserMenu />, '/', { session });
  return { user: userEvent.setup({ delay: null }), session };
}

const button = (name = 'Robin Voss') => screen.findByRole('button', { name });

async function openMenu(user: ReturnType<typeof userEvent.setup>, name?: string) {
  await user.click(await button(name));
  return screen.getByRole('menu');
}

const theme = (menu: HTMLElement, name: string) => within(menu).getByRole('menuitemradio', { name });

describe('the menu (SH10)', () => {
  it("keeps Sign out when the backend can't say who you are, and shows your initials once it can (SI4)", async () => {
    let up = false;
    fakeApi({
      'GET /api/me': () =>
        up ? ROBIN : reply(503, { detail: "Accountable can't reach its database. Try again in a minute." }),
    });
    const session = fakeSession();
    const { client } = renderWithApp(<UserMenu />, '/', { session });
    const user = userEvent.setup({ delay: null });
    const menu = await openMenu(user, 'Your account');
    expect(within(menu).queryByText('robin@example.com')).not.toBeInTheDocument();
    await user.click(within(menu).getByRole('menuitem', { name: 'Sign out' }));
    expect(session.signOut).toHaveBeenCalledTimes(1);

    up = true;
    await act(() => client.invalidateQueries({ queryKey: ['me'] }));
    expect(await button()).toHaveTextContent(/^RV$/);
  });

  it('shows your initials on a button named after you, with your name as its tooltip', async () => {
    const { user } = renderMenu();
    expect(await button()).toHaveTextContent(/^RV$/);
    await user.hover(await button());
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Robin Voss');
  });

  it('shows your name and email', async () => {
    const { user } = renderMenu();
    const menu = await openMenu(user);
    expect(within(menu).getByText('Robin Voss')).toBeInTheDocument();
    expect(within(menu).getByText('robin@example.com')).toBeInTheDocument();
  });

  it('shows the email once for a person with no display name, and its first letter as initials', async () => {
    const { user } = renderMenu(SAM);
    expect(await button('sam@example.com')).toHaveTextContent(/^S$/);
    const menu = await openMenu(user, 'sam@example.com');
    expect(within(menu).getAllByText('sam@example.com')).toHaveLength(1);
  });

  it('ticks System in a new browser, and switches at once to the theme chosen, staying open', async () => {
    const { user } = renderMenu();
    const menu = await openMenu(user);
    expect(theme(menu, 'System')).toHaveAttribute('aria-checked', 'true');
    expect(theme(menu, 'Light')).toHaveAttribute('aria-checked', 'false');
    await user.click(theme(menu, 'Dark'));
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem('accountable-theme')).toBe('dark');
    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(theme(menu, 'Dark')).toHaveAttribute('aria-checked', 'true');
    expect(theme(menu, 'System')).toHaveAttribute('aria-checked', 'false');
    await user.click(theme(menu, 'Light'));
    expect(document.documentElement).not.toHaveAttribute('data-theme');
    expect(within(menu).getByRole('group', { name: 'Theme' })).toBeInTheDocument();
  });

  it('works with the keyboard', async () => {
    const { user } = renderMenu();
    (await button()).focus();
    await user.keyboard('{Enter}');
    const menu = screen.getByRole('menu');
    // The menu opens with Light, its first choice, under the keys. Radix moves on to the next one
    // in a timer, which a person's next key never beats, so the keys go one at a time.
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{Enter}');
    expect(theme(menu, 'Dark')).toHaveAttribute('aria-checked', 'true');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(await button()).toHaveFocus();
  });

  it('signs out', async () => {
    const { user, session } = renderMenu();
    const menu = await openMenu(user);
    await user.click(within(menu).getByRole('menuitem', { name: 'Sign out' }));
    expect(session.signOut).toHaveBeenCalledTimes(1);
  });
});

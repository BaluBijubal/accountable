import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithApp } from '../test/render';
import { fakeSession } from '../test/session';
import type { SignInResult } from './session';
import { SESSION_ENDED } from './SessionProvider';
import { SignIn, UNREACHABLE, WRONG } from './SignIn';

/** The sign-in screen, signed out, with a sign-in that answers `result`. */
function renderSignIn(result: SignInResult | Promise<SignInResult> = 'ok', more = {}) {
  const signIn = vi.fn(async () => result);
  const session = fakeSession({ status: 'signed-out', signIn, ...more });
  renderWithApp(<SignIn />, '/', { session });
  return { user: userEvent.setup({ delay: null }), signIn };
}

const email = () => screen.getByLabelText('Email');
const password = () => screen.getByLabelText('Password');
const signInButton = () => screen.getByRole('button', { name: /^Sign(ing)? in$/ });

async function fillIn(user: ReturnType<typeof userEvent.setup>, typedEmail: string, typedPassword: string) {
  if (typedEmail) await user.type(email(), typedEmail);
  if (typedPassword) await user.type(password(), typedPassword);
  await user.click(signInButton());
}

describe('the sign-in screen (SI2, SI3)', () => {
  it('asks for an email and a password, with no sign-up or reset', () => {
    renderSignIn();
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByText('Accountable')).toBeInTheDocument();
    expect(email()).toHaveValue('');
    expect(password()).toHaveAttribute('type', 'password');
    expect(screen.getByText('No account? Ask whoever runs Accountable to add you.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('says what is missing beside each field, and asks nothing', async () => {
    const { user, signIn } = renderSignIn();
    await user.click(signInButton());
    expect(email()).toHaveAccessibleDescription('Enter your email');
    expect(password()).toHaveAccessibleDescription('Enter your password');
    expect(signIn).not.toHaveBeenCalled();

    await user.type(email(), '   ');
    await user.type(password(), 'secret');
    await user.click(signInButton());
    expect(email()).toHaveAccessibleDescription('Enter your email');
    expect(password()).not.toHaveAccessibleDescription();
  });

  it('signs in with the email and password typed', async () => {
    const { user, signIn } = renderSignIn('ok');
    await fillIn(user, 'maya@example.com', 'secret');
    expect(signIn).toHaveBeenCalledWith('maya@example.com', 'secret');
  });

  it("says a wrong email or password don't match, and keeps the email", async () => {
    const { user } = renderSignIn('wrong');
    await fillIn(user, 'maya@example.com', 'wrong');
    expect(await screen.findByRole('alert')).toHaveTextContent(WRONG);
    expect(WRONG).toBe("That email and password don't match.");
    expect(email()).toHaveValue('maya@example.com');
    expect(password()).toHaveValue('');
    expect(password()).toHaveFocus();
  });

  it("says when the sign-in service can't be reached", async () => {
    const { user } = renderSignIn('unreachable');
    await fillIn(user, 'maya@example.com', 'secret');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't reach the sign-in service. Check your internet connection, then try again.",
    );
    expect(UNREACHABLE).toContain('sign-in service');
    expect(signInButton()).toBeEnabled();
  });

  it('reads "Signing in" and can\'t be pressed again while it checks', async () => {
    let answer!: (result: SignInResult) => void;
    const { user, signIn } = renderSignIn(new Promise<SignInResult>((resolve) => (answer = resolve)));
    await fillIn(user, 'maya@example.com', 'secret');
    expect(signInButton()).toHaveTextContent('Signing in');
    expect(signInButton()).toBeDisabled();
    await user.keyboard('{Enter}');
    expect(signIn).toHaveBeenCalledTimes(1);
    answer('wrong');
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('shows why the session ended until the person tries again (SI5)', async () => {
    const { user } = renderSignIn('ok', { message: SESSION_ENDED });
    expect(screen.getByRole('alert')).toHaveTextContent('Your session has ended. Sign in again.');
    await fillIn(user, 'maya@example.com', 'secret');
    expect(screen.queryByText(SESSION_ENDED)).not.toBeInTheDocument();
  });

  it('starts filled in with a stand-in person in local mode, so one click signs in (SI6)', async () => {
    const { user, signIn } = renderSignIn('ok', { prefill: { email: 'robin@example.com', password: 'stand-in' } });
    expect(email()).toHaveValue('robin@example.com');
    expect(password()).toHaveValue('stand-in');
    await user.click(signInButton());
    expect(signIn).toHaveBeenCalledWith('robin@example.com', 'stand-in');
  });
});

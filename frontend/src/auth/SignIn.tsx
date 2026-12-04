import { useRef, useState, type FormEvent } from 'react';
import { Button } from '../components/Button';
import { Mark } from '../components/Mark';
import { described, Field, formStyles } from '../forms/Field';
import { useSession } from './SessionProvider';
import s from './SignIn.module.css';

export const WRONG = "That email and password don't match.";
export const UNREACHABLE = "Couldn't reach the sign-in service. Check your internet connection, then try again.";

type Missing = { email?: string; password?: string };

/**
 * The sign-in screen (SI2, SI3, SI6), shown in place of Accountable while there's no session.
 * In local mode it starts filled in with a stand-in person, so Sign in works with one click.
 */
export function SignIn() {
  const { signIn, message, prefill } = useSession();
  const [email, setEmail] = useState(prefill?.email ?? '');
  const [password, setPassword] = useState(prefill?.password ?? '');
  const [missing, setMissing] = useState<Missing>({});
  // SI5's message shows until the person tries again.
  const [problem, setProblem] = useState<string | null>(message);
  const [busy, setBusy] = useState(false);
  const passwordInput = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found: Missing = {
      email: email.trim() ? undefined : 'Enter your email',
      password: password ? undefined : 'Enter your password',
    };
    setMissing(found);
    setProblem(null);
    if (found.email || found.password) return;
    setBusy(true);
    const result = await signIn(email, password);
    // Signed in, the app takes this screen's place.
    if (result === 'ok') return;
    setBusy(false);
    if (result === 'wrong') {
      setProblem(WRONG);
      setPassword('');
      passwordInput.current?.focus();
    } else {
      setProblem(UNREACHABLE);
    }
  }

  return (
    <main className={s.page}>
      <div className={s.panel}>
        <div className={s.brand}>
          <Mark />
          <span>Accountable</span>
        </div>
        <h1 className={s.title}>Sign in</h1>
        <form className={s.form} onSubmit={submit} noValidate>
          <Field label="Email" htmlFor="sign-in-email" error={missing.email}>
            <input
              {...described('sign-in-email', missing.email)}
              className={formStyles.input}
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Password" htmlFor="sign-in-password" error={missing.password}>
            <input
              {...described('sign-in-password', missing.password)}
              ref={passwordInput}
              className={formStyles.input}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {problem && (
            <p className={s.problem} role="alert">
              {problem}
            </p>
          )}
          <Button type="submit" variant="primary" className={s.submit} disabled={busy}>
            {busy ? 'Signing in' : 'Sign in'}
          </Button>
        </form>
        <p className={s.note}>No account? Ask whoever runs Accountable to add you.</p>
      </div>
    </main>
  );
}

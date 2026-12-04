# Spec: Sign-in and people

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Requirements

### Signing in

- **SI1.** Signed out, every address shows the sign-in screen in place of Accountable, and every API route refuses with 401, except `/api/health` and `/api/config`, which hold no data. Signing in shows the page at the address you asked for.
- **SI2.** The sign-in screen asks for an email and a password, and Sign in checks them with Supabase.
  - A missing field says what's needed beside it: "Enter your email" or "Enter your password".
  - A wrong email or password says "That email and password don't match." The email stays filled in.
  - If Supabase can't be reached, it says "Couldn't reach the sign-in service. Check your internet connection, then try again."
  - While it checks, the button reads "Signing in" and can't be pressed again.
- **SI3.** There's no sign-up page and no password reset. Under the form, a line says "No account? Ask whoever runs Accountable to add you." People are added in Supabase's dashboard (RN11).
- **SI4.** You stay signed in through refreshes and browser restarts until you sign out. Sign out, in the menu (SH10), shows the sign-in screen at once and drops all of Accountable's data the browser kept, so the next person to sign in on that browser sees none of it. Other open tabs of Accountable sign out too.
  - Signing out works even when Supabase doesn't answer, or the browser's storage is full, and the menu offers it even when the backend can't say who you are.
  - A request or a save still on its way when you sign out touches nothing of the next session: a 401 that answers it doesn't sign the next person out, and a failed save puts nothing back and says nothing.
  - If Accountable opens with a session from an earlier visit whose token has run out, and Supabase doesn't answer to renew it, the page says "Accountable can't reach its sign-in service" in place of the sign-in screen, since you're still signed in, and carries on by itself once Supabase answers (concern 20).
- **SI5.** If a session ends some other way, such as a person removed in Supabase whose token has run out (concern 24), Supabase refuses to renew the token or the next request is refused. Accountable shows the sign-in screen with "Your session has ended. Sign in again." A change that was being saved is lost, as with any failed save (SH6).
- **SI6.** In local mode the sign-in is a stand-in that never reaches Supabase:
  - The screen looks the same, and starts filled in with a stand-in person's email and password, so Sign in works with one click.
  - It checks no password, and any email signs in. Two stand-in emails come with display names, and any other email signs in as a person without one, so both kinds of name can be seen (PE1).
  - It works only in local mode, which only this computer can reach (RN1). The built app doesn't contain it, and outside local mode the backend refuses its tokens (concern 26).

### People

- **PE1.** A person's name is the display name in their Supabase user metadata, set when they're added, such as "Maya Chen". Without one, Accountable shows their email. If it changes in Supabase, every record shows the new name from the next time they open Accountable.
- **PE2.** Each organization, contact, deal and activity records who added it and who last changed it: whoever was signed in when the change was saved. Everything a change does counts as that person's, such as a drag on the board, a win that makes the main contact a customer, and the automatic entries it writes. Links cleared because a record was deleted (DE4) don't count as a change.
- **PE3.** A record's page shows who added it and who last changed it (RP5). Timelines and Recent activity show who added each entry (AC2, DB6). The sample data has no person behind it, so it shows "Sample data" where a name would be (SD8). A person's name stays on what they added after they're removed from Supabase.

## Design

### Backend

- **The mode:** `config.py` reads `ACCOUNTABLE_MODE`. Set to `local`, as `npm run dev` and the tests set it, the backend uses SQLite and the stand-in sign-in, and never reads Supabase's settings. Without it, it's the built app: it needs `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in its environment, and won't start without them, naming the one that's missing (RN8).
- **The token check** (`auth.py`) is a FastAPI dependency on every router but health and config.
  - It reads the token from `Authorization: Bearer …`. If it's missing, malformed, expired or wrongly signed, the request gets 401 `{"detail": "Sign in to continue"}`.
  - In the built app the token is Supabase's access token, a JWT. Its signature is checked against the project's public signing keys, fetched from `{SUPABASE_URL}/auth/v1/.well-known/jwks.json` and kept in memory for 5 minutes (`KEYS_LIFESPAN`), so a key revoked in Supabase stops being trusted within 5 minutes. They're fetched again sooner when a token names a key that isn't there, but no more than once in 30 seconds (`KEYS_COOLDOWN`), so tokens naming made-up keys can't make the backend ask Supabase on every request. Its expiry, its audience (`authenticated`) and its issuer (`{SUPABASE_URL}/auth/v1`) are checked too, allowing 30 seconds either way between Supabase's clock and the backend's. The person is its subject (`sub`), with its `email` and `user_metadata.display_name`.
  - If the keys can't be fetched, the request gets 503 `{"detail": "Accountable can't reach its sign-in service. Try again in a minute."}`, not a 401, so a moment's trouble at Supabase doesn't sign anyone out (concern 20).
  - In local mode the stand-in's token is `local:` followed by the email, and the person's id is the token itself. The two stand-in people's display names are in `auth.py`.
  - The person only ever comes from the token. No request schema has a field for who added or changed a record.
- **People:** the `people` table keeps each person's id, display name and email, so records can show names without asking Supabase. `GET /api/me`, which the frontend calls when it opens, writes them if they're new or have changed. So does every change, inside its own transaction, before it records the person.
- **Who added it:** every insert sets `created_by` and `updated_by` to the person, and every update that sets `updated_at` sets `updated_by` too, in the routers and in `rules.py` alike. Replies name the person in `added_by` and `changed_by`: the display name, or the email without one, or null for the sample data. A record's page reads the record and both names in one query (`auth.with_who`), so a record deleted while its page is read shows as it was read, or as not found, and never fails with a 500.

### Frontend

- **The session** (`src/auth/`) is one interface with two kinds behind it.
  - The built app's uses Supabase's JavaScript client, for Auth only. It gets the project's address and publishable key from `GET /api/config`, signs in with the email and password, keeps the session in local storage and renews the token before it runs out.
  - As Accountable opens, it renews the token kept from the last visit, so the token carries the person's name as it is in Supabase now, and `GET /api/me` writes it (PE1). Requests wait up to 5 seconds for that (`RENEWAL_WAIT`), then go with the kept token.
  - If renewing it fails because Supabase can't be reached, Supabase's client keeps the session to try again, and the request fails with the 503's message rather than signing out. If that happens as Accountable opens, Supabase's client reports no session, so the session asks it again every 3 seconds, and says it's `unreachable` until Supabase answers (concern 20).
  - If Supabase refuses to renew it, the client ends the session itself, and the sign-in screen shows SI5's message.
  - Signing out writes `accountable-signed-out` to local storage, and signing in clears it, so every tab can tell a person signing out, which shows no message, from Supabase's client ending the session. The tab that signs out remembers it in memory too, in case local storage refuses the write, then ends the session with Supabase's client whether or not Supabase answers.
  - Its tests run Supabase's own client, with only the network beneath it faked (`src/test/fakeSupabase.ts`).
  - The stand-in sits inside `import.meta.env.DEV`, so Vite's dev server has it and the build leaves it out. It keeps the email in local storage under `accountable-local-session`, and `vite.config.ts` fails any build in which a file still holds that key.
- **Every request** carries the token (`api/client.ts`). A 401 becomes `SignedOutError`, which ends the session and shows the sign-in screen with SI5's message.
  - Each sign-in is started with `startSignIn`, and a request keeps the sign-in it went out under. A 401 ends that sign-in only, so one that answers after the person has signed out and the next has signed in is ignored.
  - A change keeps the sign-in it started under too (`api/mutations.ts`). If it answers under another, or none, its rollback, its message and its refetch are dropped.
- **The app** shows the sign-in screen until there's a session, keeping the address. While the session is `unreachable`, a notice covers the page in its place (`SignInServiceDown` in `components/BackendDown.tsx`). Once there's a session, it loads `GET /api/me` for the menu and shows the shell.
- **Sign out** ends the session and clears TanStack Query's cache. Other tabs follow the session in local storage, so they sign in and out too.

### Screens

- **Sign in:** on the page background, with no rail and no top bar. A panel 400px wide sits in the middle of the page, with the mark and "Accountable" at the top, then "Sign in" as its title, Email, Password and a full-width Sea Green Sign in button. SI3's line sits under the button in `--ink-muted`. Messages about the email or password sit beside their fields, and the others above the button in `--alert-text`.
- **Who added it:** on a record's page, the details end with two rows, Added and Last changed, each a name and a date: "Maya Chen · Dec 1, 2026". In a timeline or Recent activity, the name follows the time: "Dec 1, 2026 at 3:20 PM · Maya Chen". The name is in `--ink-muted`, like the time, and "Sample data" looks the same as a name. Instrument Sans' space is too narrow to read beside the dot, so the dot has 0.2em of room of its own on each side as well (`components/Dot.tsx`).

# Plan: sign-in, search and a user menu

This plan builds what `intent.md` asks for, as the spec now describes it: `docs/spec.md` and the area files, mainly `people.md`, `shell.md`, `running.md`, `data.md`, `security.md`, `architecture.md` and `checks.md`. The spec is the authority. This plan only adds what the spec leaves open: which files change, which part owns each, the names the parts share, the order of the work and how it's proved.

The work comes in three phases: sign-in and the database, then search, then the user menu. Each phase ends with `npm run check` passing and `docs/STATUS.md` updated.

## Files that change

The work is split into eight parts, A to H. Each file belongs to exactly one part, so each part can go to a different agent and no two agents ever edit the same file. A part may work in more than one phase: the phase is in brackets after each file. `finish` marks a file the final review changed, and `review` one changed after the finish to fix the Important findings of an independent review (`docs/INDEPENDENT_REVIEW.md`), along with the tests beside it. Where one part relies on another's file, the names it uses are fixed below, under **Gives** and **Uses**, so neither has to wait to learn them.

Three rules settle files no list names, in this order:

- If the regenerated API types break a frontend file no part lists, it goes to Part E, which adapts the screens to them.
- Otherwise, every existing frontend test file no part lists belongs to Part C.
- Every existing backend test file Part A doesn't list belongs to Part B.

A slow test is sped up by the part that owns its file.

### The stand-in people

Several parts need these, so they're fixed here. `auth.py` holds them (Part B). The sign-in screen starts filled in with the first one (Part C). The tests sign in as them (Parts A and F).

| Email | Display name | Initials |
|---|---|---|
| `robin@example.com` | Robin Voss | RV |
| `tess@example.com` | Tess Marsh | TM |
| any other email, such as `sam@example.com` | none, so the email shows | S |

No sample contact uses these names. The stand-in's token is `local:` followed by the email, and the sign-in screen's password starts as `stand-in`, which nothing checks.

### New dependencies, and the case for each

The intent allows a new dependency only if the plan makes the case for it. There are four, and no others:

| Package | Part | Why |
|---|---|---|
| `alembic` | A | The tables now live in two databases, and one of them holds the team's real data. Changing them in place, the same way on SQLite and Postgres, needs migrations (RN10, concern 14). Alembic is SQLAlchemy's own migration tool. |
| `psycopg[binary]` | A | SQLAlchemy needs a driver to reach Postgres. psycopg 3 is the maintained one, and its binary wheels install on Windows, Mac and Render's Linux with no compiler. |
| `pyjwt[crypto]` | B | It checks a token's ES256 or RS256 signature, expiry, audience and issuer, and fetches and caches Supabase's signing keys (`PyJWKClient`). Hand-written token checks are where security bugs hide. The `crypto` extra brings `cryptography`, which also makes the tests' own key pair. |
| `@supabase/supabase-js` | C | It signs in, keeps the session in local storage, renews the token before it runs out and keeps other tabs in step. Rebuilding that on Supabase Auth's raw API is the kind of hand-rolling `docs/TECH_STACK.md` rules out. It's used for Auth only: the browser never reads the database. |

### Part A: database, migrations and the mode (backend)

- `pyproject.toml`, `uv.lock` (1): add `alembic`, `psycopg[binary]` and `pyjwt[crypto]`, all three at once so Part B never edits these files. Update the description, which still says "runs on your own computer".
- `backend/accountable/config.py` (1): the mode and the built app's settings. `db_path()` becomes `local_db_path()`.
- `backend/accountable/db.py` (1): the `people` table and `created_by` and `updated_by` on the four tables, as in [Data model](../../specs/data.md#data-model). An engine for either database. SQLite's `lower()` replaced by Python's (concern 15), and Postgres's write lock. `create_tables` goes, since the migrations replace it.
- `backend/accountable/migrations/__init__.py` (1, new, review): `upgrade(engine, fill)`, which runs the migrations. An independent review found that two starts at once could both find no tables, and the second could then reset the sample data over what people had added since the first. Now `upgrade` decides whether the database is new again under the write lock, and fills a new one in the same transaction (see Gives).
- `backend/accountable/migrations/env.py` (1, new): Alembic's environment. It runs on the connection `upgrade` gives it, or offline to render Postgres SQL. It uses batch mode on SQLite, which can't alter a table in place.
- `backend/accountable/migrations/versions/0001_tables.py` (1, new): the four tables exactly as the MVP made them, so a database made before migrations matches it.
- `backend/accountable/migrations/versions/0002_people.py` (1, new): `people`, and `created_by` and `updated_by` on each table.
- `backend/accountable/migrations/versions/0003_row_level_security.py` (finish, new): row level security on every table, on Postgres only, so Supabase's Data API finds nothing with the public key (concern 29). The final review found the tables open to it. `test_migrations.py` checks every table in the Postgres SQL.
- `backend/accountable/app.py` (1): the lifespan reads the mode and settings, then runs the migrations and loads the sample data into a new database. It also holds the host check, the 503 for an unreachable database and serving the built frontend. It includes the routers through `include_routers` (Part B). The API's description stops saying "runs on your own computer".
- `backend/accountable/seed.py` (1): `npm run seed` always uses the local file and never `DATABASE_URL` (RN4). It runs the migrations before a reset, and the reset clears `people` too. `fill(conn)`, which also fills Supabase on the built app's first start, inserts the sample data in the caller's transaction, leaves `created_by` and `updated_by` empty on the sample rows (SD8) and calls `reset_id_sequences` after inserting. `load(engine)` deletes every row, then calls `fill`, in one transaction. After the independent review, the app's start passes `fill` to `upgrade` rather than calling `load` after it.
- `backend/tests/conftest.py` (1): local mode, no Supabase settings, a migrated template database, the stand-in's token and the one-second limit (see Gives).
- `backend/tests/test_config.py` (1, new), `test_migrations.py` (1, new), `test_app.py` (1, new).
- `backend/tests/test_db.py`, `test_seed.py`, `test_persistence.py` (1): moved onto the migrations. `test_health.py` needed no change: it only asks `/api/health`, which needs no token. In `test_seed.py`, the large data set's test is cut to under a second (it takes 1.61s today) by checking the generated counts without writing them. `08-speed` still loads the large set for real.

**Gives:**

- `config.is_local() -> bool`, true when `ACCOUNTABLE_MODE` is `local`.
- `config.settings() -> Settings`, which holds `database_url`, `supabase_url` and `supabase_publishable_key`. It raises `MissingSetting`, whose message names the first missing variable. Only the lifespan calls it, never `create_app()` itself, so importing `accountable.app` (as `openapi.py` and the tests do) needs no settings.
- `config.allowed_hosts() -> list[str]`: `127.0.0.1` and `localhost`, plus `RENDER_EXTERNAL_HOSTNAME`, which Render sets, outside local mode.
- `db.make_engine(target: Path | str) -> Engine`: a SQLite file path, or a Postgres URL. A `postgres://` or `postgresql://` URL is turned into `postgresql+psycopg://`, with `pool_pre_ping` on.
- `db.transaction(engine, write)`, unchanged for callers. On Postgres, a write first takes `pg_advisory_xact_lock(WRITE_LOCK_KEY)`.
- `db.reset_id_sequences(conn)`: does nothing on SQLite. On Postgres it moves each table's id sequence past the largest id.
- `migrations.upgrade(engine, fill=None) -> bool`: true if the database had no tables. A database with the MVP's tables but no `alembic_version` is first stamped at `0001`. On SQLite, foreign keys are off while it runs and `PRAGMA foreign_key_check` must pass after. When the database is already at the newest migration, it returns at once. Otherwise it reads the database's state again under the write lock, so a start that waited for another's finds the tables made and returns false. When there were no tables, it calls `fill(connection)` before the migrations commit, so a database never has the tables without their first rows.
- `create_app(db_path: Path | str | None = None)`: a path is a SQLite file. With none, the database comes from the mode. The lifespan sets `app.state.engine`, `app.state.local` and `app.state.settings` (None in local mode).
- In `conftest.py`, every test runs with `ACCOUNTABLE_MODE=local` and with `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` removed from its environment, so a shell that exported them changes nothing. `client` sends `Authorization: Bearer local:robin@example.com`. `bearer(email) -> dict[str, str]` gives the header for another stand-in. `engine` copies a template database that's migrated once per session, rather than migrating each test's. A hook fails any test whose call takes a second or more, unless `CI` is set.

**Uses:** `routers.include_routers(app, responses)` (Part B).

### Part B: sign-in, people, who added it and search (backend API)

- `backend/accountable/auth.py` (1, new, finish): the token check, the stand-in people and the `people` table's writes. At the finish, after the final review, it allows 30 seconds of difference between Supabase's clock and the backend's, and answers 503 rather than 401 when Supabase's keys can't be fetched. After the finish, a later review found that tokens naming made-up keys could make it fetch the keys on every request. PyJWT 2.15's own 30-second wait between such fetches already prevented that, so `KEYS_COOLDOWN` now sets the wait explicitly, and `test_auth.py` fakes the network rather than PyJWT's fetch, so the wait is tested. An independent review then found that PyJWT's cache of single keys (`cache_keys`) kept trusting a key Supabase had revoked, since a token naming it never asked for the keys again. That cache is gone, and the key set is kept for 5 minutes (`KEYS_LIFESPAN`). The same review found that a record deleted while its page was read made the page a 500, because the names were read in a second query. `who()` became `with_who(query, table)`, which adds the two names to the record's own query, and `who_of(row)`.
- `backend/accountable/routers/__init__.py` (1, 2): `include_routers`, and the dependencies below. Phase 2 adds the search router to it.
- `backend/accountable/routers/session.py` (1, new, review): `GET /api/config` with no token, and `GET /api/me`. After the independent review, the config also gives `utc_offset`, the minutes the team's clock is ahead of UTC (concern 23).
- `backend/accountable/clock.py` (review): `utc_offset()` and `team_time(moment)`. An independent review found that an activity's When, sent from a browser in another time zone, was stored as the browser's time rather than the team's. `routers/activities.py` now stores any time sent with an offset as the team's time it names, through `team_time`.
- `backend/accountable/app.py` (review): outside local mode, FastAPI's `/docs`, `/redoc` and `/openapi.json` are turned off. An independent review found them served by the built app.
- `backend/accountable/routers/organizations.py`, `contacts.py`, `deals.py`, `activities.py` (1): every write records the person. Each record read on its own names who added it and who last changed it. `GET /api/deals/{id}` now replies with `DealDetail`. After the independent review, the detail routes read the record and its names in one query through `find_organization`, `find_contact` and `find_deal`, which answer 404 when there's no such record.
- `backend/accountable/rules.py` (1): every function that inserts, or updates `updated_at`, takes a keyword `by: str` and sets `created_by` and `updated_by` from it. That covers automatic entries, the contact made a customer, moves and stage changes. Renumbering positions sets no `updated_at`, so it records no one.
- `backend/accountable/timeline.py`, `dashboard.py` (1): each entry's `added_by`.
- `backend/accountable/search.py` (2, new), `backend/accountable/routers/search.py` (2, new): the top bar's search (SH9).
- `backend/accountable/schemas.py` (1, 2): the replies below.
- `frontend/openapi.json`, `frontend/src/api/schema.d.ts` (1, 2): regenerated with `npm run types`, never edited by hand.
- `frontend/src/api/types.ts` (1, 2): short names for the new schemas.
- `backend/tests/test_auth.py`, `test_people.py`, `test_who_added.py`, `test_signed_in_routes.py` (1, new), `test_search.py` (2, new).
- The existing tests that call a rule directly pass `by=`, and `test_validation.py` covers the 401's shape (1). For them, Part B adds `as_robin(conn)` to Part A's `conftest.py`: it puts Robin in `people`, which the new foreign keys need, and returns his id.
- `test_signed_in_routes.py` finds the routes in the app's own OpenAPI description, not `app.routes`: FastAPI 0.165 keeps an included router as one nested object there, so walking `app.routes` finds none of the API.

**Gives:**

- `auth.Person(id, email, display_name)`. `auth.STAND_INS` maps each stand-in's email to their display name.
- `auth.current_person(request) -> Person`. It reads `Authorization: Bearer …` and otherwise answers 401 `{"detail": "Sign in to continue"}`. In local mode it takes a `local:` token. In the built app it checks Supabase's JWT: the algorithm (ES256 or RS256), the signature against the keys at `{SUPABASE_URL}/auth/v1/.well-known/jwks.json` (a `PyJWKClient` kept on `app.state`, which keeps the key set for 5 minutes and fetches again for an unknown key), the expiry, audience `authenticated` and issuer `{SUPABASE_URL}/auth/v1`.
- `auth.remember(conn, person)`: adds the person to `people`, or updates their name and email if either changed.
- `auth.name_of(people_alias)`: the display name, or the email without one, for a query.
- `routers.include_routers(app, responses)`: health and `session.open_router` with no token, and every other router with `Depends(current_person)`.
- `routers.SignedIn`: the person, as an endpoint parameter.
- `routers.By`: the person's id, after `remember` has run in the request's own transaction. Every endpoint that adds or changes a record takes it. A delete doesn't, since it records no one: the links it clears don't count as a change (PE2, DE4).
- `routers.WriteConn`: a connection that takes the write lock even on a GET. `/api/me` uses it, because it can write.
- The replies: `AppConfig {supabase_url, supabase_publishable_key}` (null in local mode) and `Me {name, email}`, where name falls back to the email. `added_by` and `changed_by` (string or null) go on `OrganizationDetail`, `ContactDetail` and the new `DealDetail`, and `added_by` goes on `Activity` and `RecentActivity`. In phase 2, `SearchResults {organizations, contacts, deals}` holds lists of `OrganizationHit {id, name, industry}`, `ContactHit {id, name, organization_name}` and `DealHit {id, name, organization_name, stage}`.
- In `types.ts`: `AppConfig`, `Me`, `DealDetail`, `SearchResults`, `OrganizationHit`, `ContactHit` and `DealHit`.

**Uses:** Part A's `people` table, its columns and `conftest.py`'s `bearer`.

### Part C: the session and the sign-in screen (frontend)

- `frontend/package.json`, `package-lock.json` (1): `@supabase/supabase-js`.
- `frontend/vite.config.ts` (1, 2): Supabase's client in `optimizeDeps`. A Vitest `testTimeout` of 1,000ms, or 5,000ms where `CI` is set. A small plugin that fails a production build if any file in it contains `accountable-local-session`, so the stand-in can't reach the build unnoticed. In phase 2, Vitest's workers went from half the cores to 30%: with other programs open, half of this computer's 20 cores pushed the dashboard's first tests over a second, and fewer workers made the whole run faster too.
- `frontend/src/auth/session.ts` (1, new, after the finish): the one interface both kinds of session share. After the finish, its listener also hears whether a session ended without the person signing out. After the independent review, the listener hears a `SessionState`, `signed-in`, `signed-out`, `ended` or `unreachable`, and `SessionStatus` has `unreachable` too.
- `frontend/src/auth/localSession.ts` (1, new): the stand-in. It keeps the email under `accountable-local-session` and follows other tabs through the `storage` event. It's imported only inside `import.meta.env.DEV`.
- `frontend/src/auth/supabaseSession.ts` (1, new, finish): the built app's session. It's built around an auth client passed in, so the tests can pass a stand-in for Supabase's. At the finish, after the final review, a token Supabase couldn't renew for want of a connection fails the request with a message, rather than giving no token and so signing out. After the finish, a later review found that a renewal Supabase refused, as for a person removed there, failed the same way, and the sign-in screen came without SI5's message. Now only a renewal with no answer fails the request. When Supabase's client ends the session itself, listeners are told that it ended, even a listener that comes later. A local storage marker, `accountable-signed-out`, tells that apart from the person signing out in any tab. An independent review then found four more things. A failed write of the marker, as with full storage, left the browser signed in, so the marker is now best-effort and the tab remembers its own sign-out in memory. A changed name waited for the next renewal, up to an hour, so the token kept from the last visit is renewed as Accountable opens, and requests wait up to 5 seconds for it. A token that ran out with Supabase out of reach as Accountable opened showed the password form, so the session asks again every 3 seconds and says it is `unreachable` meanwhile. And its tests used a stand-in for Supabase's client, so they now run Supabase's own over a faked network: `supabaseAuth(url, key, network)` takes the `fetch` it talks through.
- `frontend/src/auth/SessionProvider.tsx` (1, new, after the finish): picks the kind. In the built app it loads `GET /api/config` first. It clears TanStack Query's cache on sign-out and holds SI5's message. After the finish, it also shows that message when the session tells it a session ended without the person signing out. After the independent review, it starts each sign-in with `startSignIn`, and a 401 ends only the sign-in its request went out under.
- `frontend/src/auth/SignIn.tsx`, `SignIn.module.css` (1, new): the sign-in screen (SI2, SI3, SI6, [Screens](../../specs/people.md#screens)).
- `frontend/src/api/client.ts` (1, review): the token on every request, and a 401 becomes `SignedOutError`. An independent review found that a 401 answering a request from before a sign-out could sign the next person out. `connectSession` became `startSignIn({ token, onSignedOut })`, which returns a function that ends that sign-in, and `currentSignIn()`. A request keeps the sign-in it went out under and tells its 401 to that one.
- `frontend/src/api/me.ts` (1, new, review): `useMe()`. After the independent review, it asks again every 10 seconds while it fails (`ASK_AGAIN_EVERY`).
- `frontend/src/api/teamClock.ts` (review, new): `useTeamUtcOffset()`, the team's offset from `GET /api/config` under `keys.config`, or the browser's until it arrives.
- `frontend/src/api/keys.ts` (1, review): `keys.me`, and `keys.search(q)` for Part D's phase 2. After the independent review, `keys.config` too.
- `frontend/src/api/queryClient.ts` (1): a `SignedOutError` is never retried.
- `frontend/src/api/mutations.ts` (1): a change that fails with `SignedOutError` is undone and says nothing, since the sign-in screen says why (Risk 12). No part listed this file; the 401 handling is Part C's. An independent review found that a save failing after its person signed out put their data back into the next person's cache, with a message. A change now keeps the sign-in it started under, and drops its rollback, message, `onSuccess` and refetch when it settles under another or none.
- `frontend/src/App.tsx`, `main.tsx` (1, 3): the sign-in screen until there's a session, keeping the address (SI1). In phase 3, `main.tsx` starts System following the device, so the sign-in screen follows it too. Until there's a session, `App` shows `BackendDown` itself, since the shell's isn't there yet, so the built app is never a blank page while `GET /api/config` can't be reached (SH5). After the independent review, it shows `SignInServiceDown` while the session is `unreachable`.
- `frontend/src/components/BackendDown.tsx` (1, review): the built app's words (SH5). After the independent review, the card is `Cover`, which `BackendDown` and the new `SignInServiceDown` share.
- `frontend/src/test/render.tsx` (1), `frontend/src/test/session.ts` (1, new): pieces render signed in by default.
- `frontend/src/test/fakeSupabase.ts` (review, new): Supabase Auth's side of the network, so the session's tests run Supabase's own client. It answers the password and refresh-token grants and sign-out, and can give no answer, answer every request with one status, or refuse renewals.
- Tests beside each file above, and `App.test.tsx`.

**Gives:**

- `useSession()` returns `{ status: 'loading' | 'signed-out' | 'signed-in' | 'unreachable', signIn(email, password), signOut(), message, prefill }`, where `unreachable` is added by the independent review. `signIn` resolves to `'ok'`, `'wrong'` or `'unreachable'`. `prefill` is what the sign-in screen starts filled in with: the stand-in's email and password in local mode, and nothing in the built app, which contains neither.
- `SessionProvider` takes `choose`, which makes the session (by default the stand-in under `import.meta.env.DEV`, otherwise `builtSession()`), so the tests reach the built app's path. `BackendDown` takes `local` for the same reason.
- The stand-in refuses text without an `@` as `'wrong'`, since the backend would refuse its token. Supabase's sign-out uses the `local` scope, which ends the session in this browser only, not on the person's other devices.
- `useMe()`, a query of `GET /api/me`.
- `SignedOutError`, from `api/client.ts`.
- `fakeSession()` in `src/test/session.ts`. `renderWithApp(ui, path, { session })` wraps the piece in a signed-in fake session unless told otherwise.

**Uses:** Part B's `AppConfig` and `Me` types.

### Part D: the top bar, search, menu and theme (frontend)

- `frontend/src/api/search.ts` (2, new): `useSearch(text)`. It asks `GET /api/search?q=` 200ms after the last key (`useDebounced`), only for text that isn't blank once trimmed, under `keys.search(q)`.
- `frontend/src/components/TopSearch.tsx` (2, new): a cmdk list in a Radix popover, as in SH9. Its box is a plain input inside cmdk's `Command`, since cmdk's own input always says its list is open.
- `frontend/src/components/TopBar.tsx`, `TopBar.module.css` (2, 3, new): the bar (SH8), and the search's styles too. Search comes in phase 2, and the initials in phase 3.
- `frontend/src/test/fakeApi.ts` (2): a route's answer can be a promise, so a test can hold one back, as the search's test of an older answer arriving last does.
- `frontend/src/components/Shell.tsx`, `Shell.module.css` (2, 3): the top bar above the page in phase 2. In phase 3, the rail's foot and the toggle go.
- `frontend/src/lib/initials.ts` (3, new): `initials(name, email)` (SH10).
- `frontend/src/lib/theme.ts` (3): `'light' | 'dark' | 'system'`, and System follows `prefers-color-scheme` as it changes (SH7).
- `frontend/index.html` (3): the script before the app loads handles System too.
- `frontend/src/components/UserMenu.tsx`, `UserMenu.module.css` (3, new): Radix's dropdown menu, with the theme as a radio group (SH10). It stays modal, as Radix's menus are. The initials are an image named after the person inside the button, as an avatar is, so axe's label-in-name check passes. An independent review found that when `GET /api/me` failed, as with the database out of reach, the menu and its Sign out were gone. Now lucide's `User` icon, named "Your account", takes the initials' place, and the menu holds the theme and Sign out.
- `frontend/src/components/ThemeToggle.tsx`, `ThemeToggle.test.tsx` (3): deleted.
- Tests beside each file above, and `Shell.test.tsx`.

**Uses:** `keys.search`, `useMe()`, `useSession().signOut`, `renderWithApp` (Part C), and `SearchResults` and its hits (Part B).

### Part E: who added it, on screen (frontend)

- `frontend/src/lib/format.ts` (1, review): `personName(name: string | null)`, which gives "Sample data" for null. After the independent review, `nowInput(utcOffset)` gives the time now at that offset from UTC, and `forms/ActivityForm.tsx` starts its When at the team's now.
- `frontend/src/components/AddedAndChanged.tsx` (1, new): the Added and Last changed rows, such as "Robin Voss · Dec 1, 2026" (RP5).
- `frontend/src/screens/OrganizationPage.tsx`, `ContactPage.tsx`, `DealPage.tsx` (1): the details end with those rows.
- `frontend/src/components/Timeline.tsx` (1), `frontend/src/screens/Dashboard/RecentActivity.tsx` (1): the name after the time, as in "Dec 1, 2026 at 3:20 PM · Robin Voss" (AC2, DB6).
- `frontend/src/api/deals.ts` (1): the deal's own query holds a `DealDetail`.
- `frontend/src/test/records.ts`, `frontend/src/test/dashboard.tsx` (1): the fixtures gain `added_by` and `changed_by`.
- `frontend/src/api/activities.ts` (1): an activity shows the signed-in person's name the moment it's logged, from `useMe`'s cached reply, before the server answers.
- `frontend/src/components/Timeline.module.css`, `frontend/src/screens/Dashboard/Dashboard.module.css` (1, finish): the name's style. `RecordPage.module.css` needed no change: the two rows use the details' own. At the finish, ui-check found Recent activity breaking a name between its words after a long time, so `RecentActivity.tsx` and its styles keep the name in one box, which moves under the time when there's no room beside it.
- `frontend/src/components/Dot.tsx`, `Dot.module.css` (after the finish, new): the dot between a name and its date or time, with 0.2em of room either side, used by `AddedAndChanged.tsx`, `Timeline.tsx` and `RecentActivity.tsx`. A later ui-check found the dot jammed against the time and the name, since Instrument Sans' space is only about 2.5px there. No part listed these files.
- Tests beside each file above.

**Uses:** the regenerated types (Part B).

### Part F: end-to-end tests

- `playwright.config.ts` (1): the test backend runs with `ACCOUNTABLE_MODE=local`.
- `e2e/fixtures.ts` (1, 3): an option `signedInAs`, `robin@example.com` by default. It stores the stand-in's session before each page loads, the way the theme is stored, unless set to null. It also exports the stand-in emails, `ROBIN`, `TESS` and `SAM`. In phase 3 its comment says light mode is System on Playwright's light device.
- `e2e/helpers.ts` (1): `apiClient` sends the stand-in's token, or another person's when asked. `secondBackend` and `reseed` run in local mode.
- `e2e/11-sign-in.spec.ts` (1, 3, new), `e2e/13-people.spec.ts` (1, 3, new), `e2e/12-search.spec.ts` (2, new).
- `e2e/07-screens.spec.ts`, `e2e/09-console.spec.ts` (1, 2, 3): the sign-in screen, then the search's results, then the open menu. In phase 3, `07`'s rail test hovers a second section where it hovered the toggle, and `09`'s axe scans only the open menu, as it does an open dialog: the modal menu hides the page behind it from screen readers and keeps Tab in the menu, which the test checks, so axe would count the page's links as hidden but focusable.
- `e2e/08-speed.spec.ts` (2): the top bar's search under half a second (PF1).
- `e2e/03-filters-and-links.spec.ts`, `e2e/04-pipeline.spec.ts` (2): the pickers' `getByPlaceholder('Search organizations')` gets `exact: true`, since the top bar's placeholder, "Search organizations, contacts and deals", holds it too. In phase 1, `03` also reads the organization page's figures beside their labels, and `07`'s rail test moves the pointer in steps: both failed before this change, on the date of the build.
- `e2e/10-dark-mode.spec.ts` (3): rewritten for the menu and System.

**Uses:** the words and labels the spec fixes: "Sign in", "Sign out", "Light", "Dark", "System", the search's placeholder and the initials' button named after the person.

### Part G: running and deploying

- `scripts/dev.mjs` (1, review): starts uvicorn with `ACCOUNTABLE_MODE=local`. An independent review found that an install from before this change, which has no `@supabase/supabase-js`, wasn't installed again, since `dev.mjs` installed only when nothing was. Now it installs when `package-lock.json` has changed since its last install.
- `scripts/installed.mjs`, `scripts/installed.test.mjs` (review, new): `needsInstall(root)` and `markInstalled(root)`, which keep the lock file's SHA-256 in `node_modules/.accountable-installed`. Line endings don't count, since git on Windows may check the lock file out with CRLF where npm writes LF.
- `scripts/start.mjs` (1, new): `npm start` (RN7). It installs what's missing and runs `npm run build`. Then it loads `.env` with `process.loadEnvFile()` and starts uvicorn on 127.0.0.1:8080 with no `ACCOUNTABLE_MODE`. It uses only what comes with Node.
- `package.json` (1): `start` and `build` scripts, and a description that no longer says "on your own computer".
- `render.yaml` (1, new): as in [Render](../../specs/running.md#render). Its `TZ` is the team's time zone, `Europe/London` (see Risks). Its build installs uv with pip, then runs `uv sync --locked --no-dev`, `npm ci` and `npm run build`. Its start command runs `.venv/bin/uvicorn` straight from the build's virtual environment, and `UV_PYTHON_DOWNLOADS=never` makes uv use Render's own Python, which is still there when the service starts, where a Python uv downloaded during the build might not be. Render picks that Python from `.python-version`, which says 3.12, taking 3.12's latest patch. An independent review found that `PYTHON_VERSION` was set to `3.12`, but Render needs a patch number in that variable and puts it before `.python-version`, so it's gone.
- `.env.example` (1, new): the three settings, with no values.
- `.claude/agents/ui-check.md` (1, 3): check the sign-in screen first, then sign in with one click, since the form starts filled in. From phase 3, open the menu as one more thing to check, switch the theme there, and see the sign-in screen in the other theme by signing out and in again.

### Part H: docs

- `docs/STATUS.md` (1, 2, 3): at the end of each phase. It also gets the steps for Supabase and Render (RN11, concern 25): add a person with `display_name`, turn sign-ups off, use asymmetric JWT signing keys, copy the session pooler's connection string, and deploy.
- `docs/TECH_STACK.md` (finish): Postgres on Supabase, migrations, the built app and Render.
- `docs/changes/multi-user/plan.md`, and `docs/spec.md` and `docs/specs/*.md`: corrected whenever a part reports that the build departs from them.

The other parts don't edit these files. Each reports what it changed and where it departed from the plan, and Part H writes it up.

## Order of work

Each step lists what each part does. Parts in the same step work at the same time. A step starts once the one before it has merged, and each phase ends at a gate.

### Phase 1: sign-in and the database

1. **Foundations.** These are short, and everything after builds on them.
   - A adds the backend dependencies. It writes `db.py`'s new tables and columns, SQLite's `lower()`, the Postgres engine, the write lock and `reset_id_sequences`, then the migrations, `upgrade` and `config.py`. In `conftest.py` it sets local mode, removes the settings, adds the template database and the stand-in's token, then the one-second limit, after cutting the large-seed test to under a second.
   - B adds `include_routers` with today's routers and no token check yet, so A can call it.
   - C adds Supabase's client. It measures every frontend unit test under coverage, as `npm test` runs them, and makes any that take a second or more faster. Then it turns on `testTimeout`, and adds the build guard. The slowest is 942ms today without coverage, and coverage adds to that.
   - Gate: `npm run check:quick` passes, and nothing on screen has changed.
2. **The backend and the sign-in screen.**
   - A writes `app.py`'s lifespan (mode, settings, migrations, then the sample data when new), the host check, the 503, serving the built frontend, and the seed's changes.
   - B writes `auth.py`, the session routes, the token check on every router but health and config, and `people`. It records who added and changed each record through every route and rule, and updates the schemas. It commits the regenerated types first, before the rest of its work, so C and E build on them.
   - C builds the session (both kinds), the sign-in screen, the token on every request, the 401 handling, `useMe`, the gate in `App.tsx` and the built app's words in `BackendDown`. It tests them all against `fakeApi` and a stand-in for Supabase's client.
   - G writes `dev.mjs`'s local mode, `start.mjs`, the scripts, `render.yaml`, `.env.example` and ui-check's sign-in.
3. **On screen, end to end.**
   - E shows who added each record, entry and Recent activity, and fixes the fixtures the new types break.
   - F updates the config, fixtures and helpers. It writes `11-sign-in` without Sign out, which needs the menu, and `13-people` without the initials. It adds the sign-in screen to `07-screens` and `09-console`.
4. **Gate.**
   - `npm run check` passes, both with the settings in `.env` and without them.
   - Then a person tries `npm start` against Supabase (RN7). The first start migrates Supabase and loads the sample data. Signing in works as a person added in the dashboard, and a wrong password gets its message. A new organization saves straight after the first seed, which proves the id sequences moved. A change shows the person's name, and a restart keeps the data.
   - H updates `STATUS.md`.

### Phase 2: search

1. These three run at the same time.
   - B writes `search.py`, its route, its schemas and the regenerated types, committing the types first.
   - D writes `useSearch`, `TopSearch` and `TopBar` with the search only, and puts the top bar in the shell. Its tests use the `SearchResults` shape fixed above.
   - F writes `12-search`, the results screenshot in `07-screens`, the results in `09-console`, and the search's timing in `08-speed`.
2. **Gate.** `npm run check` passes, and H updates `STATUS.md`.

### Phase 3: the user menu

1. These two run at the same time.
   - D writes `initials`, the three-way theme in `theme.ts` and `index.html`, `UserMenu` in the top bar, and removes the rail's toggle.
   - F rewrites `10-dark-mode` for the menu and System. It adds Sign out to `11-sign-in`, the initials to `13-people`, and the open menu to `07-screens` and `09-console`.
2. **Gate.**
   - `npm run check` passes.
   - ui-check runs against `npm run dev`.
   - A person checks every screen in Chrome by eye, in both modes, with the console open. This includes the sign-in screen, the search and the menu with the keyboard, and System following the device as its setting changes.
   - H updates `STATUS.md`.

### Finish

- Part H reads every area file the change touched, `docs/spec.md` and this plan against the code, sentence by sentence, and fixes any gap in whichever side is wrong. It updates `docs/TECH_STACK.md`.
- `npm start` is tried once more against Supabase, now with the search and the menu. Sign out ends the session, and the next person to sign in sees none of the last one's data.
- The reviewer subagent reviews the branch. Its findings get fixed, then `docs/IMPROVE.md` is followed, then the branch merges.
  - Following `docs/IMPROVE.md` changed (after the finish): `backend/tests/test_openapi.py`, which pauses coverage while FastAPI builds the description; `.claude/hooks/reviewer-read-only.mjs`, which lets `sed -n` print lines, with `.claude/agents/reviewer.md` and the new `scripts/reviewer-read-only.test.mjs`; and `AGENTS.md` and `docs/REVIEW.md`, on stand-ins for libraries. `docs/IMPROVE.md` itself, `docs/TECH_STACK.md` and `scripts/test.mjs`'s opening comment changed with them.
- Render deploys `main` once CI passes. A person then checks the onrender.com address: signing in, a change showing their name, and the service waking from sleep.

## Risks

1. **Alembic can delete local data on SQLite.** In batch mode it copies a table, drops the old one and renames the copy. With foreign keys on, dropping `deals` deletes every activity logged on a deal, because of `ON DELETE CASCADE`. Defence: `upgrade` switches foreign keys off on its connection before the transaction starts (SQLite ignores the switch inside one), then runs `PRAGMA foreign_key_check`. A test migrates a database made before migrations, holding the sample data, and checks every count is unchanged, activities included.
2. **The sample data's ids would break the first add on Supabase.** The seed writes ids itself, so Postgres's id sequences stay at 1, and the next record anyone adds collides with id 1. Defence: `reset_id_sequences` runs after the seed. No automated test reaches Postgres (concern 28), so phase 1's gate adds a record straight after the first start of `npm start`.
3. **The one-second limit on unit tests.** Today the backend's large-seed test takes 1.61s. The slowest frontend test takes 942ms without coverage, and `npm test` measures coverage, which slows every test. A fresh migration for every test would add to each backend test too. Defence: Part A cuts the seed test down and copies a template database, and `upgrade` returns at once when nothing needs doing. Part C measures under coverage and speeds tests up before the limit is turned on. A limit set close to today's times would fail at random, so any test over about 700ms gets faster too, not just those over a second.
4. **The stand-in could reach the web.** It checks no password (concern 26). Defence:
   - Three guards make that impossible. The frontend imports it only inside `import.meta.env.DEV`, `vite.config.ts` fails any build that contains it, and the backend refuses `local:` tokens outside local mode.
   - Local mode also answers only requests addressed to `127.0.0.1` or `localhost`.
   - Tests cover the backend's two guards. The build guard runs on every `npm run build`, Render's included.
5. **A Supabase project on the old shared JWT secret.** Such a project's keys list is empty, so every token would get a 401. Defence: the Supabase steps in `STATUS.md` include switching to asymmetric signing keys. The backend accepts only ES256 and RS256, and phase 1's gate signs in through Supabase.
6. **`GET /api/me` writes during a GET.** A read transaction that starts writing can fail on SQLite with "database is locked". On Postgres, two first requests from one person could both try to add them. Defence: `/api/me` uses `WriteConn`, which takes the write lock up front, so its writes run one at a time like every other write.
7. **Connections dropped while Render sleeps.** Supabase's pooler closes idle connections, and Render's free plan sleeps after 15 minutes (concern 21), so the first request after waking could fail. Defence: `pool_pre_ping` on the Postgres engine. Any database error that remains becomes the 503 the spec describes, and the screen says so rather than going blank.
8. **Render's build needs Node 24 or later and uv.** Render's native Python runtime may have neither. Defence: `render.yaml` installs uv in the build command and pins Node's version with `NODE_VERSION`. If that fails on the first deploy, a Dockerfile is the fallback, and this plan and `running.md` get corrected.
9. **The team's time zone isn't decided yet.** `STATUS.md` lists it as open (concern 23), and `render.yaml` needs it. Defence: it's the one value this plan can't choose. Part G asks for it before writing `render.yaml`. Asked during the build: `Europe/London`.
10. **Tests reaching Supabase.** The settings might be exported in a shell, or Vitest might load the real client. Defence:
    - `conftest.py` removes the three settings, the built-app tests set their own, and their tokens are signed with a key pair made during the test, never one saved in the repo, which gitleaks would flag anyway.
    - The frontend's tests run Supabase's own client over the faked network in `src/test/fakeSupabase.ts`, which an independent review asked for in place of a stand-in for the client. The end-to-end tests already fail any request that leaves the computer.
11. **The parts' seams.** The regenerated types change in Part B but break fixtures in Parts C and E, and the code that uses those fixtures could break between merges. Defence: Part B commits the types first, the parts that depend on them build on top, and a step merges only when its gate passes with all of its parts in.
12. **Inputs no requirement names, which a person will still try.** Each of these gets a test in the part that owns the code:
    - Search text that's only spaces asks nothing and shows nothing.
    - `%` and `_` match literally.
    - A name with extra spaces, a hyphen or lowercase letters still gives clean initials: " maya  chen " gives MC, and "Jean-Luc Picard" gives JP.
    - A person with no display name sees their email once in the menu, not twice.
    - A 401 while a change is saving undoes the change and shows the sign-in screen with SI5's message, not a second error.

## Proof

Every test below runs in `npm run check`, which proves success criterion 1. None reads `.env` or reaches Supabase. The criteria numbers are the intent's.

### Backend unit tests (pytest, Parts A and B)

- **`test_config.py` (A):**
  - Local mode needs no settings.
  - The built app won't start without each of the three settings, and the error names the one that's missing.
  - The allowed hosts add Render's address outside local mode only.
- **`test_migrations.py` (A):**
  - A new database gets the tables and the sample data, and an empty one stays empty.
  - A database made before migrations keeps every row, activities included, and is brought up to date.
  - The migrations give exactly the tables `db.py` describes, compared by Alembic.
  - They render as Postgres SQL.
  - A second `upgrade` does nothing.
- **`test_db.py` (A):**
  - `lower()` handles accented letters on SQLite: "émile" finds "Émile".
  - The write lock compiles to `pg_advisory_xact_lock` for Postgres.
  - Foreign keys, WAL and the busy timeout are still set.
- **`test_app.py`, `test_health.py` (A):**
  - The host check passes or refuses as expected, in local mode and in the built app with Render's address.
  - An unreachable database gives the 503 and its message.
  - The built frontend is served: `/assets/` with a long cache, `index.html` with no cache for any other address outside `/api`, and an unknown `/api` address is a 404 in JSON.
  - `/api/health` needs no token.
  - Creating the app needs none of the built app's settings. `test_openapi.py` builds the API's description the way `npm run types` does, with no mode and no settings, so only one test pays for building it.
- **`test_seed.py`, `test_persistence.py` (A):**
  - The sample data has no one recorded as adding or changing it (SD8).
  - A reset clears `people`.
  - The large set's counts are as before, checked without writing them.
  - A database survives a restart.
- **`test_auth.py` (B):**
  - A good token signs in, with its id, email and display name.
  - These tokens get 401 `{"detail": "Sign in to continue"}`: expired, another audience, another issuer, signed with another key, malformed, missing, and `local:` outside local mode.
  - A token naming a new key fetches the keys again.
  - Tokens naming made-up keys fetch the keys no more than once in the wait (after the finish).
  - In local mode, the stand-in's emails get their names and any other email signs in with none.
- **`test_signed_in_routes.py` (B):** walking the app's own routes, every route but `/api/health` and `/api/config` answers 401 without a token (criterion 2).
- **`test_people.py` (B):**
  - `GET /api/me` adds the person.
  - A changed name or email is updated, both on `/api/me` and on a change.
  - A missing display name falls back to the email.
  - `/api/config` gives nulls in local mode and the settings in the built app.
- **`test_who_added.py` (B), criterion 3:**
  - Adding and changing each kind of record, through each route, records the person.
  - So do a move, a stage change in the form, a win that makes the main contact a customer, and the automatic entries they write.
  - Links cleared by a delete (DE4) change nothing.
  - A request with `created_by` or `updated_by` in its body can't set them.
  - The sample data reads back as null.
  - Detail replies and timeline and Recent activity entries carry the right names.
- **`test_search.py` (B), criterion 4:**
  - Each kind is found by part of its name, in another case, accented letters included.
  - Names that start with the text come first, then the rest, each from A to Z.
  - There are at most 5 of each.
  - `%` and `_` match literally, and blank text finds nothing.
  - Each result has its details.
- **The existing tests** still pass, with `by=` added where they call a rule. `test_openapi.py` proves the committed types match the API.

### Frontend unit tests (Vitest, Parts C, D and E)

- **The session (C):**
  - The stand-in signs in with any email and stores it, and follows another tab signing in and out.
  - The built app's session, against a stand-in for Supabase's client, gives `'ok'`, `'wrong'` and `'unreachable'` and keeps the session.
  - A session Supabase's client ends itself shows SI5's message, and signing out, in this tab or another, shows none (after the finish).
  - Sign-out clears the query cache.
- **The sign-in screen (C):**
  - It shows "Enter your email" and "Enter your password" beside the fields.
  - A wrong password gives "That email and password don't match." with the email kept.
  - It shows the message for a service that can't be reached.
  - The button reads "Signing in" and is disabled while it checks.
  - It shows SI3's line.
  - In local mode it starts filled in with `robin@example.com`.
- **The client and the app (C):**
  - Every request carries the token.
  - A 401 becomes `SignedOutError`, which shows the sign-in screen with "Your session has ended. Sign in again."
  - The address is kept through signing in.
  - A `SignedOutError` is never retried.
  - `BackendDown` has the built app's words.
- **The search (D):**
  - It asks 200ms after the last key and shows only the latest answer.
  - It shows three groups, leaving out an empty one, and each result's details.
  - The arrow keys and Enter, or a click, open the record and clear the box. Escape closes the results.
  - It shows `No matches for "acme"`, and blank text asks nothing.
- **The menu and theme (D), criterion 5:**
  - `initials` covers two words, one word, extra spaces, hyphens, lowercase and an email.
  - The menu shows the name and email, or the email once.
  - Light, Dark and System carry a tick for the current choice, and a choice switches at once with the menu staying open.
  - The choice is stored, and an unknown stored value means System.
  - System follows the device and its changes, and switching still works when storage is refused.
  - Sign out signs out.
  - The initials' button is named after the person.
- **Who added it (E), criterion 3:**
  - `personName(null)` is "Sample data".
  - Each record page shows Added and Last changed with name and date.
  - A timeline entry and Recent activity show the name after the time.
- **The rest:** the existing tests still pass, each in under a second (`testTimeout`), with at least 80% coverage.

### End-to-end tests (Playwright, Part F)

- **`11-sign-in`, criterion 2:**
  - Signed out, every address shows the sign-in screen, and every API route but health and config answers 401.
  - Signing in opens the address asked for, and a missing email or password says so.
  - From phase 3: Sign out shows the sign-in screen in this tab and in another, a reload stays signed out, and the next stand-in to sign in sees none of the last one's data.
- **`12-search`, criterion 4:**
  - The top bar finds an organization, a contact and a deal by part of a name in another case.
  - It opens each, once with the mouse and once with the keys.
- **`13-people`, criterion 3:**
  - A record added by Robin Voss and changed by Tess Marsh shows both names.
  - An entry shows who added it.
  - `sam@example.com` shows as their email.
  - The sample data shows "Sample data".
  - From phase 3: the menu shows RV, TM and S.
- **`10-dark-mode`, criterion 5:**
  - A new browser follows the device, light and dark, and so does one holding an unknown value.
  - The menu's Dark switches every section to dark mode and Light switches it back.
  - System follows the device as it changes.
  - The choice survives a reload and signing out, with no flash of light mode.
- **`07-screens`:** pictures of the sign-in screen, the search's results and the open menu, in both modes, as well as every screen as before.
- **`09-console`:** no console errors or warnings, and no serious axe problems, on the sign-in screen, with the results open and with the menu open, in both modes.
- **`08-speed`:** the top bar's search answers in under half a second with the large data (PF1).
- **The existing files 01 to 06** pass signed in as the stand-in, with only the changes Part F lists. That proves "signed in, everything works as before" (criterion 2).

### By hand

No automated test reaches Supabase or Postgres (concerns 26 and 28), so the gates above try them by hand:

- **Criterion 6, with `npm start`:**
  - Signing in through Supabase works, and so does adding a record straight after the first seed.
  - Names show on records, a restart keeps the data, and Sign out leaves nothing behind.
- **Once deployed:** the same on Render's onrender.com address.
- **In Chrome, under `npm run dev`:** every screen by eye in both modes, with the console open.

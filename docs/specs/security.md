# Spec: Security

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Design

### Security

- **Signing in.** The built app signs in with Supabase Auth, by email and password. The browser holds only the publishable key, which Supabase means to be public, and the session that Supabase's client keeps in local storage.
- **Every request is checked.** The backend checks the token on every request but `/api/health` and `/api/config`, which hold no data: its signature against the project's public signing keys, its expiry, its audience and its issuer (see [Sign-in and people](people.md#backend)). It takes the person from the token and never from the request, whose schemas have no field for who added or changed a record.
- **Sign-ups stay off.** The publishable key is in every browser, so anyone could call Supabase's own sign-up with it. Sign-ups are turned off in Supabase's Auth settings, so the only people are the ones added in Supabase's dashboard (RN11). That setting lives in Supabase, not in the code, so nothing in Accountable can check it (concern 25).
- **Tokens run out.** The backend doesn't ask Supabase about each token, so a person removed in Supabase keeps working until their token expires, an hour by Supabase's default (concern 24).
- **The stand-in sign-in can't reach the web.** It works only in local mode (`ACCOUNTABLE_MODE=local`), and local mode answers only requests addressed to `127.0.0.1` or `localhost`. The built frontend doesn't contain it, since Vite leaves out code under `import.meta.env.DEV`, and outside local mode the backend refuses its tokens. Even with local mode switched on by mistake on Render, every request there would be refused, since it's addressed to the onrender.com address.
- **Who can connect.** Under `npm run dev` and `npm start` the backend listens on 127.0.0.1 only, so nothing else on the network can reach it. On Render it listens on all addresses behind Render's own HTTPS. Either way it answers only requests addressed to `127.0.0.1`, `localhost` or, on Render, its own onrender.com address (Starlette's `TrustedHostMiddleware`), so a web page can't reach it by pointing a domain of its own at it (DNS rebinding).
- **No cross-site requests.** The token travels in the `Authorization` header, not a cookie, so another site's page can't send a request with it. The built app serves its frontend and API from one address, so it needs no CORS.
- **Signing out leaves nothing behind.** Sign out drops the session and every piece of cached data in the browser (SI4).
- SQLAlchemy Core binds every value, and there's no raw SQL. Pydantic checks every request, including the limits in FM10. Search escapes `%` and `_`, so they match literally.
- React escapes all text, which also keeps the session in local storage out of reach of injected script. Website links open only if they start with `http://` or `https://`, with `rel="noopener noreferrer"`.
- **Secrets.** `DATABASE_URL` holds the database's password. It, `SUPABASE_URL` and the publishable key live in `.env`, which git ignores, and on Render in the service's settings, never in `render.yaml` (RN8). The whole `data/` folder stays git-ignored too, since it holds every local contact's details. Claude Code can't edit `.env` (see [Hooks](checks.md#hooks)), gitleaks checks each commit before it's made, and on GitHub it scans the whole repo again on every push (see [CI](checks.md#ci)). The tests and CI need no secrets, since they never reach Supabase.

# Spec: Security

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Design

### Security

- The backend listens on 127.0.0.1 only, so nothing else on the network can reach the data. It also answers only requests addressed to `127.0.0.1` or `localhost` (Starlette's `TrustedHostMiddleware`), so a web page open in the same browser can't reach it by pointing a domain of its own at 127.0.0.1 (DNS rebinding).
- SQLAlchemy Core binds every value, and there's no raw SQL. Pydantic checks every request, including the limits in FM10. Search escapes `%` and `_`, so they match literally.
- React escapes all text. Website links open only if they start with `http://` or `https://`, with `rel="noopener noreferrer"`.
- There are no secrets. `.env` stays git-ignored for later, and so does the whole `data/` folder, which holds every contact's details. Claude Code can't edit `.env` (see [Hooks](checks.md#hooks)), gitleaks checks each commit before it's made, and on GitHub it scans the whole repo again on every push (see [CI](checks.md#ci)).

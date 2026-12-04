# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong. Where it relies on what a library does, above all when something fails, check that in the library's own source (`node_modules`, `.venv`), not in a test's stand-in for the library.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches the spec and plan.md:** the change does what the spec (`docs/spec.md` and the area files in `docs/specs/` that the change touches) and its own `docs/changes/<branch name>/plan.md` say, with nothing missing and nothing extra. Every area file whose area the change adds to or alters is updated in the same change, and `docs/spec.md`'s summary and index still match the area files.
- **Described by the spec:** flag any code that neither `docs/spec.md` nor any area file in `docs/specs/` describes, such as a screen, an endpoint or a rule none of them mentions. Search every area file, not only the ones the change touches, since what a change adds may be described under another area.
- **Follows STANDARDS.md:** the change follows the coding standards in `docs/STANDARDS.md`.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.
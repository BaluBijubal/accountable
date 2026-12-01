No code yet: the MVP is being designed on the `mvp` branch.

## Done

- Plan: `docs/intent.md` updated with the answers from the interview (business, deleting, stage probabilities, timelines, won and lost deals, dashboard windows, required fields, table paging, the pipeline's Won and Lost columns, automatic timeline entries and a speed target).
- Design: `docs/spec.md` written, with the requirements and the design. Its six decisions are agreed, and the ones that affect the stack (bundled fonts, the database file, the reset prompt, test ports, tested platforms) are in `docs/TECH_STACK.md`.
- Design: three mockups of the dashboard and pipeline in `docs/mockups/` (`1-midnight-rail`, `2-flow`, `3-desk`), each with a Playwright screenshot beside it, sharing the sample data in `shared.js`.
- Design: the chosen design is `docs/mockups/4-chosen-design.html`: mockup 1's rail and dashboard, mockup 3's sales funnel and mockup 2's pipeline. `docs/spec.md` records the choice under Chosen design, and its Screens and Visual design sections match it.

- Build: `docs/plan.md` written: the files that change, eight phases of work, the risks and the tests that prove it. Revised to prepare for Supabase and Render: one place reads the clock on each side, queries that also run on Postgres, API types generated from the backend, and the drag measured in a production build.

## Next

- Build: question the plan, then implement `docs/plan.md` phase by phase in a fresh session.

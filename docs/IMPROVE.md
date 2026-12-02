# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change:
   - the review's findings, fixed or not;
   - what the person corrected: their messages in the change's Claude Code sessions, kept in `~/.claude/projects/`;
   - what the checks caught: failed runs in those sessions, the Stop hook's blocks (`hook_blocking_error`), and CI's failed runs on the branch (`gh run list --branch <branch>`) if it was pushed.
2. Record it in `docs/STATUS.md` under the change, fixed or not. The next round counts from there.
3. For a mistake that has happened twice, on this change or across changes, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead. If a hook or check itself misfired, fix it, and test the fix like any other change.
4. Remove anything out of date in AGENTS.md, the docs and `docs/STATUS.md`.
5. Improve this file, so that the next round makes a better change. Keep this as the last step.

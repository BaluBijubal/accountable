# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change:
   - the review's findings, fixed or not;
   - what the person corrected: their messages in the change's Claude Code sessions, kept in `~/.claude/projects/` (the sessions whose `gitBranch` is the change's branch), and their answers to questions, which the transcripts keep as tool results, not as their messages. A message that interrupts you (`[Request interrupted by user]`) and asks again in other words is a correction too;
   - what the checks caught: failed runs in those sessions, the Stop hook's blocks, and CI's failed runs on the branch (`gh run list --branch <branch>`) if it was pushed. Search the transcripts for `"type":"hook_blocking_error"` with its quotes: the bare word also matches this file's text wherever a session read it;
   - what a hook blocked that was harmless, such as the `.env` hook stopping a command that only mentioned `.env`. A `PreToolUse` hook's block isn't a `hook_blocking_error`: it's a tool result that starts `PreToolUse:` and holds `hook error`;
   - the same in the subagents' transcripts, in each session's `subagents/` folder. The reviewer's and ui-check's own hooks block there, out of the main session's sight.
2. Record it in `docs/STATUS.md` under the change, fixed or not, with the date. The next round counts from there, so a second round on the same change counts only what came after the first.
3. For a mistake that has happened twice, on this change or across changes, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead. If a hook or check itself misfired, fix it, and test the fix like any other change.
4. Remove anything out of date in AGENTS.md, the docs and `docs/STATUS.md`.
5. Improve this file, so that the next round makes a better change. Keep this as the last step.

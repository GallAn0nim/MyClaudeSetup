---
name: my-development
argument-hint: "[next ticket | <ticket> [task IDs] | <description> | status] [do all]"
description: The user's default way to develop, phase 2 after my-brainstorm — take one ticket (an OpenSpec change, part of one, or a small fix without a spec) from plan to merge in one window. Picks or resumes the ticket, plans, implements on a feature branch, verifies, cleans up, gets an independent review, runs the full tests, opens and checks the PR with my-github, waits for the user's test and merge approval, then merges, updates the task list and archives. Use when the user wants to implement, continue, build or fix something in a project, or asks what is left to do, including "/my-development", "next ticket", "next spec task", "do all", "implement <change>", "do 2.1", and Polish phrasings such as "następny ticket", "kolejny task z open speca", "zrób cały ticket", "zaimplementuj", "lecimy z developmentem", "mamy jakieś zadania?". Use it instead of calling openspec-apply-change directly. Not for writing or changing specs (my-brainstorm) or for git work alone (my-github).
---

# my-development: one ticket from plan to merge

This is phase 2 of the user's workflow. Phase 1 (`my-brainstorm`) left approved OpenSpec changes and project docs. This skill turns one ticket into merged code.

Talk to the user in their language. Code, commits, branch names, PR text and project files are English.

| Step | Stops for the user? |
|---|---|
| 1. Start | Only for a problem or an unclear ticket |
| 2. Plan | **Yes: plan approval** |
| 3. Implementation | No |
| 4. Verification | No |
| 5. Cleaning | No |
| 6. Independent review | No |
| 7. Full tests, PR and report | **Yes: the user's test and merge approval** |
| 8. Merge, archive, finish | No |

## Rules that hold throughout

- **One window, one ticket.** This session does the work, one ticket at a time.
- **Scope guard.** Never quietly change, extend or narrow a requirement. If the spec is wrong or incomplete, stop and say so.
- **No false green.** Never remove a test, weaken it or turn off a check to make something pass.
- **Nothing of the user's is discarded** without permission.
- **Git goes through `my-github`:** every commit, push, PR, merge and release follows that skill, including its privacy check. Do not repeat or replace its rules here.
- **Good enough.** No overengineering, unrelated refactoring or unneeded dependencies.
- **Context before questions.** Look for the answer in the project docs, specs and code, then in the user's earlier decisions and preferences with `sb-search` (read-only). If the answer is clear, use it. Otherwise ask, with a recommendation and a short reason.
- **Honest reports.** Say plainly what failed, was skipped or could not run.
- **Fix limit:** at most 2 fix rounds in each of steps 4, 6 and 7, counted separately and never reset. After that, stop and show the problem, what was tried and what you recommend. A missing service (Docker is off, a port is taken) is a blocker to report, not a used round.

## Arguments

| Arguments | What to do |
|---|---|
| none | Resume unfinished work, else take the next ready ticket |
| `next ticket` | Take the next ready OpenSpec change |
| `<ticket>` | Take that change (by name or roadmap number) |
| `<ticket> 2.1`, `2.1, 2.3` or `2.x` | Do only those tasks |
| `<description>` | The matching change if there is one, else a small fix without a spec |
| `status` | Show what is open and stop. See **Status** |

"Do all" together with any of these (`next ticket, do all`) also approves the plan in advance, see step 2.

## Step 1: start

1. **Git.** Required. If it is missing, run `my-github setup`, which asks its one question. If the user says no, stop.
2. **Tools.** Expected: Opus 5.6 or a newer Opus, medium effort or higher.
   - Model and effort: `mcp__ccd_session_mgmt__get_session` with `"self"` where that tool exists, else what you know about this session.

   If something is missing, off or cannot be verified, say it in one message and ask whether to continue. Never install, switch on or reconfigure it yourself. Ask once per session.
3. **Sync.** Look at `git status`, feature branches and open PRs, then fetch and fast-forward `develop`. If uncommitted changes are in the way, show them and ask. Without a GitHub remote there is nothing to fetch; everything below that says PR is then a local merge, as `my-github` describes in its local mode.
4. **Finish what is half done first.** In this order:
   - Tasks that are merged into `develop` but not ticked: a `Tasks: <change> …` line in `git log develop` whose tasks are still open in that change's `tasks.md`. Step 8 was interrupted: offer to finish it.
   - A feature branch or open PR with unfinished work. See **Resuming**.
5. **Ticket.** From the arguments, else the next ready change: `openspec list --json`, the order in `docs/roadmap.md`, and dependencies that are already archived. Skip a change whose artifacts are incomplete or that fails `openspec validate <name> --strict`, and say why. Without `openspec/`, the ticket is what the user described. Ask only if it is still unclear; if nothing is ready, say so and offer `my-brainstorm`.

**A small fix without a spec** takes the same steps with a shorter plan and no archive. If it changes behaviour that a spec describes, stop: it goes through `my-brainstorm` first.

## Step 2: plan

Read the change (`openspec instructions apply --change <name> --json` lists its context files), the project docs, `CLAUDE.md` and `AGENTS.md`, the code rules (see **Code rules** in step 3), and the affected code.

- **With OpenSpec, keep it short:** the order of the task groups, risks, and deviations from the spec or design. They are already approved; do not retell them.
- **Without a spec:** also the approach and how it will be tested.

**Plan approval.** Change no code and create no branch before an explicit yes. If the user changes something, update the plan and ask again. "Do all" given with the ticket counts as that yes, unless the plan deviates from the spec or an open question is left: then ask.

## Step 3: implementation

1. Create `features/<Name>` from the synced `develop`, with the name in the style `my-github` defines, or return to the ticket's existing branch.
2. Work task by task, in the order of `deps`. For an OpenSpec change follow `openspec-apply-change` (its context, guidance and reasons to pause), **with one difference: do not tick `tasks.md`.** It changes only in step 8, after the merge. Skip that skill's progress re-check, which expects the tick.
3. Write the tests the task asks for along with the code. Every scenario under `accept:` needs a check; whether that is an automated test is the project's rule. If the change alters how the project is installed or run, update those lines of the README together with the code.
4. **After each group of tasks:** run the targeted tests. When they are green, run `my-github commit`, with the `Tasks: <change> <IDs>` line. The commit stays local until step 7. Never commit code whose targeted tests fail.

**Code rules, in order:** the approved spec; then the project's `CLAUDE.md` or `AGENTS.md` and its existing conventions; then the user's code rules. `CLAUDE.md` and `AGENTS.md` have equal rank: read whichever exists, or both. If they contradict each other, ask.

The user's code rules are `general.md`, `backend.md` and `frontend.md` in the project's `.claude/rules/`. Read `general.md` and the ones for the code of this ticket in full before the first change, also when Claude Code has not loaded them yet. A project without them: read the same files in the `my-code-guideline` skill (`~/.claude/skills/my-code-guideline/`), without copying them into the project unasked. Only if that skill is missing too, find the note `MyCodeStyleGuide` in the SecondBrain vault with `sb-search`. Where the project has its own rules, look nowhere else for code style.

**Ponytail, where a project still has it on, comes after all of these.** Where its rules conflict with the project's or the user's style, the style wins: for example, no `shortcut:` comments where comments are not allowed (name the shortcut in the report instead), and no one-line blocks where the style spreads them out.

**Subagents** help only where there is a clear benefit; the main session owns the work, the integration and the checks. Pick the model by the task: a fast one (Haiku) for searches, a balanced one (Sonnet) for an independent, well-described piece, Opus for hard logic. Never give two agents the same files. An agent that writes code gets the paths of the code rules.

**Stop and ask** when the spec turns out wrong, a task needs work the spec does not describe, or the approved plan has to change in a way that matters.

## Step 4: verification

- Build, lint and the tests related to the change.
- Go through every acceptance criterion and edge case in scope, one by one, and note how each was checked. Where the project does not ask for an automated test, a functional or visual check is enough.
- On failure: fix, then repeat only the related checks. This is one fix round.

## Step 5: cleaning

Look at the whole diff against `develop` and remove:

- debug output, commented-out code and temporary workarounds,
- stray logs, screenshots and generated files that do not belong in the repo,
- changes that have nothing to do with the ticket,
- types, methods, parameters and options that nothing needs.

Code and files only. Do not touch `tasks.md`, specs, the roadmap or the architecture docs: they change after the merge. If code changed, repeat the related tests. Commit with `my-github commit`.

## Step 6: independent review

1. If `develop` has moved since the branch was created, merge it into the branch now and repeat the related tests, so that the review and the full tests see the final state.
2. Start one subagent with fresh context, using the brief in [references/reviewer-brief.md](references/reviewer-brief.md). It only reads. Do not tell it what you think of the code. Use Opus, or the strongest model available.
3. Judge each finding yourself: accept it, or reject it with a reason (it contradicts the spec or misreads the code).
4. **Fix without asking:** bugs, missing tests, cheap nits. **Ask first:** anything that changes the scope or behaviour.
5. After the fixes: targeted tests, a look at the diff of the fixes, `my-github commit`. If the fixes are more than small edits, have the same reviewer read that diff. Cleaning is not repeated. Every set of fixes is one round.

If no subagent can be started, do the review yourself and say in the report that it was not independent.

## Step 7: full tests, PR and report

1. **Full test suite, once,** on the final commit, with everything the project calls its full check (lint, formatting, end-to-end tests). Push only when every one of them has finished and passed on that commit: check the exit code of each, not only of the last or longest one. Remember the commit: it is the one that was reviewed and tested.
2. **`my-github push`:** opens or updates the PR into `develop`.
3. **`my-github check-pr`:** tell it which commit was reviewed and fully tested, so it does not repeat that for the same commit. It asks whether the project is no worse after the merge. It fixes justified findings itself, in at most 2 rounds shared with this step's test failures. A fix makes a new commit, so the full tests run again.
4. **App for the user,** when the change is visible in the UI: rebuild and start it with the project's own command, and check that it answers. If starting it would change real data (a database migration, an import), say so and ask first. Never stop programs you did not start.
5. **Report** with the format below, then wait.

```
<Ticket>                                READY FOR YOUR TEST
<What was added or changed, 1–2 sentences>

Verification   passed, <n> of <n> criteria     <r> of 2 rounds
Cleaning       passed
Review         passed, <n> findings fixed      <r> of 2 rounds
Full tests     passed, <n> of <n>
PR #<n>        <ready to merge | needs fixes | blocked>, build <…>, CI <… | project has no CI>

Try it: <address>
  1. <what to click, and what should happen>

Not resolved: <none, or the list with reasons, including rejected findings worth knowing>
```

Write what really happened, with the PR as a link. Leave out logs and implementation details.

**The user's test and merge approval:**

- **A correction inside the ticket:** same branch, targeted tests, `commit`, `push`, `check-pr`, then report and wait again. This does not use up fix rounds.
- **A new idea:** a separate ticket or `my-brainstorm`. Offer it; do not add it to this PR.
- **"Merge"** approves the implementation PR and the task list or archive PR that follows in step 8.

## Step 8: merge, archive, finish

1. **Merge** with `my-github` (its merge and clean-up steps). Check first that the PR is still ready. If its code changed since the user's yes, ask again.
2. **Task list and docs,** only for an OpenSpec change, and only now that the code is in `develop`:
   - **Whole ticket done:** on `features/Archive<Name>` tick the finished tasks in `tasks.md`, then run `openspec-archive-change`. Answer its sync question with "Sync now" without asking the user. If it reports blocked specs, incomplete tasks or a failed sync, stop and ask. Then update the roadmap status and the architecture docs, and run `openspec validate --all` (without `--strict`, which also fails on warnings in specs that are already there).
   - **Part of the ticket done:** on `features/Update<Name>Tasks` tick only the finished tasks. The change stays open and is not archived.
   - `commit`, `push` and `check-pr` this second PR. `my-github` merges it without a new question when its conditions are met; otherwise it stops and asks.
3. **Finish** with a short message:
   - what was merged and archived, and that the local `develop` is in sync,
   - anything unresolved; never call the ticket done while a required check or step is missing,
   - the next ticket, with the advice to start it in a fresh chat,
   - an offer of `my-github release` when there is something to release,
   - in a project with git but no GitHub remote: an offer of a private repo (`my-github setup`), unless `git config --get my-github.remote` returns `none`. If the user declines, record it: `git config --local my-github.remote none`.

Never start the next ticket or a release on your own.

## Resuming

Nothing depends on the chat. Rebuild the state from the repo:

- **Merged work:** ticked tasks in `tasks.md`.
- **Work in progress:** the `Tasks: <change> …` lines of the commits on the branch (`git log develop..<branch>`), uncommitted changes, and the PR.

Continue from the first unfinished task or step, and say in one line where that is. Look at uncommitted changes before building on them; do not assume they are complete. Results of checks from another session do not count: repeat the verification, the review and the full tests if you cannot see that they covered the current commit. An already approved plan needs no new approval if the remaining work has not changed and the branch exists.

## Status

Read only: no commit, no branch switch, no file changes. Show briefly:

- open changes with done and open tasks, in roadmap order, and which one is next,
- tasks finished on a branch but not merged yet,
- feature branches, open PRs and uncommitted changes,
- merged tasks that are not ticked yet,
- whether `develop` has something to release.

End with the one command that makes sense next.

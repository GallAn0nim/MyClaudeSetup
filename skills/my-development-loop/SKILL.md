---
name: my-development-loop
argument-hint: "[change name(s) to work on]"
description: The user's development phase after my-brainstorm — run one bounded, multi-agent implementation iteration on an approved OpenSpec project. The main session orchestrates; up to four developer linked sessions (Sonnet 5.5, medium) each implement a whole change or a chain of tasks in their own worktree, then the orchestrator integrates, builds and tests, a fresh reviewer session (Sonnet 5.5, high) reviews, corrections loop back to the same developers, and the iteration ends in one PR into develop. Use when the user wants to implement, build or develop specified OpenSpec changes, including "/my-development-loop", "zaimplementuj", "zróbmy iterację", "puść developerów", "development loop". Never starts the next iteration or merges the PR on its own.
model: opus
---

# my-development-loop: one bounded implementation iteration

This is phase 2 of the user's two-phase workflow. Phase 1 (`my-brainstorm`) left approved, validated OpenSpec changes, `docs/`, and a project `CLAUDE.md`. This skill turns some of them into code in **one iteration**: plan, develop in parallel, integrate, review, correct, deliver one PR, stop.

Talk to the user in their language. Briefs, commit messages, branch names, PR text and edits to OpenSpec files are English.

## Roles

| Role | Who | Model, effort | Does | Never does |
|---|---|---|---|---|
| Orchestrator | this session | Opus, high | plans, dispatches, answers escalations, integrates, builds, tests, updates `tasks.md`, delivers | implements features itself |
| Developer (≤ 4) | linked session, own worktree | `claude-sonnet-5-5`, medium | implements one work package, tests, commits on its branch, reports | edits `tasks.md`, specs or docs; touches files outside its package without asking |
| Reviewer | linked session, fresh context, read-only | `claude-sonnet-5-5`, high | reviews the integrated iteration against the specs, reports findings | changes code or specs |

The orchestrator coordinates and thinks. It writes code only to resolve merge conflicts and regenerate generated files after integration.

## Rules that hold throughout

- **One iteration per invocation.** When the PR is open, stop. Never start the next iteration, never merge the PR.
- **Files are the memory.** Progress lives in `tasks.md`, git branches and commits, not in chat. A resumed session rebuilds state from `openspec list --json`, `tasks.md`, `git branch`, `git log` and `list_sessions {"linked": true}`.
- **Approved requirements are not changed to make an implementation pass.** If a spec is wrong, that is the user's decision, and the change goes through `my-brainstorm` (change mode) or an explicit edit the user approves.
- **Scope is frozen after approval.** No unrelated tasks join mid-iteration. Corrective tasks for this iteration's work are the only additions.
- **The user decides:** the iteration scope, business questions, requirement conflicts, scope changes, and the PR. Everything else the orchestrator decides from specs, `design.md`, `docs/architecture.md` and `CLAUDE.md`.

### Limits

| Setting | Value |
|---|---|
| Developers per iteration | 4 (a ceiling, not a target) |
| Attempts per work package (failed verification sent back) | 3 |
| Escalations per work package | 3; the 4th makes it `BLOCKED` |
| Review correction cycles | 3 |
| User approval of scope | required |
| Next iteration started automatically | never |
| PR merged automatically | never |

Over a limit: stop that package (or the iteration), keep all state committed, and report.

## Preflight

1. **Project:** run in the project folder. `openspec --version` works, `openspec/` exists, `CLAUDE.md` exists. If not, stop: the project needs `my-brainstorm` first.
2. **Git:** working tree clean, on `develop`, `git fetch` done, local `develop` not behind `origin/develop` (fast-forward it if it is; if it has unpushed commits, ask). If the repo has no `develop`, its default branch plays that role.
3. **Linked sessions or subagents:** if `mcp__ccd_session__start_session` is available (load it with ToolSearch if it is deferred), use linked sessions. If not (e.g. a terminal session), say once that this iteration runs on subagents, and follow **Fallback: subagents** below.
4. **Plugins (check, don't force):** read `enabledPlugins` in the project's `.claude/settings.json`. If `ponytail@ponytail` or `caveman@caveman` is missing or false, tell the user what to add and that it takes effect for sessions started after the change. Carry on either way. Do not try to switch plugin modes.
5. **Code style from the vault:** read `~/Obsidian/SecondBrain/02-Knowledge/MyCodeStyleGuide.md` (its English block for `CLAUDE.md`) and compare it with the Conventions section of the project's `CLAUDE.md`. If they diverge, list the differences in a few lines and ask whether to update `CLAUDE.md` before developers start (developers read only `CLAUDE.md`, which loads by itself). If the note is unreachable, say so and go on with `CLAUDE.md`.
6. **Model:** this session is meant to run Opus with high effort. If not, say so in one line. Linked sessions may not get a higher effort than this session's.
7. **Own address:** get this session's id with `mcp__ccd_session_mgmt__get_session` (`"self"`). Developers and the reviewer send their reports there.

## Step 1: state

- `openspec list --json` for active changes; for each candidate change `openspec status --change <name> --json` and its `tasks.md`.
- Ignore changes whose artifacts are not complete or that fail `openspec validate <name> --strict`: they are not ready, say so.
- From `tasks.md`: done tasks (`[x]`), open tasks, `deps`, `files`. A task is **ready** when all its `deps` are done (or are inside the same work package, before it).
- If the user named changes, use those; otherwise propose from the ready work, following `docs/roadmap.md` order when there is one.

## Step 2: plan the iteration

Build **work packages**. A package is what one developer does in sequence in one session: a whole change (as in "all of reviews"), or a chain of dependent tasks from one change.

1. **Avoid dependencies between packages.** A package must not depend on a task in another package of this iteration. Dependent work goes into the same package, in order, or waits for the next iteration.
2. **Avoid shared files.** Compare the `files` lines across packages. Packages that touch the same files should not run in parallel; merge them into one package or defer one. When that is impossible (a shared `DbContext`, a route table, a DI registration), allow it, list the shared files, and plan to resolve them at integration.
3. **Generated files** (database migrations and their model snapshots, lockfiles, generated clients) are never hand-merged. If two packages would each generate one, tell both developers to generate theirs; at integration the orchestrator drops the conflicting generated files and regenerates them once on the merged code.
4. At most 4 packages. Fewer is fine; one is fine.

Present the plan in one message and wait for an explicit yes:

```
Iteration <N>: <short title>
Branch: features/<Name>  (from origin/develop)

Package A → dev-<slug>: change `<name>` tasks 1.1–1.4
  deps on other packages: none
  files: <main paths>
Package B → …

Shared files to resolve at integration: <list or none>
Generated files regenerated after merge: <list or none>
Deferred to a later iteration: <tasks and why>

On your yes I create the branch, start the developers, and merge their branches into the iteration branch when they finish. The PR into develop is the last step; you merge it.
```

The yes covers creating the branch, starting the sessions, and merging the developers' branches into the iteration branch. Scope changes after this point need a new yes.

## Step 3: branch

`git switch -c features/<Name> origin/develop`. `<Name>` is PascalCase from the content (`features/ReviewsAndImages`), following `my-github`'s naming; if the repo's branches use another pattern, follow the repo.

## Step 4: dispatch developers

For each package, start a linked session with `mcp__ccd_session__start_session`:

- `initiation: "user_asked"` (the user approved the plan), `context: "fresh"`
- `model: "claude-sonnet-5-5"`, `effort: "medium"`
- `use_worktree: true`, `source_branch: "features/<Name>"`, `branch_name: "dev-<slug>"`
- `name: "dev-<slug>"`, `wake_when_done: true`
- no `permission_mode` (inherit this session's, so cross-session messages are not held for approval)
- `prompt` and `background`: the **developer brief** from [references/briefs.md](references/briefs.md), filled in

Before the calls, write a bold title line and one sentence per session, and mark a chapter ("Iteration <N>: development"). Then end the turn: the app continues this session when developers send messages and when all of them have finished their turn. Never poll.

## Step 5: while developers work

Messages arrive as `<cross-session-message from="local_…">`. Answer with `SendMessage`, `to` = the message's `from`.

- **Escalation** (`ESCALATION` header, format in the briefs file): answer it yourself when the answer follows from the specs, `design.md`, `docs/architecture.md` or `CLAUDE.md`, or when it is a coordination question between packages. Business decisions, conflicting requirements and scope changes go to the user: ask, then forward the user's words. Count escalations per package; the 4th marks the package `BLOCKED`: tell the developer to stop, commit what works and report.
- **Report** (`REPORT` header with the YAML from the briefs file): check it. `status: completed` with build and tests passing → accepted. `failed` verification or missing pieces → send it back with what to fix (one attempt). After 3 attempts the package is `BLOCKED`.
- The end-of-turn note from a developer (its first line, `DEV <name> DONE|BLOCKED|WAITING …`) is a signal, not the report. If a developer finished its turn without sending a report, ask it for one.

Continue to Step 6 only when every package is accepted or `BLOCKED`. `BLOCKED` packages stay out of the merge and go into the final report.

## Step 6: integrate

On `features/<Name>`, for each accepted package, using the branch named in its report:

1. `git merge --no-ff refs/heads/<branch> -m "Merge <package title>"`. Full ref, because a tag with the same name would win.
2. Conflicts: resolve them in favour of both packages' intent, following the specs. Generated files: take one side, then regenerate once on the merged code (for EF Core: remove the conflicting migrations, add one new migration covering both, check the snapshot) and commit that as its own commit.
3. After all merges: run the build and the **full** test suite with the commands from `CLAUDE.md`. Check `git diff --stat origin/develop...HEAD` for files outside every package's `files` line and ask the responsible developer about each one.
4. A failure caused by one package goes back to its developer (counts as an attempt). A failure that comes only from the combination is the orchestrator's to fix, or to hand to the developer closest to it.

## Step 7: review

Start the reviewer with `mcp__ccd_session__start_session`:

- `initiation: "user_asked"`, `context: "fresh"`, `name: "reviewer-<n>"`
- `model: "claude-sonnet-5-5"`, `effort: "high"`
- `use_worktree: false`: it reads this checkout, which stays on `features/<Name>`; don't change files while it runs
- `wake_when_done: true`
- `prompt` and `background`: the **reviewer brief** from the briefs file, filled in

End the turn and wait for its `REPORT`.

**Evaluating findings:** the reviewer is an independent gate and a context compressor, not an authority. For each finding decide `accept` or `reject` with one line why (a rejected finding must contradict the spec or misread the code). `critical` and `major` findings that are accepted must be fixed; `minor` ones are fixed when cheap, otherwise listed in the PR.

## Step 8: corrections

For accepted findings:

1. Add corrective tasks to `tasks.md` of the affected change, after the existing tasks, with new IDs that continue the numbering (never renumber), the usual `deps/files/spec/accept` lines and a `related: <original id>` line. These are the only scope additions allowed.
2. Send each fix to the **same developer session** that wrote the code (it keeps its context), with `SendMessage`: the finding, the required fix and the required test. It commits on its branch and sends a new `REPORT`.
3. Merge the updated branches again, build, run the full tests.
4. Send the reviewer a short re-review request with the list of findings and commits to check. Repeat at most 3 correction cycles; after that, stop and report what is still open.

## Step 9: deliver

1. In `tasks.md`, check off (`[x]`) every task done this iteration, corrective ones included. `BLOCKED` and deferred tasks stay open. Only the orchestrator edits `tasks.md`.
2. `openspec validate --all --strict`.
3. **Archive fully done changes** (every task `[x]`, reviewer passed, tests green): `openspec archive <name> --yes`. This merges the change's delta specs into `openspec/specs/` and moves it to `changes/archive/`. Update `docs/roadmap.md` if it lists the change. A change with open tasks stays active.
4. Commit progress and archive moves on `features/<Name>` (`Update task progress for <title>`, and `Archive <change>`).
5. Hand off to `my-github push`: stay on the current branch, PR base `develop`. The PR body lists packages, tasks done, review findings (fixed and listed), `BLOCKED` items, and deferred work.
6. **Final report to the user**, short: what was built (task IDs), test result, review verdict, open items, the PR link, and what the next iteration would take.

## After the PR

When the user says the PR is approved or merged, offer to archive this iteration's developer and reviewer sessions; that also removes their worktrees. Archive only those sessions (their ids are in `list_sessions {"linked": true}`), only on the user's yes, never other sessions. Archive them one call at a time or in small batches: in auto mode the app may return the call once with a `session` label to resend unchanged, and a batch fails as a whole if one of its sessions was already archived together with its parent.

Before the PR is resolved, keep the sessions: a review comment on the PR is fixed fastest by the developer who has the context.

## Fallback: subagents

When linked sessions are unavailable, use the `Agent` tool instead, with the same briefs:

- developers: `model: "sonnet"`, `effort: "medium"`, `isolation: "worktree"`, `run_in_background: true`
- reviewer: `model: "sonnet"`, `effort: "high"`, no worktree, `run_in_background: true`

Subagents send escalations and reports with `SendMessage` to `"main"` instead of the session id, and their final result is the report. Resume a subagent with `SendMessage` to its agent id for fixes. Everything else is the same.

## Stop conditions

Stop the iteration, commit what is safe on `features/<Name>`, and report when:

- every package is `BLOCKED`, or the integrated build cannot be made green;
- review corrections exceed 3 cycles;
- the user's answer to an escalation changes scope or requirements (that goes back to `my-brainstorm`);
- a developer reports that the spec is contradictory in a way the orchestrator cannot resolve from the documents.

## Definition of done (for this iteration)

Report it as a checklist; anything unchecked is said plainly:

- [ ] scope approved by the user
- [ ] every package accepted or reported `BLOCKED`
- [ ] branches merged, generated files regenerated, build green
- [ ] full test suite green
- [ ] review passed (no open `critical`/`major` findings)
- [ ] `tasks.md` updated; fully done changes archived
- [ ] `openspec validate --all --strict` passes
- [ ] PR into `develop` open, not merged

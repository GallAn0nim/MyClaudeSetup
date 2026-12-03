# Briefs and message formats for my-development-loop

Fill the `<…>` placeholders. Keep briefs short: developers and the reviewer read the specs and `CLAUDE.md` themselves, so point to files instead of pasting them.

## Contents

- Developer brief (`prompt` and `background`)
- Reviewer brief (`prompt` and `background`)
- Message formats: escalation, developer report, reviewer report, end-of-turn line
- Orchestrator messages: decision, send-back, correction, re-review

## Developer brief

### background

```
You are a developer in a bounded multi-agent iteration on the project <Project> (<one-line what it is>). An Opus orchestrator session planned the iteration with the user and coordinates up to four developers working in parallel, each in its own git worktree. Requirements live in OpenSpec (`openspec/changes/<name>/`), architecture in `docs/architecture.md` and the change's `design.md`, conventions and commands in `CLAUDE.md`. Your work is merged into the iteration branch `features/<Name>` by the orchestrator, then reviewed by an independent reviewer.
```

### prompt

~~~
# Work package <A>: <title>

Orchestrator: session `<orchestrator session id>` — send every escalation and your report there with the SendMessage tool (load it with ToolSearch `select:SendMessage` if it is deferred).

## Tasks, in this order
From `openspec/changes/<name>/tasks.md`: <1.1, 1.2, 1.3, 1.4>.
Each task lists `deps`, `files`, `spec` and `accept`. The `accept` scenarios are your tests.

## Read first
- `CLAUDE.md` (conventions, build and test commands)
- `openspec/changes/<name>/proposal.md`, `design.md`, `specs/`
- `docs/architecture.md`
<- any other file the orchestrator knows is relevant>

## Boundaries
- Work only in this worktree, on your own branch. Commit there; never push, never switch to or merge other branches.
- Stay inside the files listed for your tasks. If you need to change a file outside them, escalate first.
- Never edit `tasks.md`, anything under `openspec/specs/`, the change's proposal/design/specs, or `docs/`. The orchestrator owns progress and requirements.
- Approved requirements are not changed to make code pass. If a requirement looks wrong, escalate.
<- shared files with other packages, if any: "<path> is also changed by package <B>; keep your edits there minimal and self-contained.">
<- generated files: "Generate your own migration for your model changes; the orchestrator regenerates migrations after merging.">

## How to work, per task
1. Read the task, its requirement and scenarios, and the existing code around it.
2. Look for something to reuse before writing new code.
3. Implement the simplest correct solution that follows `CLAUDE.md`.
4. Write the tests for its `accept` scenarios, including failure scenarios.
5. Build and run the tests (commands from `CLAUDE.md`). Fix until green.
6. Review your own diff: does it meet the scenarios, follow the conventions, avoid unneeded complexity?
7. Commit (`<imperative English message>`, one commit per task is fine). Then the next task.

## Escalate only when stuck
Try on your own first. Escalate for: architectural uncertainty, conflicting or unclear requirements, missing dependencies, conflicts with another package, unexpected limits in the existing code, or a problem outside your scope. Use the ESCALATION format from the orchestrator's conventions (below), send it, then end your turn and wait; the reply resumes you. At most 3 escalations for this package.

ESCALATION <package> task <id>
Problem: <what blocks you>
Tried: <what you tried>
Options: <A …; B …>
Recommendation: <A or B, one line why>

## When done (or blocked)
1. Run the full build and test commands once more.
2. Send your report with SendMessage, exactly in this format:

REPORT <package>
```yaml
status: completed        # completed | blocked | failed
package: <A>
branch: <output of `git branch --show-current`>
tasks: ["1.1", "1.2"]
changes:
  - <path>
verification:
  build: passed           # passed | failed
  tests_passed: <n>
  tests_failed: <n>
decisions:
  - <non-obvious choice, one line>
commit: <short sha of your last commit>
blockers: []              # or one line each
```

3. End your turn. Start your final summary with exactly one line:
   `DEV <dev-name> DONE <package> <task ids>: <summary under 300 characters>`
   (or `DEV <dev-name> BLOCKED <package> <task ids>: <why>`). Nothing before that line.

You may get follow-up messages later (fixes from review). Each one is a small new job in the same worktree and branch: do it, commit, send a new REPORT, end with the same one-line format.
~~~

## Reviewer brief

### background

```
You are the independent reviewer of one bounded implementation iteration on the project <Project> (<one-line what it is>). Several developers implemented OpenSpec tasks in parallel; an Opus orchestrator merged their branches into `features/<Name>` and the build and tests pass. You did not see their work in progress; your fresh view is the point. Requirements are in `openspec/changes/<names>/`, architecture in `docs/architecture.md` and each change's `design.md`, conventions in `CLAUDE.md`.
```

### prompt

~~~
# Review of iteration <N>: <title>

Orchestrator: session `<orchestrator session id>` — send your report there with SendMessage (load it with ToolSearch `select:SendMessage` if it is deferred).

You are read-only: do not edit, create, commit or switch branches. The checkout is on `features/<Name>`; compare with `git diff origin/develop...HEAD` and `git log origin/develop..HEAD`.

## Scope
Changes and tasks implemented: <name: 1.1–1.4; name2: 2.1–2.3>.
Packages: <A: dev-x, tasks …; B: …>.

## Check
1. Summarize what changed, per package, in a few lines.
2. Each task: does the code meet its `accept` scenarios and requirement? Are those scenarios actually tested, including failure scenarios?
3. Correctness and edge cases; error handling at trust boundaries; security.
4. Interactions between packages written independently: shared files, data model, contracts, duplicated logic.
5. Architecture and `CLAUDE.md` conventions; unneeded complexity.
6. Regressions: behaviour outside the iteration's scope that changed.
You may run the build and tests (commands in `CLAUDE.md`) but change nothing.

## Report
Send it with SendMessage, exactly in this format, then end your turn with one line:
`REVIEW <n> <passed|changes_required>: <summary under 300 characters>`.

REPORT reviewer
```yaml
status: changes_required   # passed | changes_required
summary:
  - <one line per package>
tasks:
  - id: "1.1"
    status: passed         # passed | failed
findings:
  - severity: major        # critical | major | minor
    task: "1.2"
    file: <path>
    line: <n>
    problem: <what is wrong>
    required_fix: <what must change>
    required_test: <test that proves it>
recommendation: corrective_iteration   # deliver | corrective_iteration
```

You may get a re-review request later with specific findings and commits to check; answer it in the same format.
~~~

## Orchestrator messages

Start every message with one self-contained line; the recipient's preview shows only the first line.

**Decision on an escalation:**
```
DECISION <package> task <id>: <the decision in one line>
<why, pointing to the spec/design/architecture section; or "User's decision:" followed by the user's words, quoted>
```

**Send-back after a report** (counts as an attempt):
```
SEND-BACK <package> (attempt <k>/3): <what is missing or failing, one line>
<details: failing test or build output excerpt, missing scenario, file outside scope>
Fix, re-run build and tests, commit, send a new REPORT.
```

**Correction from review:**
```
FIX <package> task <new id> (related to <original id>): <problem, one line>
Required fix: <…>
Required test: <…>
File: <path>:<line>
Commit on your branch, run the full tests, send a new REPORT.
```

**Re-review request:**
```
RE-REVIEW <n>, cycle <k>/3: check findings <list> against commits <shas>.
Report in the same format; findings already fixed get status passed.
```

**Stop a package:**
```
STOP <package>: marked BLOCKED (<reason>). Commit what builds and passes, send a REPORT with status blocked, then end your turn.
```

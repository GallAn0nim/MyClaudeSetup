# Templates and formats for my-brainstorm

Keep each document as short as its content allows. Sections without content are dropped, not filled with filler.

## Contents

- Project docs: `docs/vision.md`, `docs/architecture.md`, `docs/roadmap.md`
- `openspec/config.yaml`
- `tasks.md` format
- Approval summary
- Project `CLAUDE.md` or `AGENTS.md`
- Base `.gitignore`

## docs/vision.md

```markdown
# <Project name>

## Goal
<The problem it solves and for whom, 2–4 sentences.>

## Users and roles
- <role>: <what they can do>

## MVP
<What the first usable version contains.>

## Non-goals
- <What we deliberately do not build, one line why.>

## Success criteria
- <How we know it works.>

## Assumptions
- <Not confirmed by the user; revisit later.>
```

## docs/architecture.md

The living, project-wide architecture. A change's `design.md` is archived with the change; anything that stays true for the project belongs here and is updated when a change is archived.

```markdown
# Architecture

## Stack
| Area | Choice | Why | Rejected alternatives |
|---|---|---|---|

## Components
<Each component and its responsibility. A Mermaid diagram if it helps.>

## Data model
<Main entities and relations.>

## Cross-cutting decisions
<Auth, error handling, configuration, logging, where it runs.>

## Testing strategy
<Levels (unit, integration, e2e), framework, what must be tested.>
```

## docs/roadmap.md

Guesses about the future live here, not in specs. Entries are short until the change is specified in full.

```markdown
# Roadmap

| # | Change | Summary | Depends on | Status |
|---|---|---|---|---|
| 1 | auth-and-roles | Login, admin and reader roles | — | specified |
| 2 | book-catalog | List, details, admin adds books | 1 | planned |
| 3 | reviews | Readers write reviews, shown in details | 1, 2 | planned |
```

Status values: `planned` (summary only), `specified` (change written in full), `in progress`, `archived`.

## openspec/config.yaml

Merge into the file `openspec init` created; keep its existing keys (such as `schema`). If `openspec validate` or the CLI rejects the `rules` shape, check `openspec --help` / the docs for the version installed and adapt.

```yaml
context: |
  <Project name>: <one sentence>.
  Stack: <stack>.
  Project-wide vision, architecture and roadmap: docs/.
  Coding conventions: <CLAUDE.md or AGENTS.md> and .claude/rules/.

rules:
  proposal:
    - Include sections "Non-goals", "Assumptions" and "Open questions".
    - Every scope cut goes to Non-goals with one line why.
  specs:
    - Every requirement has at least one scenario; include failure scenarios.
  design:
    - Every decision lists the alternatives considered and why they were rejected.
  tasks:
    - Number tasks N.M; never renumber existing tasks.
    - Under each task add indented lines "deps:", "files:", "spec:" and "accept:".
    - "files:" lists every file the task creates or changes.
```

## tasks.md format

Only top-level task lines have checkboxes, because OpenSpec counts checkboxes as tasks. Detail lines are plain sub-bullets.

```markdown
## 1. Users

- [ ] 1.1 Create user model with role
  - deps: —
  - files: src/Users/User.cs, src/Data/Migrations/
  - spec: auth / Requirement: Role-based access
  - accept: Scenario "User has exactly one role"
- [ ] 1.2 Implement login
  - deps: 1.1
  - files: src/Auth/LoginEndpoint.cs, tests/Auth/LoginTests.cs
  - spec: auth / Requirement: Login
  - accept: Scenarios "Successful login", "Wrong password is rejected"

## 2. Authorization

- [ ] 2.1 Restrict admin endpoints
  - deps: 1.2
  - files: src/Auth/AdminPolicy.cs, tests/Auth/AdminPolicyTests.cs
  - spec: auth / Requirement: Role-based access
  - accept: Scenario "Reader cannot add a book"
```

- `deps`: task IDs that must be done first, or `—`.
- `files`: concrete paths (a folder for generated files is fine). Two tasks with overlapping files are never independent.
- `spec`: capability and requirement name.
- `accept`: the scenarios that prove the task is done.

## Approval summary

Shown in chat, in the user's language. Link the files instead of pasting them.

```markdown
## <Project or change>: ready for approval

**Scope:** <2–3 sentences>
**Non-goals / cuts:** <bullets>
**Assumptions:** <bullets, or "none">
**Open questions:** <bullets, or "none blocking">

**Key decisions**
| Decision | Chosen | Alternative | Why |
|---|---|---|---|

**Roadmap** (project mode): <changes in order, which are specified>

**Tasks** (<change>): <ID, title, deps — one line each>

**Validation:** openspec validate --strict passed.

Files: docs/…, openspec/changes/<name>/…
Approve, or tell me what to change.
```

## Project CLAUDE.md or AGENTS.md

```markdown
# <Project name>

<One-sentence description.>

## Stack
<Language, framework, database, key libraries.>

## Commands
- Build: `<command>`
- Test: `<command>`
- Run: `<command>`

## Conventions
- Code rules: `.claude/rules/` (`general.md`, plus `backend.md` and `frontend.md` where present). Read the ones for the code you are about to change.
- <Only what is specific to this project, or deliberately different from those rules.>

## Specs and docs
- Requirements and tasks: `openspec/` (active changes in `openspec/changes/`).
- Vision, architecture, roadmap: `docs/`.
- Implement only what an approved OpenSpec change describes; do not change requirements to fit the code.
- Development goes through the `my-development` skill, one ticket at a time.
- `tasks.md`, specs, the roadmap and the architecture docs are updated after the code is merged into `develop`, not during implementation.

## Git
`develop` is the integration branch; work in feature branches and open PRs into `develop`.
```

## Base .gitignore

```gitignore
# Claude Code, local only
.claude/settings.local.json
.claude/worktrees/
.worktrees/

# Agent and tool logs
*.log
logs/

# Secrets and personal environment
.env
.env.*
!.env.example
*.pem
*.key

# OS and editors
.DS_Store
.idea/
.vscode/
*.swp

# Temporary files and caches
tmp/
.cache/
```

Add the stack's build artifacts and dependency folders at finalize (`bin/`, `obj/`, `node_modules/`, `dist/`, `__pycache__/`, …).

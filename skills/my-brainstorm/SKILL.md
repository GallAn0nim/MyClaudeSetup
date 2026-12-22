---
name: my-brainstorm
argument-hint: "[idea, project or feature to spec]"
description: The user's specification phase before any coding — turn an idea for a new project, or a feature/change for an existing one, into approved OpenSpec documents that development agents can later work from. Asks a few setup questions, bootstraps the project folder with local git and OpenSpec, runs an interactive research conversation (OpenSpec explore), writes project docs (vision, architecture, roadmap) and OpenSpec changes (proposal, design, specs, tasks with dependencies), validates them, gets the user's approval, then commits and creates the GitHub repo. Use whenever the user wants to brainstorm, research, plan or spec a new app, project, feature or change before implementation, including "/my-brainstorm", "chcę zrobić nowy projekt", "zróbmy research do…", "przygotuj spec", "chcę dodać dark theme", "zaplanujmy feature". Never writes application code.
model: opus
---

# my-brainstorm: research and OpenSpec preparation

This is phase 1 of the user's two-phase workflow. It ends when the work is **ready for development**: approved, validated OpenSpec documents committed in the project. Phase 2 (`my-development`) runs later, in a fresh session inside the project folder, and reads only what this phase wrote. So everything that matters must end up in files, not in this chat.

Talk to the user in their language. Write every document, commit message and config file in English, because development agents read them.

## Rules that hold throughout

- **No application code.** Research, documents and project setup only. Reading code is fine and expected.
- **Don't ask what you can inspect.** Look at the folder, git, the code, `openspec/`, `CLAUDE.md` and `AGENTS.md` first; ask only what they cannot tell you.
- **Ask in batches, not one by one.** One message per topic block, with a proposed default wherever a sensible one exists, so the user mostly confirms.
- **Separate facts from guesses.** Keep three kinds of statements apart: confirmed by the user, assumed by you, still open. Agents later treat every `SHALL` as truth, so a guess must never be written as a requirement.
- **Ponytail is not used in this phase** (the user's decision), so nobody pushes back on scope automatically. Do it yourself: for every proposed feature ask whether the MVP needs it, and record what was cut in the non-goals.
- **Files are the memory.** As soon as a topic is settled, write it into its document. A long research session gets compacted; a decision that lives only in chat is lost. If the session is resumed, rebuild the state from `docs/`, `openspec status --json` and the change files.
- **One write consent, not one per file.** `openspec-explore` asks before writing. Before the first write, ask once, listing every file this session expects to create or change (`docs/vision.md`, `docs/architecture.md`, `docs/roadmap.md`, `openspec/config.yaml`, `openspec/changes/<name>/proposal.md`, `design.md`, `specs/<capability>/spec.md`, `tasks.md`). A yes covers all of them, including updates and rewrites, for the rest of the session. That one yes is the confirmation explore asks for, so don't ask again per file. Ask again only for a file outside that list, e.g. a second change or a new capability.
- **Outward-facing actions only after approval.** Creating the GitHub repo and pushing happen at the very end, after the user approved the specs and confirmed again.

## Preflight

1. **OpenSpec CLI:** `openspec --version`. If missing, stop and tell the user how to install it (`npm install -g @fission-ai/openspec@latest`, Node 22.20+; or `brew install openspec`); install only on their yes. Before using a command for the first time in a session, check its `--help`, because flags differ between versions.
2. **OpenSpec skills:** they are installed globally (`~/.agents/skills/`, linked from `~/.claude/skills/openspec-*`). If `openspec-explore` is missing from the available skills, work through the CLI (`openspec instructions … --json`), take the explore role yourself, and mention once that the global install can be repeated with the init command from Step 1.
3. **Telemetry:** the user turned it off (`openspec config get telemetry.enabled` returns `false`). If it returns anything else, tell them once and offer `openspec config set telemetry.enabled false`.
4. **Model:** this phase is meant for Opus with medium effort or higher; high is worth it for a whole new project. If the session runs another model or a low effort, say so in one line and carry on.
5. **Working directory:** Claude Code works freely only inside the session's folder. For a new project, the session should start in `~/Projects` (or the project's parent folder). If the target folder is outside the session's folder, say once that the user will get permission prompts, or can restart the session in `~/Projects`.
6. **Ponytail:** in an existing project whose `.claude/settings.json` enables `ponytail@ponytail`, its hooks are active from session start and a skill cannot switch them off. Ask the user once to type `/ponytail off` for this session. Until they do, follow this skill's rules over ponytail's: full research and precise documents, with scope cuts recorded as non-goals.

## Step 0: questions before anything else

**New or existing?** If the current folder is a project (git, code, `openspec/`), it is existing. If the user's message names a path, use it. Ask only when you cannot tell: "New project, or an existing one? If existing, give me the path."

### New project: one message, three items

1. **Name.**
2. **What it should be**, in one or two sentences. This seeds the research.
3. **Confirm the environment**, as one proposal:
   > I'll create `~/Projects/<Name>`, initialize local git with `master` and `develop`, and set up OpenSpec. The private GitHub repo is created only at the end, after you approve the specs. OK, or change something?

Folder names in `~/Projects` are PascalCase (`MyLibrary`). If the user says "no git", skip git and GitHub everywhere below.

### Existing project: usually zero questions

Detect: stack, build/test commands, branches and remote, `CLAUDE.md` and `AGENTS.md`, existing `openspec/` (specs, active changes), `docs/roadmap.md`. Show a short summary of what you found so the user can correct it. Ask only if:

- there is no `openspec/`: "Initialize OpenSpec in this project?" (it writes files into their repo),
- there are active changes: "A new change, or continue `<name>`?",
- the request does not say what to do: "What do you want to add or change?"

## Step 1: bootstrap (new project, or existing without OpenSpec)

New project:

1. Create the folder. If it already exists and is not empty, stop and ask.
2. `git init -b master`. Check the git identity as `my-github` defines it (its **Identity** rule); stop if it is wrong.
3. Write the base `.gitignore` from [references/templates.md](references/templates.md). Stack-specific entries come at Step 7, once the stack is known.
4. `openspec init . --tools claude --scope global --no-animation --no-copilot-cloud` (verified on 2.2.0: creates `openspec/` with `config.yaml`, `specs/`, `changes/archive/`, and keeps the skills global instead of copying them into the project).
5. Initial commit on `master` (`Initialize project`), then `git switch -c develop`. All further work happens on `develop`. Commits follow `my-github`'s **Shared rules** (message style, no Claude attribution).

Existing project without OpenSpec: only `openspec init`, after the user's yes. Commit nothing yet.

From here on, run commands inside the project folder.

## Step 2: research

Use `openspec-explore` if available, otherwise act as its thinking partner yourself: read the relevant code, compare options, draw a diagram when it helps, challenge assumptions, explain trade-offs. Explore does not write artifacts by itself; that is Step 4.

**Depth follows size.** A small change (a dark theme) needs a short conversation and maybe one or two questions. A whole application needs product, architecture and technology decisions. Don't run the full catalogue on a small change.

Topics to cover where they apply (a checklist for you, not a questionnaire for the user): goal and problem, users and roles, MVP scope, non-goals, functional and non-functional requirements, reusable existing code, technology and alternatives, architecture and component responsibilities, data model and contracts, security, reliability, performance, edge cases and failure scenarios, constraints and dependencies, acceptance criteria, testing strategy, where it runs.

**The user's code rules decide the defaults.** For a new project, read the rules of the `my-code-guideline` skill (`general.md`, `backend.md`, `frontend.md` in `~/.claude/skills/my-code-guideline/`) before proposing a stack or an architecture. They already settle, among others, Docker, controllers, migrations and the front-end stack. Propose something else only with a reason, and record it as a decision.

For an existing project, keep the codebase survey out of your context: send an Explore subagent to map the relevant area and return a short summary.

**Decide the mode** during research:

- **Project mode:** a new project, or a large multi-capability effort in an existing one. Produces `docs/` (vision, architecture, roadmap) plus the first change(s) in full.
- **Change mode:** one change in an existing OpenSpec project, such as the next item from `docs/roadmap.md` or a new idea. Produces one change and updates the roadmap if there is one.

**How much to specify in full (project mode).** Default: describe the whole project in `docs/`, specify only the first one or two changes in full, keep the rest as short roadmap entries. Specs written far ahead go stale once the first code meets reality. If the user knows the whole MVP well and wants it all specified now, that works too, under one condition: **each change adds its own capabilities**, and no two unarchived changes touch the same capability. OpenSpec deltas apply to `openspec/specs/`, which fills only on archive, so a change that modifies a capability created by another unarchived change cannot be expressed cleanly.

## Step 3: gap check

Before writing artifacts, check the topics above against what was settled. Ask only about real gaps, in one batch. At minimum each change needs: goal, users/roles, scope, non-goals, acceptance criteria, testing approach, and (new project) where it runs. If the user leaves something unanswered, it becomes an **assumption**, written as such, not a decision.

**Hard gate:** no artifact is written while a question that blocks the design is open.

## Step 4: write the documents

Templates and formats: [references/templates.md](references/templates.md). Read it before writing.

Write under the single consent from the rules above. If research did not write anything yet, this is where you ask for it, with the full file list. Files written by Step 7 (`CLAUDE.md`, `.claude/rules/`, `.gitignore`) are covered by the approval in Step 6.

**Project docs** (project mode): `docs/vision.md`, `docs/architecture.md`, `docs/roadmap.md`. They hold the *why* and *how it is built*. OpenSpec holds *what exactly it must do*.

**`openspec/config.yaml`:** a short `context` (what the project is, stack, pointer to `docs/`) and the `rules` from the templates file. The rules make OpenSpec itself enforce the formats below whenever an artifact is generated.

**Each change** (kebab-case name, e.g. `auth-and-roles`):

1. `openspec new change <name>` (check `--help`).
2. For each artifact in order (proposal, specs, design, tasks), get its template with `openspec instructions <artifact> --change <name> --json`, then write the file following that template plus these additions:
   - **proposal.md:** sections `Non-goals` (including everything cut from scope, one line why), `Assumptions`, `Open questions` (empty or non-blocking by the end).
   - **specs/<capability>/spec.md:** every requirement uses `SHALL`/`MUST` and has at least one scenario, including failure scenarios. Scenarios are the acceptance criteria and become tests.
   - **design.md:** every decision lists the alternatives considered and why they were rejected. For a small change keep it short, or skip it if the instructions allow.
   - **tasks.md:** the format from the templates file: stable IDs, and `deps`, `files`, `spec`, `accept` lines under each task. IDs are never renumbered later, because corrections and progress refer to them. The `files` line is what later decides which tasks can run in parallel, so make it concrete.
3. In a new project, the task that creates the back end or the front end also sets up its tools exactly as the last section of `backend.md` or `frontend.md` says (`.editorconfig`, Prettier, oxlint, compiler options). Its `accept` line includes that the build and the lint pass.
4. Size tasks so that one task is a coherent piece one agent can implement and test. Several agents may work in parallel, each taking a whole change or a chain of dependent tasks, so keep dependencies inside a change and keep `files` of independent tasks apart.

**Roadmap** (when it exists): add or update the entry for this change, with its dependencies.

## Step 5: validate

- `openspec validate <name> --strict` for every change written (or `--all --strict`). Fix every finding and run again.
- `openspec status --change <name> --json`: all artifacts done.
- Check yourself: every task points to a requirement or scenario; every requirement is covered by a task; task dependencies have no cycles; tasks that share files are not marked as independent.

## Step 6: approval

Present a summary the user can read in one go, using the approval template from the templates file: scope, non-goals and cuts, assumptions, open questions, key decisions with trade-offs, the roadmap (project mode), and the task list with dependencies. Point to the files for details rather than pasting them.

Wait for an explicit approval. Changes go back into the documents, then validate again. Business decisions and scope changes are the user's; don't resolve them yourself.

## Step 7: finalize

After approval:

1. **Project `CLAUDE.md`** (template in the templates file): what the project is, stack, build/test/run commands, conventions, where specs and docs live, and that development goes through `my-development`. If the project uses `AGENTS.md`, or will be worked on with other tools, write it there instead; both have equal rank. In an existing project, never overwrite it: show the proposed additions and apply them on a yes.
2. **Code rules in `.claude/rules/`** (new project, always): follow the `copy` steps of the `my-code-guideline` skill, so that the project has its own version in git:
   - `general.md` in every project,
   - `backend.md` when it has a server, a database or C#,
   - `frontend.md` when it has a user interface or TypeScript.

   Claude Code loads the folder by itself: `general.md` in every session, the other two when it works with matching files. A rule that this project deliberately changes goes to `CLAUDE.md`, not into the copy. If the skill is missing, stop and say so; never write the rules from memory. In an existing project without these files, offer them once and copy them only on a yes.
3. **`.gitignore`:** add the stack-specific entries.
4. **Commit:**
   - New project: commit on `develop` (`Add initial specification`).
   - Existing project: hand off to `my-github push`, which branches from `develop`, runs the privacy check, commits and opens the PR. Without a GitHub remote it only commits; then `my-github check-pr` merges the branch locally on approval.
5. **GitHub (new project).** If the user does not want a GitHub repo, record it with `git config --local my-github.remote none` and skip the rest. Otherwise confirm once more ("Create private repo `<Name>` on GitHub and push `master` and `develop`?"), then run the **Privacy check** of `my-github` on every commit, then `gh repo create <Name> --private --source . --remote origin`, push both branches over SSH (`git push -u origin master develop`) and verify with `gh repo view --json visibility,defaultBranchRef`. This first push of a brand-new repo is the only time branches are pushed directly; after it, every change goes through `my-github`.

## Definition of ready

Report it as a checklist; anything unchecked is said plainly:

- [ ] project type and location confirmed
- [ ] research done, proportional to the size
- [ ] requirements, non-goals, assumptions and open questions written
- [ ] architecture documented (project docs or `design.md`)
- [ ] acceptance scenarios for every requirement
- [ ] tasks with IDs, dependencies and files
- [ ] `openspec validate --strict` passes
- [ ] user approved
- [ ] `CLAUDE.md` or `AGENTS.md`, `.gitignore` and the code rules in `.claude/rules/` in place
- [ ] committed (and GitHub repo created, if wanted)

End with the next step: open a **fresh** session in the project folder and run `/my-development next ticket`; that session will read `CLAUDE.md` or `AGENTS.md`, the code rules, `docs/` and the change, not this conversation.

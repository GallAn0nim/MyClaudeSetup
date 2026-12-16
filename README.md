# My Claude Setup

How I work with Claude Code: my modes, skills, mods, statusline, settings and code guidance, in one place.

**The rule of this repo:** what I wrote lives here as files. What someone else wrote (or what I publish as its own repo) is only a **link** to its GitHub source, never a copy.

## How I use Claude

- **Where:** mostly the Claude desktop app, Code tab, on macOS. Sometimes the `claude` CLI in a terminal.
- **Language:** I chat in Polish (sometimes English). Everything that lands in a repo (code, comments, commits, docs) is English.
- **Always on in my coding projects:** [Ponytail](#ponytail) (less code, tests on risky logic) and [Caveman](#caveman) (fewer tokens, shorter answers). They are enabled per project with [`settings/project-settings.json`](settings/project-settings.json).
- **Side panes while I work:** my two own [mods](#my-mods-files-in-this-repo-mods): Session Overview (context, cost, prompt cache, limits, skills, subagents, shrunk screenshots) and Second Brain.
- **Long chats:** Session Overview has a **PrepareHandoff** button, highlighted past 300k tokens. Sonnet 5.5 (medium effort) writes a handoff file, and the chat gets a ready line to paste into a new one.
- **Notes:** an Obsidian vault called SecondBrain. Claude works in it with my six [`sb-*` skills](#my-own-files-in-this-repo) and the `second-brain-control` mod.
- **Permissions:** auto mode by default (`permissions.defaultMode: "auto"` in [`settings/settings.json`](settings/settings.json)).
- **Upkeep:** now and then I run `/doctor` (setup health, unused skills) and `/insights` (a report on how I use Claude Code). [`/my-claude-setup update`](skills/my-claude-setup/SKILL.md) syncs my live `~/.claude` into this repo.
- **Planning before code:** [`/my-brainstorm`](skills/my-brainstorm/SKILL.md) turns an idea into approved [OpenSpec](#openspec) documents (research, proposal, specs, tasks) that I build from later. Ponytail is not used in this phase.
- **Development:** [`/my-development`](skills/my-development/SKILL.md) takes one ticket from plan to merge in one window. I approve the plan, test the result and approve the merge; the rest runs on its own.
- **Long context:** `modelSettings` in [`settings/settings.json`](settings/settings.json) sets `autoCompactWindow` to 1M tokens for every model I use, so auto-compaction waits for the full window.
- **Git:** feature branch from `develop`, privacy check before every commit and push, PR into `develop`, no Claude attribution. See [guidance/git-workflow.md](guidance/git-workflow.md). The [`my-github`](skills/my-github/SKILL.md) skill runs this flow.

## Modes

### Ponytail

The lazy senior dev: says little, writes the smallest change that works, and makes sure risky logic ships with a test.
Source: **[github.com/DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail)** (I run v5.3.3).

| Command | What it does |
|---|---|
| `/ponytail lite` \| `full` \| `ultra` \| `off` | Intensity. **I run `full`.** `ultra` when the codebase has wronged me personally. |
| `/ponytail-review` | Review the current diff (bugs, security, untested risky code, what to cut). |
| `/ponytail-audit` | Same check for the whole repo. |
| `/ponytail-debt` | Collect deferred `shortcut:` comments into a ledger. |
| `/ponytail-gain` | Benchmark scoreboard: how much code, cost and time Ponytail saves. |
| `/ponytail band` | Hide or show the band above the prompt. |
| `/ponytail-help` | Quick reference. |

My config: `"ledger": false` (in [`settings/settings.json`](settings/settings.json)).

### Caveman

Makes the agent say less and read less. Code stays exact.
Source: **[github.com/JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman)** (I run v5.1.0; a few older projects are still on v4.1.0).

| Command | What it does |
|---|---|
| `/caveman` | Short caveman voice. **My default mode.** `/caveman status`, `/caveman off`. |
| `/ultracave` | Maximum compression: fragments, each fact once. |
| `/megacave` | Classical Chinese, even fewer characters. |
| `/caveman-commit` | One-line Conventional Commit. |
| `/caveman-review` | One finding per line. |
| `/caveman-compress <file>` | Shrink a memory file like `CLAUDE.md` (keeps a backup). |
| `/caveman-stats` | Real token usage of this session. |
| `/caveman-help` | Quick reference. |

## Skills

### My own (files in this repo)

| Skill | What it does |
|---|---|
| [`my-claude-setup`](skills/my-claude-setup/SKILL.md) | `info`: a short summary of this repo. `update`: syncs settings, mods, skills, statusline and plugin versions from `~/.claude` into the repo, updates this README, then runs `my-github push`. |
| [`my-brainstorm`](skills/my-brainstorm/SKILL.md) | Phase 1 of my coding workflow, no code: a few setup questions, a new project folder with local git (`master` + `develop`) and OpenSpec, research with `openspec-explore`, then `docs/` (vision, architecture, roadmap) and OpenSpec changes with tasks that list `deps`, `files`, `spec` and `accept`. Validates with `openspec validate --strict`, waits for my approval, commits, and only then creates the private GitHub repo. |
| [`my-development`](skills/my-development/SKILL.md) | Phase 2, my default way to develop: one ticket (an OpenSpec change, part of one, or a small fix) in one window. Plan and my approval, implementation with a commit per group of tasks, verification, cleaning, review by a fresh subagent, full tests, PR and report, then my own test and merge approval. After the merge it ticks the tasks and archives the change. `status` shows what is open. |
| [`my-github`](skills/my-github/SKILL.md) | `commit`: privacy check, then a local commit on a feature branch. `push`: checks every unpushed commit, pushes, opens a PR into `develop`. `check-pr`: is the project no worse after the merge, plus review and tests if that commit has not had them; merge on my yes, delete the branch. `release`: `develop` into `master`. `setup`: git, optionally with a private GitHub repo. `make-public` / `make-private`: repo visibility, always with my yes. Works with local git only, too. |
| [`sb-search`](skills/sb-search/SKILL.md) | Answers from the SecondBrain vault first: queries `Knowledge.base`, reads the matching notes, cites them with wikilinks, lists gaps. Read-only. |
| [`sb-add`](skills/sb-add/SKILL.md) | Captures material into `00-Inbox` as is, only when I ask ("dodaj do moich notatek"). |
| [`sb-checkin`](skills/sb-checkin/SKILL.md) | Daily question and Random topic from the Second Brain pane; saves the answers to `00-Inbox`. |
| [`sb-process`](skills/sb-process/SKILL.md) | Processes Inbox material into Knowledge notes, moves originals to `01-References`. Rules for notes, metadata and tags. |
| [`sb-sanitize`](skills/sb-sanitize/SKILL.md) | Clean-up of Knowledge (full, tags, summary, links, knowledge), always with a plan and my approval first. Summary and knowledge can run in parallel, one linked session per note or group (subagents when sessions are unavailable): Haiku 5.5 for summaries, Sonnet 5.5 for knowledge. |
| [`sb-obsidian-cli`](skills/sb-obsidian-cli/SKILL.md) | Obsidian Flavored Markdown and the Obsidian CLI (Bases, backlinks, unresolved links, tags, rename/move). |

The vault's own `CLAUDE.md` always wins over the `sb-*` skills.

### From others (links only)

Plugins in my claude.ai account. They load in the desktop app. Most of their skills are switched off now, see [Skills I turned off](#skills-i-turned-off).

| Plugin | What it is for | Source |
|---|---|---|
| **frontend-design** | Distinctive UI design instead of template defaults. Its skill is off. | [anthropics/claude-code › plugins/frontend-design](https://github.com/anthropics/claude-code/tree/main/plugins/frontend-design) |
| **design** | Design critique, accessibility review, handoff, design system, research and UX copy. All seven skills are off. | [anthropics/knowledge-work-plugins › design](https://github.com/anthropics/knowledge-work-plugins/tree/main/design) |
| **cowork-plugin-management** | Create and customize plugins. Both skills are off. | [anthropics/knowledge-work-plugins › cowork-plugin-management](https://github.com/anthropics/knowledge-work-plugins/tree/main/cowork-plugin-management) |
| **VectorLab UX skills** | Design rules (spacing, typography, forms, motion...) and `/ux-audit`. All of them are off. | claude.ai plugin directory (no public GitHub repo found) |
| **anthropic-skills** | Documents, PDFs, spreadsheets, slides, deep research, skill creation and similar. Most are off. | claude.ai plugin directory |

Ponytail and Caveman also ship skills; see [Modes](#modes).

### OpenSpec

Spec-driven development: requirements, changes and tasks as Markdown in `openspec/`, which [`my-brainstorm`](skills/my-brainstorm/SKILL.md) writes and [`my-development`](skills/my-development/SKILL.md) implements, with `openspec-apply-change` and `openspec-archive-change` underneath.
Source: **[github.com/Fission-AI/OpenSpec](https://github.com/Fission-AI/OpenSpec)** (I run v2.2.0, installed with npm).

Its seven `openspec-*` skills (`openspec`, `openspec-explore`, `openspec-propose`, `openspec-apply-change`, `openspec-update-change`, `openspec-sync-specs`, `openspec-archive-change`) are installed globally: they live in `~/.agents/skills/` and are symlinked into `~/.claude/skills/`, so they are not copied here. Telemetry is off (`openspec config set telemetry.enabled false`).

### Skills I turned off

I switch off the skills I never call, so their descriptions stop filling the context of every chat. They are listed under `skillOverrides` in [`settings/settings.json`](settings/settings.json), which matches my `~/.claude/settings.json` (last synced 2026-12-16):

- **VectorLab UX skills:** all of them, including `ux-audit` and `setup-ui-ux-skills`.
- **design:** all seven.
- **frontend-design:** `frontend-design`.
- **cowork-plugin-management:** both skills.
- **anthropic-skills:** `canvas-design`, `computer-use`, `consolidate-memory`, `deep-research`, `docx`, `explain-usage`, `google-workspace`, `pdf`, `pptx`, `setup-claude`, `setup-cowork`, `xlsx`, `skill-creator`, `docs`.

To turn one back on, remove its line from `skillOverrides`.

## Mods

Mods are local Claude Code plugins that change the app's interface (panes, bands above the prompt, slash commands, hooks).

### My mods (files in this repo, [`mods/`](mods))

| Mod | What it does |
|---|---|
| [`second-brain-control`](mods/second-brain-control) | `/secondbrain` pane: Knowledge topics of the chat (refreshed only when I press Refresh), Capture, Inbox, Sanitize and check-in actions, and how Claude used the vault for the current prompt. |
| [`session-overview`](mods/session-overview) | `/session-overview` pane: context with the 300k handoff line and PrepareHandoff, tokens and price, prompt cache countdown with keep warm, 5-hour and weekly limits, skills used, and subagents with their live step, time, cost and step list. It also shrinks browser screenshots before Claude reads them, keeping click coordinates right (`/downsize` for options). Handoffs are deleted after 2 days. |

They load in every chat through `CLAUDE_CODE_PLUGIN_DIRS` in [`settings/settings.json`](settings/settings.json). A new mod must be added there.

### My mods published as their own repos (links only)

A curiosity: I wrote these two, but I don't use them right now, so they are not part of the setup below.

| Mod | What it does | Source |
|---|---|---|
| **Corpore Sano** | Every 45 minutes, during a longer Claude turn, an animated figure gives you a short exercise. Easy, Hard, Beat AI and Hardcore levels. | [github.com/GallAn0nim/CorporeSano](https://github.com/GallAn0nim/CorporeSano) |
| **Ipsa Scientia** | During a longer turn, now and then, one short sourced fact above the prompt. 892 facts in 18 categories. | [github.com/GallAn0nim/IpsaScientia](https://github.com/GallAn0nim/IpsaScientia) |

## Statusline

[`statusline/statusline-combined.sh`](statusline/statusline-combined.sh) shows the Caveman and Ponytail badges together (Claude Code allows only one `statusLine` command). It calls the two badge scripts that the plugins install themselves:

- `~/.claude/hooks/caveman-statusline.sh` from [Caveman](https://github.com/JuliusBrussee/caveman)
- `~/.claude/ponytail-statusline.sh` from [Ponytail](https://github.com/DietrichGebert/ponytail)

## Code guidance

- [guidance/code-style.md](guidance/code-style.md): Golden Rule, 20 principles (KISS, YAGNI, no comments, no AI fingerprints...), my formatting rules (Allman braces in C# and TypeScript, block bodies, blank lines, no tuples, no nested ternaries), naming, async and errors, Honest Work project rules, and a block ready to paste into `CLAUDE.md`.
- [guidance/git-workflow.md](guidance/git-workflow.md): branches, PRs, SSH to GitHub and the HTTPS fallback.

## Repo layout

```
README.md
guidance/        code style and git workflow rules
mods/            my local mods (copied to ~/.claude/mods)
settings/        settings.json (user) and project-settings.json (per project)
skills/          my own skills (copied to ~/.claude/skills)
statusline/      combined statusline script
```

## Set up on a new machine

1. Install the external plugins (in a Claude Code terminal session):

   ```
   /plugin marketplace add DietrichGebert/ponytail
   /plugin install ponytail@ponytail
   /plugin marketplace add JuliusBrussee/caveman
   /plugin install caveman@caveman
   ```

2. Copy my own files into `~/.claude` (plain copies, not symlinks; `/my-claude-setup update` brings changes back here):

   ```bash
   mkdir -p ~/.claude/mods ~/.claude/skills && cp -R mods/. ~/.claude/mods/ && cp -R skills/. ~/.claude/skills/
   ```

   ```bash
   cp statusline/statusline-combined.sh ~/.claude/statusline-combined.sh
   ```

3. Merge [`settings/settings.json`](settings/settings.json) into `~/.claude/settings.json`.
4. In each coding project, copy [`settings/project-settings.json`](settings/project-settings.json) to `.claude/settings.json`.
5. Turn on the claude.ai plugins listed under [From others](#from-others-links-only) in the desktop app, then switch off the skills listed under [Skills I turned off](#skills-i-turned-off).
6. Install [OpenSpec](#openspec) with its skills for every project, and turn its telemetry off (the `init` runs in a throwaway folder, because it also creates an `openspec/` folder there):

   ```bash
   npm install -g @fission-ai/openspec@latest
   ```

   ```bash
   openspec config set telemetry.enabled false
   ```

   ```bash
   mkdir -p /tmp/openspec-init && openspec init /tmp/openspec-init --tools claude --scope global --no-animation --no-copilot-cloud
   ```

7. Set up SSH to GitHub as in [guidance/git-workflow.md](guidance/git-workflow.md#pushing-from-a-claude-session): add the key to GitHub, add the `Host github.com` block to `~/.ssh/config`, save the passphrase once with `ssh-add --apple-use-keychain ~/.ssh/id_ed25519_github`.

## Not in this repo

Credentials, sessions, chat history, caches, plugin install folders, and Claude's per-project memory. Those stay in `~/.claude` and never get committed.

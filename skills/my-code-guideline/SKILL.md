---
name: my-code-guideline
argument-hint: "[show | edit | copy] [general | backend | frontend]"
description: The user's rules for writing code, kept in one place — general.md (all code), backend.md (APIs, data, Docker, .NET, C#) and frontend.md (UI, React, TypeScript). Subcommands — show (display the rules or one part), edit (change a rule) and copy (put the rules into a project's .claude/rules/). Use when the user asks what their code rules, code style or guidelines are, wants to change them, or wants them in a project, including Polish phrasings such as "pokaż moje zasady kodu", "jakie mam code guideline", "zmień zasadę", "dodaj zasadę do backendu", "skopiuj zasady do projektu". Also read it before writing code in a project that has no code rules of its own. Not for formatting a single file or for reviewing code.
---

# my-code-guideline: how the user wants code written

The rules are three files next to this one:

| File | Covers |
|---|---|
| [general.md](general.md) | All code: priorities, design, readability, formatting, errors, tests, changing existing code |
| [backend.md](backend.md) | APIs, data and migrations, security, Docker, .NET and C# |
| [frontend.md](frontend.md) | Components, state, forms, accessibility, React and TypeScript |

This folder is the only source. `my-brainstorm` copies the files into every new project, and `my-development` follows the project's copy.

Talk to the user in their language. The files stay in English.

The first word of the arguments picks the subcommand. With none, run `show`.

## show

- With a part (`show backend`, or a topic such as "migrations"): print that file or section exactly as written.
- With no part: list the three files with their sections, one line each, and ask nothing.

Change nothing.

## edit

1. Find where the rule belongs. A rule lives in one place only: the most general file in which it is true.
2. Check all three files for rules that say the opposite or the same. Show any conflict and ask which one wins.
3. Show the old and the new text, then write it. A request that already gives the exact change needs no extra question.
4. Keep the style: one short, checkable sentence per rule, in English. Keep each file under 200 lines, and keep the `paths` block at the top of `backend.md` and `frontend.md`.
5. When a lint or formatter setting in the files changes, test it on a small sample in a temporary folder.
6. Edit the installed copy in `~/.claude/skills/my-code-guideline/`. End by saying that `/my-claude-setup update` puts the change into the repo, and that existing projects keep their old copy until the user asks for `copy` there.

## copy

Puts the rules into the current project, or the one the user names.

1. Pick the files: `general.md` always; `backend.md` for a server, a database or C#; `frontend.md` for a user interface or TypeScript.
2. If `.claude/rules/` already has one of them with different content, show the difference and ask before replacing it. It may be a deliberate change.
3. Copy them unchanged into `<project>/.claude/rules/`. Never write the rules from memory.
4. Claude Code loads the folder by itself: `general.md` in every session, the other two when it works with matching files. Commit nothing.

A rule that one project deliberately changes goes to that project's `CLAUDE.md`, which wins over these rules.

---
name: my-github
argument-hint: "commit | push | check-pr [PR# or URL] | release | setup | make-public | make-private"
description: The user's git and GitHub flow (feature branch from develop, PR into develop, release from develop into master), also for projects with local git only. Subcommands — commit (privacy check, then a local commit on a feature branch), push (commit what is open, check every unpushed commit for private data, push, open a PR), check-pr (is the project no worse after the merge; review and tests if this commit has not had them; merge on approval and delete the branch), release (develop into master), setup (create git, optionally with a private GitHub repo), make-public and make-private (change who can see the GitHub repo). Use when the user asks to commit, push, open, check or merge a PR, make a release, set up git, or change a repo's visibility, including "branch out, commit, push and do a PR" and Polish phrasings such as "zrób commit", "zrób push", "wypchnij to", "sprawdź PR", "zmerguj PR", "zrób release", "załóż repo", "zrób repo publiczne", "zrób repo prywatne". Prefer it over /ship and /steward for these.
---

# My GitHub flow

Talk to the user in their language. Commits, branch names, PR titles and bodies are English.

The first word of the arguments picks the subcommand. With none, ask which one.

| Subcommand | What it does | Where |
|---|---|---|
| `commit` | Privacy check, then a local commit. No push | below |
| `push` | `commit` if needed, check of everything that will be sent, push, PR | below |
| `check-pr [PR# or URL]` | Check a PR, fix, merge on approval | below |
| `release` | `develop` into `master` | below |
| `setup` | Create git, optionally with a private GitHub repo | [references/repository.md](references/repository.md) |
| `make-public`, `make-private` | Change who can see the GitHub repo | [references/repository.md](references/repository.md) |

This skill works on its own. `my-development` also calls it; what it may skip or do by itself in that case is said where it applies.

## Shared rules

- **Branches:** `develop` is the integration branch, `master` (or `main`) the release branch. If the repo has no `develop`, its default branch plays that role and there is no release step.
- **Branch names:** `features/<Name>` in PascalCase (`features/AddDockerSupport`). If the repo's existing branches (`git branch -r`) use another pattern (`feature/…`, kebab-case), follow the repo.
- **Identity:** `git config user.name` is `GallAn0nim` and `git config user.email` is the ProtonMail address. If the email is a `noreply` address or anything else, stop and ask; never change it on your own.
- **No attribution:** no `Co-Authored-By` lines, no "Generated with Claude" and no other Claude mention in commits or PRs.
- **Commit message:** one imperative line that says what changed (`Add retry to the export job`); a short body only when the reason is not obvious.
- **Merge method:** merge commits (`gh pr merge --merge`), unless the repo allows only another method.
- **Remote:** `<owner>/<repo>` comes from `git remote get-url origin`. Pass `--repo <owner>/<repo>` to every `gh` call that works on a PR.
- **Transport: SSH first.** SSH to GitHub is set up on the user's Mac (`~/.ssh/config` maps `github.com` to the user's key, passphrase in Keychain), so plain `git fetch` / `git push` / `git pull` work in Claude sessions too. If `origin` is an HTTPS URL (`https://github.com/...`), say so once and offer to switch it with `git remote set-url origin git@github.com:<owner>/<repo>.git`; switch only on a yes, and carry on either way.
- **HTTPS fallback:** only when SSH fails with `Permission denied (publickey)` or cannot connect (another machine, a cloud session, a broken key), use HTTPS with `gh` credentials, without touching the git config, and tell the user SSH failed:

  ```bash
  git -c credential.helper= -c credential.helper='!gh auth git-credential' push https://github.com/<owner>/<repo>.git "${B}:refs/heads/${B}"
  git -c credential.helper= -c credential.helper='!gh auth git-credential' fetch --prune https://github.com/<owner>/<repo>.git '+refs/heads/*:refs/remotes/origin/*'
  ```

  In zsh write `${B}:refs/...`, not `$B:refs/...` (`:r` is a zsh modifier).
- **Local mode:** a repo without a remote uses the same branches and rules, with local merges instead of PRs. Each subcommand says what changes.
- **Never** force-push, rewrite history that is on GitHub, push to `develop` or `master` directly (the first push of a new repo, in `setup` or `my-brainstorm`, is the only exception), or delete `develop`, `master` or `main`.

## Privacy check

| Called from | What is checked |
|---|---|
| `commit` | `git diff --cached`, the names of the staged files, the commit message |
| `push` | every commit that is not on GitHub yet, one by one: its diff, file names, message and author |
| `make-public` | everything that would become visible, see [references/repository.md](references/repository.md) |

Stop and show the user every hit (mask secrets: first 4 characters, then `…`) when you find:

- **Files:** `.env`, `.env.*` (except `.env.example`), `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*`, `id_ed25519*`, `credentials*`, `*secret*`, `*.local.json`, `settings.local.json`, `.credentials.json`, database dumps, files over 5 MB.
- **Keys and tokens:** `AKIA…`, `ghp_…`, `gho_…`, `github_pat_…`, `sk-ant-…`, `sk-…`, `xox[abp]-…`, `AIza…`, `-----BEGIN … PRIVATE KEY-----`, JWTs (`eyJ…\.eyJ…`), connection strings with a password, and assignments like `password|passwd|secret|token|api_key = "<non-empty literal>"`.
- **Personal data:** any e-mail address except the commit identity, `noreply` addresses and placeholder domains (`example.com`); this always covers the user's own account e-mail. Phone numbers, IBANs, PESEL numbers, card numbers.
- **Local paths:** `/Users/<name>/…`, `/home/<name>/…`, `C:\Users\<name>\…`. Use `~`, `$HOME` or a relative path instead.

After a hit, ask: remove it, add the file to `.gitignore`, or keep it on purpose. Go on only once every hit is resolved. A clean check is reported in one line.

A match that is only a pattern, placeholder or example in documentation (such as the lists above, `<token>`, `sk-…`) is not a hit: mention it in the one-line result as a false positive and go on.

## commit

One checked commit that stays on the computer.

1. **Look:** `git status`, current branch. If there is nothing to commit, say so and stop. If there is no git, offer `setup`.
2. **Pick the branch** by where you are. In local mode, read `origin/develop` as `develop`.
   - **`develop`:** fetch, propose a name from the changes (`features/<Name>`), then branch: `git switch -c features/<Name> origin/develop`; uncommitted changes move with you when they do not conflict. If local `develop` has commits that `origin/develop` lacks, stop and ask whether they belong in this PR.
   - **A feature branch:** stay without asking when the branch was made for this work (you created it earlier in this session, or `my-development` is working on it). Otherwise ask whether to stay or branch off. Branching off: ask for (or propose) the new name, and whether its PR goes into `develop` or into the current branch.
   - **`master` / `main`:** commit nothing here. Explain, and offer to carry the changes to a new `features/<Name>` from `origin/develop`.
   - **Detached HEAD or a rebase/merge in progress:** stop and explain.
3. **Stage** the intended files by name, after reading `git status`. Never stage a file you have not looked at.
4. **Check:** run the **Privacy check** on what is staged and on the message, then check the **Identity**. A hit means no commit until the user decides.
5. **Commit** with a message as in **Shared rules**. For work on an OpenSpec change, the body is one line with the change and the finished task IDs: `Tasks: <change> 2.1, 2.2`. `my-development` reads it to resume.
6. **Report** in one line: branch, commit, result of the privacy check. Push nothing.

## push

1. **Look:** `git status`, current branch, fetch. If there is nothing to commit and no unpushed commits, say so and stop. In local mode: do step 2, then say there is nowhere to push and that `check-pr` checks the branch and merges it locally on approval. Offer `setup` unless `git config --get my-github.remote` returns `none`, and stop.
2. **Commit** open changes with the **commit** steps above. With nothing to commit, skip this; if the current branch is `develop`, `master` or `main` and has unpushed commits, stop and ask how to carry them to a feature branch.
3. **Check what will be sent:** list the commits with `git rev-list HEAD --not --remotes=origin` and run the **Privacy check** on each one (`git show <sha>`), not on the combined diff: something added in one commit and removed in the next is still in the history. A commit that step 2 has just made and checked is not checked twice.
   - **A hit in an unpushed commit:** push nothing. Show it and ask. On a yes to remove it, rewrite only the unpushed commits: `git commit --amend` for the last one, else `git reset --soft <parent of the first affected commit>` and commit again in the same pieces. Confirm that the result differs only by what was removed, then check all of them again.
   - **A hit in a commit that is already on GitHub:** never rewrite it. Tell the user; for a real secret recommend replacing the key or password, because removing it from the files does not make it safe.
4. **Push** the branch (SSH with `git push -u origin <branch>`, else the HTTPS fallback). After an HTTPS push, update the remote-tracking refs with the HTTPS fetch and set the upstream: `git branch --set-upstream-to=origin/<branch>`.
5. **PR:** if the branch already has an open PR (`gh pr list --head <branch>`), report its URL; the push updated it. Otherwise `gh pr create --base <base> --head <branch>` with the commit subject as title (or a summary for several commits) and a short English body: what changed, as 2–5 bullets. The base is `develop`, unless the user chose another one in the **commit** step.
6. **Report:** branch, commits, PR link, and the one-line result of the privacy check.

## check-pr

The main question is: **is the project no worse after this merge than before it?** What runs depends on what was already checked for this exact commit, not on who calls the command.

1. **Target:** the PR from the arguments; else the open PR of the current branch; else list the open PRs (`gh pr list`) and ask which one. In local mode: the current feature branch compared with `develop` (`git diff develop...HEAD`).
2. **Read:** `gh pr view` (title, body, base, head, mergeable, checks, comments, reviews), the unresolved review threads, and `gh pr diff`. Read the repo's `CLAUDE.md` and `AGENTS.md` and any style guidance.
3. **Always check the project as a whole.** Read the code around the change, not only the diff:
   - **Maintainability:** does it add duplication, needless complexity or an unnecessary dependency?
   - **Integrity:** does it fit the architecture and conventions of the project?
   - **Compatibility:** does it break an API, data, migrations, configuration or existing features?
   - **Tests:** was any test removed, skipped or weakened?
   - **PR state:** conflicts, failing CI checks with their reason, unresolved comments, changes outside the PR's purpose. If the project has no CI, say so instead of calling it passed.
4. **Review and tests, only if this commit has not had them:**
   - **Code review** of the diff, line by line: correctness bugs, security problems, the **Privacy check**, broken repo rules, missing tests for risky logic, leftovers (debug output, commented-out code, TODOs that should not ship).
   - **The full test suite.**
   - An earlier run counts only when you know, from this session, that it covered the PR's current head commit and that the base branch has not moved since. `my-development` names the commit it reviewed and tested. In doubt, run it again.
5. **Build** (always) **and test** (per step 4) when the PR changes code. For docs, Markdown, images or comments-only edits skip both and say so in one line.
   - **Where:** in a temporary worktree, so the user's checkout and uncommitted work stay untouched: `git fetch origin pull/<n>/head:pr-<n>` (or the HTTPS fallback), `git worktree add <scratch>/pr-<n> pr-<n>`. If the base has moved, use the merge result instead (`pull/<n>/merge`). Remove the worktree and the `pr-<n>` branch afterwards. In local mode: a detached worktree of the branch.
   - **What to run**, first match wins: the commands in the repo's `CLAUDE.md`, `AGENTS.md` or README; the build and test steps in `.github/workflows/*.yml`; otherwise by project files — `package.json` (install with the lockfile's tool: `npm ci`, `pnpm install --frozen-lockfile`, `yarn install --frozen-lockfile`, `bun install`; then its `build` and `test` scripts if they exist), `*.sln` / `*.csproj` (`dotnet build`, `dotnet test`), `pyproject.toml` / `requirements*.txt` (`pytest`), `go.mod` (`go build ./...`, `go test ./...`), `Cargo.toml` (`cargo build`, `cargo test`), `pom.xml` (`mvn -B verify`), `build.gradle*` (`./gradlew build`), `Makefile` (`make`, `make test`). Build the whole solution, not only the changed project.
   - **How:** run long commands in the background and wait for them; do not start servers, deploy, run migrations against real databases, or touch anything outside the worktree. If a step needs secrets, services or tools that are missing, do not fake it: report what could not run and why.
   - **Result:** one line per step (build ok / failed; tests passed, failed, skipped). Each failure becomes a finding with its first relevant error lines.
6. **Report** one result, then the findings as a numbered list, most severe first, one or two lines each with `file:line`, then the build and test result and what was skipped because it had already passed.
   - **Ready to merge:** no open findings.
   - **Needs fixes:** findings that should be handled first.
   - **Blocked:** conflicts, a failed build, failed tests or CI, or a serious problem.
7. **Fix:**
   - **A PR `my-development` is working on in this session:** fix justified findings without asking, inside the ticket, in at most 2 rounds. Ask when a fix would change scope or behaviour.
   - **Any other PR:** ask which findings to fix (for example "1, 3" or "all" or "none").

   Where to fix:
   - If the user's checkout is on the PR's head branch and has no uncommitted changes, fix there.
   - Otherwise leave the user's checkout alone and use a worktree on the head branch: `git worktree add <scratch>/fix-<n> <head>` if a local `<head>` branch exists and is not checked out elsewhere, else `git worktree add -b <head> <scratch>/fix-<n> origin/<head>`. Remove the worktree when done.
   - For a PR from a fork, ask first: pushing to someone else's fork needs their permission.

   After the changes: run the tests, then `commit`, `push` (same branch, no new PR) and this check again.
8. **Merge only on approval:** ask "Merge PR #N into <base>?" Merge only after a clear yes in the conversation for this PR; a yes for another PR or an earlier one does not count. If the PR is not mergeable, CI checks fail, or the build or tests fail, say so and do not merge unless the user explicitly says to merge anyway.
   - **The one exception, the second PR of a ticket** (task list or archive): it merges without a new question when all of this is true: `my-development` opened it in this session after the user approved the merge of the implementation, the implementation is already merged, only files in `openspec/` and project docs changed, `openspec validate --all` passes (without `--strict`, which also fails on warnings such as a long requirement), and there are no conflicts or findings. Otherwise stop and ask.
9. **Merge and clean up**, in this order:
   1. `gh pr merge <n> --merge`.
   2. Fetch, switch to the base branch and fast-forward it (`git merge --ff-only`). Git cannot delete the branch you are on, so this comes first. If uncommitted changes block the switch, stop and say so.
   3. Delete the head branch on the remote (`git push <remote> --delete <head>`, with the HTTPS fallback), then locally (`git branch -D <head>`), and prune with a fetch. Skip the remote delete for a PR from a fork: that branch lives in another repo.
   4. Never delete `develop`, `master` or `main`.

   In local mode: `git switch develop`, `git merge --no-ff <branch>`, then `git branch -d <branch>`.
10. **Report:** merge commit, deleted branches, where the local repo is now. If the base was `develop`, mention that `release` takes it to `master`.

## release

Calling `release` is the user's approval to merge the release PR.

1. **Check:** fetch; list what is in `develop` but not in `master`: `git log --oneline --merges origin/master..origin/develop`. If there is nothing, say so and stop. If there is an open PR from `develop` into `master` already, use it.
2. **PR:** `gh pr create --base master --head develop` with title `Release: <short summary>` and body `Release of <owner>/<repo>#N (<what it brings>).`, one entry per merged PR.
3. **Merge:** if it is mergeable and checks pass, `gh pr merge <n> --merge`. Otherwise stop and report why. Never delete `develop`.
4. **Sync locally:** fetch; fast-forward the checked-out branch (`git merge --ff-only`) and the other one without switching (`git fetch . origin/develop:develop` or `git fetch . origin/master:master`). Leave uncommitted work untouched.
5. **Report:** release PR link, merge commit, and that local `master` and `develop` match the remote.

In local mode: the same list from `master..develop`, then `git switch master`, `git merge --no-ff develop -m "Release: <short summary>"` and `git switch develop`. Uncommitted changes: stop and say so.

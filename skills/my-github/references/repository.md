# Repository: setup, make-public, make-private

The **Shared rules** and the **Privacy check** in [SKILL.md](../SKILL.md) apply here too.

## setup

1. **Look:** is there git, is there a remote, is the folder empty?
   - **Git with a GitHub remote:** nothing to set up. Say so and stop.
   - **Git without a remote:** offer only the private GitHub repo, then go to step 5. If the user declines, record it as under "Local only" in step 4.
2. **No git: ask once**, in the user's language:
   > There is no git here. Set it up: (1) locally plus a private GitHub repo, (2) locally only, (3) no, stop?

   The answer covers everything below, so do not ask again about GitHub.
3. **Create:** `git init -b master`. Check the **Identity** and stop if it is wrong. Write a `.gitignore`: the base from `my-brainstorm` (`../my-brainstorm/references/templates.md`, section "Base .gitignore") plus the entries for the project's stack. Keep an existing `.gitignore` and only propose what is missing.
4. **First commit:** stage by name, run the **Privacy check**, commit on `master` (`Initialize project`), then `git switch -c develop`.
   - **Local only:** record the choice with `git config --local my-github.remote none`, so later sessions do not offer GitHub again. Do the same whenever the user turns down a GitHub repo, also when another skill offered it. The user can still run `setup` later. Report and stop here.
5. **GitHub:** use the folder name unless the user gives another.
   1. If the repo already has commits, run the **Privacy check** on all of them first (`git rev-list --all`). A hit stops the push.
   2. If there is no `develop`, ask before creating it from the default branch.
   3. `gh repo create <Name> --private --source . --remote origin`. Never create it public. If the remote is HTTPS, switch it to SSH: `git remote set-url origin git@github.com:<owner>/<Name>.git`.
   4. `git push -u origin master develop` (the repo's own release branch if it is not called `master`). This is the only direct push of these branches.
   5. Remove the local-only mark if it is there: `git config --local --unset my-github.remote`.
   6. Verify with `gh repo view <owner>/<Name> --json visibility,defaultBranchRef`.
6. **Report:** branches, the first commit, the repo link and that it is private.

## make-public

Only the user starts this. No other skill calls it.

1. **Look:** `gh repo view <owner>/<repo> --json nameWithOwner,visibility`. No GitHub repo: say so and offer `setup`. Already public: say so and stop.
2. **Privacy check of everything that becomes visible:**
   - **Files and history:** `git clone --mirror` into the scratch folder (HTTPS with the `gh` credentials if SSH fails), so that remote branches, tags and the commits of old PRs (`refs/pull/*`) are included, not only what is checked out. Check every commit: diff, file names, message, author name and email. Remove the clone afterwards.
   - **Text on GitHub:** titles, bodies and comments of PRs and issues, review comments, releases and the wiki, open and closed.
   - Work through all of it. If some part could not be checked, say which; do not call the result clean.
3. **Point out**, without blocking: unpushed work, a missing README or license, and that GitHub Actions history and logs become visible too.
4. **On a hit:** the repo stays private. Show the hits (secrets masked) and ask.
   - **A real key or password:** it has to be replaced first, wherever it is.
   - **In the current files:** fix it through the normal flow. It is still in the history, so the next point applies too.
   - **In the history or an old PR:** history on GitHub is never rewritten. Recommend a new public repo with a clean history, made only on a separate yes.
   - **In the text of a PR or issue:** offer to edit it. GitHub keeps the edit history, so for a real secret this is not enough.
   - **Harmless:** the user can keep it on purpose.
5. **Ask** with the full name: "Make `<owner>/<repo>` public? Anyone will see its code and history." Go on only after a clear yes to this question.
6. **Change and confirm:** `gh repo edit <owner>/<repo> --visibility public --accept-visibility-change-consequences`, then `gh repo view` again. Report the visibility GitHub returns.

## make-private

Only the user starts this. No other skill calls it.

1. **Look** as above. Already private: say so and stop.
2. **Say what it changes:** stars and watchers are lost, existing public forks stay public, and anyone who made a copy still has it. A key or password that was public still has to be replaced. If the repo uses GitHub Pages, mention that the site may go offline.
3. **Ask** with the full name: "Make `<owner>/<repo>` private?" Go on only after a clear yes.
4. **Change and confirm:** `gh repo edit <owner>/<repo> --visibility private --accept-visibility-change-consequences`, then `gh repo view` again.

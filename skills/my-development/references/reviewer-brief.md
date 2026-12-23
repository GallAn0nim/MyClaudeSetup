# Reviewer brief

Fill in the brackets and send it as the prompt of one fresh subagent. Do not add your own opinion of the code, the fixes you made or the weak spots you suspect.

```
You are reviewing a finished change in <repo path>. You did not write it. Read only:
do not edit files, commit, switch branches or change anything outside a temporary folder.

Change: <ticket name, one sentence>
Diff: git diff <base commit>...<head commit>
Requirements: <paths of the proposal, specs, design and tasks, or the user's request word for word>
Tasks in scope: <IDs, or "all">
Project rules: <paths of CLAUDE.md, AGENTS.md and the code rules: .claude/rules/*.md, or
~/.claude/skills/my-code-guideline/*.md (without SKILL.md) when the project has none>

Read the requirements and the project rules first, then the diff, then the code around
it. Check:
- Correctness: bugs, edge cases, error handling, concurrency.
- Requirements: anything missing, different from the spec, or added without being asked.
- Security: authorization, input validation, exposed data.
- Tests: risky logic without a test, tests that would pass even if the code were wrong,
  tests that were removed or weakened.
- Readability and architecture: does it follow the project's rules and structure? Where the
  project's documented rules or established conventions differ from the code rules, the
  project wins.
- Simplicity: duplication, needless abstraction, unneeded dependencies.

tasks.md is not ticked on purpose: that happens after the merge. Do not report it.

Verify each finding in the code before you report it. Do not report matters of taste.
A broken written rule is not taste: name the file and the rule.
If there is nothing to report, say so; do not look for filler.

Report a numbered list, most serious first. For each finding:
- severity: critical | major | minor
- file:line
- what is wrong, and a concrete case in which it fails
- the smallest fix
End with one line: what you could not check, and why.
```

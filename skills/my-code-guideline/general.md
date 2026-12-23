# General Rules

These rules apply to all code, in every language. [Back End Rules](backend.md) and [Front End Rules](frontend.md) add detail to them, including the rules for C# and TypeScript.

> **Golden Rule:** The best code is the simplest code that correctly solves the problem, explains itself, and is easy for a human to maintain.

Write for the person who opens this file in a year without knowing the task. Readable beats short, and short beats clever.

## 1. Priorities

When rules conflict, the higher one wins:

1. The user's request and the approved spec.
2. The project's own documented rules and established conventions.
3. These rules.
4. General best practices.

- A new project follows these rules in full.
- Among these files, the more specific one wins: back end and front end rules come before General Rules.
- In an existing project, new code looks like the code around it. Do not restyle old code along the way; propose it as a separate change.
- If the spec is wrong or incomplete, stop and say so. Never bend a requirement to fit the code.

## 2. Before writing code

- Read the code you are about to change and find everything the change must reach: callers, tests, configuration, contracts, documentation.
- Take the first option that fully solves the problem:
  1. No new code, because nobody asked for the feature or it already exists.
  2. A helper, component or pattern already in this codebase.
  3. The standard library or the platform.
  4. A dependency that is already installed.
  5. New code, as little as stays readable.
- Never add a dependency for something a few clear lines can do.
- For a bug, find the root cause and check every caller. Fix it once, in the shared place, not in each symptom.

## 3. Design

- **Build only what is needed now.** No options, layers, extension points or tooling for a future that may not come. Offer extras in one line; do not build them.
- **One rule, one home.** A business rule, validation or calculation lives in one place, the back end when there is one, and everything else calls it. The browser may repeat it only when both are true: it protects the back end, saves waiting or helps the user sooner; and the back end makes the same check or calculation itself, and its answer wins. A database constraint may back up a validation, but never replace it. Keeping an answer the back end already gave (a cache) is not a copy.
- **Repetition is cheaper than the wrong abstraction.** Similar-looking code that changes for different reasons stays separate. Create an abstraction for the second real use, not the first.
- **No interface, wrapper, factory or base class with one implementation,** unless the framework requires it or it isolates an external system.
- **One clear purpose** per file, class and method. Prefer composition to inheritance.
- **Organize by feature (vertical slices), not by technical layer.** Everything a feature needs lives in its own folder: entry point, logic, models, validation, settings. No project-wide `Controllers/`, `Services/` or `Models/` folders.
  - Entry points are visible at the feature's root. Add subfolders only when a feature is hard to scan.
  - A shared folder holds only what two or more features really use.
  - A feature uses another one through its service, never through its endpoints or internals.
- **Validate once, where the data enters,** and turn the input into a typed value. Code behind the boundary trusts that type and does not check or parse again.
- **Keep separate models for separate jobs.** An internal model is not also an API response.

## 4. Readability

**Names**
- Code, comments, commit messages and repository documents are in English.
- Use full words from the domain: `random`, not `rnd`; `activeIndex`, not `activeIdx`. This includes lambda parameters and public contracts such as JSON.
- `i` and `j` are fine as loop counters.
- A name says what the thing is or does. A file name says what the file holds; behaviour never hides in a file named after data.

**Values**
- No magic values: `Take(settings.IdsToMultiply)`, not `Take(3)`. The name says what the value means, not what it is (`MaxUploadBytes`, not `FiveMillion`).
- **Setting:** a value someone may want to change without touching the logic, such as a limit, page size, timeout, retry count, address or default. It lives in the application's configuration, grouped per feature in a typed object and validated at startup.
- **Named constant:** a value that is a fact and changes only together with the code, such as a format marker, a protocol value or the corners of a grid. It lives next to the code that uses it.
- `0`, `1` and an empty string may stay literal when their meaning is obvious, as in `index + 1`.

**Methods**
- A method reads top to bottom: get the data, guard against failure, happy path.
- Use guard clauses instead of nesting, and no `else` after a `return` or `throw`.
- Split a method when it does several things or mixes levels of detail, not because of its length. Extract a helper only when its name tells the reader more than the code it replaces.
- Inline handlers and callbacks with real logic become named methods.
- No hidden side effects: a method that changes something says so in its name.
- Prefer a small named type to a tuple. A tuple is fine only inside one class, with two or three named elements that are read right where they are returned: `(int row, int column)`. Never use `Item1` / `Item2`, and never put a tuple in a public signature, a collection or a contract.
- No nested ternaries, dense one-liners or tricks that need decoding.

**Comments**
- Do not explain what the code does. Rename or simplify it instead.
- Write one short line only for a *why* that names, types and tests cannot carry: a workaround for someone else's bug, a lock order that prevents a deadlock, an external requirement.
- No commented-out code, section headers, or comments about the change itself.

## 5. Formatting

- Always use braces, even for a single statement.
- The position of the opening brace is set by the language: on its own line (Allman) in C#, on the same line in TypeScript and CSS.
- One statement and one declaration per line. Never put a block on one line.
- Put a blank line before `if`, loops and `return`, unless it is the first line of a block.
- Put a blank line after a closing brace, unless another brace, `else`, `catch` or `finally` follows.
- What a formatter or linter can check belongs in its configuration.

```csharp
public ActionResult<RandomMazeResponse> Random(int? size)
{
    var result = service.GenerateRandomMaze(size);

    if (result.IsFailure)
    {
        return this.ToProblem(result.Error);
    }

    return Ok(result.Value);
}
```

## 6. Errors and safety

- An expected failure, such as invalid input, is a returned value. Exceptions are for the unexpected.
- Never swallow an error. Handle it where something useful can be done, otherwise let it travel up.
- An error message says what is wrong and, where possible, how to fix it.
- Handle failures that can really happen. No defensive checks for states that types or validation already rule out.
- Never simplify away: validation at trust boundaries, authorization, protection against data loss, accessibility, or anything the user asked for.
- Secrets and personal data never go into code, logs or commits.

## 7. Tests

- New logic that can be wrong gets a test in the same change: a branch, loop, parser, calculation, money, security, data changes. Trivial code needs none.
- A bug fix comes with a test that fails without the fix.
- Test behaviour, not implementation. A refactor should not break a test.
- A test name states the expected behaviour, and the test reads without looking elsewhere. Some repetition in tests is fine.
- Never delete, weaken or skip a test to get a green result.

## 8. Changing existing code

- Change only what the task needs, but finish it: update every caller, test, configuration entry and document that the change affects.
- Refactor for a concrete reason: a duplicated rule, a misleading name, a method that is hard to follow. "Could be nicer" is not one.
- Keep refactoring apart from behaviour changes, in its own commit or PR. Existing tests must pass, with no edits beyond imports and renamed symbols.
- Moved or merged code keeps its validation and error handling.
- Rename with language tooling, not find-and-replace. Then check strings, selectors and attribute values by hand.
- Delete code that your change made unused. Report other dead code instead of removing it.
- Optimize after measuring. Until then, avoid only the obvious waste, such as a query inside a loop.

## 9. Before calling it done

- Read the whole diff as a reviewer who did not write it. Everything in it belongs to the task.
- Ask of every new type, method, parameter and option: what breaks if I remove it? If nothing does, remove it.
- Run the checks. Never report something as working when it was not run.
- Report in a few lines: what was skipped, what was not verified, and every shortcut with its limit and when it stops being enough.

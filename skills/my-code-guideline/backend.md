---
paths:
  - "**/*.cs"
  - "**/*.csproj"
  - "**/*.slnx"
  - "**/appsettings*.json"
  - "**/Dockerfile"
  - "**/docker-compose*.yml"
  - "**/compose*.yml"
---

# Back End Rules

These rules add to [General Rules](general.md) for APIs, services and databases. Sections 1–8 hold for any stack, section 9 says how to do it in .NET, and sections 10–15 say how C# is written.

## 1. Structure of a feature

A request goes one way: **endpoint → service → database or external system**.

- **The endpoint is thin.** It reads the request, calls one service method and turns the result into a response. No business rules, queries or calculations.
- **The service holds the behaviour.** It knows nothing about HTTP: no status codes, headers or `HttpRequest`. It may take the request type of its own feature.
- **No exceptions for simple cases.** Every endpoint goes through a service, even a one-line read. One pattern everywhere is easier to follow than a few saved lines.
- Do not wrap the ORM in a repository. A query used in two places gets one named method.
- Start-up code only wires things together. Each feature registers its own endpoints, services and settings.

## 2. API contract

- Requests and responses have their own types. Never return a database entity.
- Use HTTP as intended: `GET` changes nothing, `PUT` and `DELETE` can be repeated safely.

| Situation | Status |
|---|---|
| Read or updated | `200`, or `204` without a body |
| Created | `201` |
| Invalid input | `400` |
| Not logged in / not allowed | `401` / `403` |
| Does not exist | `404` |
| Conflicts with the current state | `409` |
| Too many requests | `429` |

- Every error has the same shape: Problem Details (RFC 9457). Validation errors are keyed by the field name the client sent.
- Enums travel as text. Times are UTC in ISO 8601.
- A list that can grow has a limit or paging, and a stable order.
- Changing or removing a field breaks clients. Update every client in the same change, or add the new field beside the old one.

## 3. Validation and errors

- The service validates its input, so the rule holds for every caller: the API, an import, a background job. Do not add a second set of rules as attributes on the request type.
- Check everything about the input before changing anything, and report all invalid fields at once.
- The service returns a result: a value or an error. The error says what kind it is (invalid input, not found, conflict, not allowed) and, for invalid input, holds the messages per field.
- The endpoint handles the error with a visible `if`, not through an exception filter. One shared method turns the kind of error into the status from section 2.
- One global handler catches unexpected exceptions, logs them and answers `500` without internal details.
- A limit that is also part of the database schema, such as the maximum length of a column, is a named constant and not a setting: changing it needs a migration.
- The database protects what must never be broken: keys, uniqueness, required fields, checks. Validation in code gives the user a clear message; the constraint is the guarantee.

## 4. Data

- Changes that belong together are saved in one transaction. Keep it short: no calls to external systems and no slow work inside.
- Filter, sort, count and page in the database, not in memory. Read only the columns you need.
- No query inside a loop.
- Decide what happens when two requests change the same data. Prefer one atomic statement or a version check; use a lock when these are not enough, always in the same order.

**The migration history only grows**
- Every schema change is a new migration at the end of the chain. To undo or change something, add another migration that does it.
- Never roll back, delete, edit, reorder or squash a merged migration, and never recreate the database to get a clean history.
- A migration may still be corrected before its branch is merged, as long as it has not run on a database with real data. Once it has, the correction is a new migration.
- Dropping or renaming a table or column is allowed, as its own later migration: create → use → drop. Remove the code that uses it no later than in the same change.
- A migration that deletes data or can fail on existing data says so in the plan and the report, and a backup is made before the new version is started on real data, because starting it runs the migration.
- Migrations are applied automatically when the application starts, before it accepts requests. If one fails, the application stops with a clear message.

## 5. Async, time and external systems

- Async is for real I/O only, and then all the way through. Never fake it for CPU work and never block on it.
- Pass the cancellation token to every I/O call.
- Every call to an external system has a timeout and a defined behaviour when it fails.
- Retry only what can be repeated safely, a limited number of times.
- Work in memory is bounded: queues, caches, buffers and uploads have a maximum size.

## 6. Security

- Access is denied by default and decided in one place. An endpoint that differs says so explicitly, and a test covers it.
- Check that the user may touch this particular record, not only that they are logged in.
- Queries are parameterized. Never build SQL from text.
- Use the platform's authentication and password hashing. Never write your own.
- Login and other sensitive endpoints have a rate limit and do not reveal whether an account exists.
- Limit the size and type of everything that comes in. Do not trust a file name, content type or URL from the client.

## 7. Logging and tests

- Log what helps to explain a failure: what happened, to which record, why. Use structured fields, not text glued together.
- Log an error once, where it is handled. An invalid request from a user is not an error in the log.
- Test an endpoint through HTTP with the real database engine, because constraints, transactions and queries are part of the behaviour. No in-memory substitute.
- Test pure logic, such as parsing and calculations, with fast unit tests.
- Replace only what you do not control: external services, time and randomness.
- Each endpoint has tests for success, invalid input and missing permission; add not found and conflict where they can happen.

## 8. Docker

- Every application with a server or a database runs in Docker from the first day. `docker compose up --build` starts all of it, with nothing else to install.
- One service per job: `db`, `api`, `web`. Each has a health check, and a service waits until the one it needs is healthy.
- Images are built in stages: the final one holds only what is needed to run, and the process does not run as root.
- Pin the major version of every image; never use `latest`. Development, tests and the running application use the same database version.
- Data lives in a volume and survives a rebuild. Never run `docker compose down -v` or remove a volume without the user's permission.
- Only the entry point of the application is open to the network. The database and other internal ports are bound to `127.0.0.1`, or not published.
- Settings and secrets come from environment variables. `.env.example` is in the repository, `.env` is not, and no secret is built into an image.
- Tests never touch the volume with real data; they use their own containers.
- Keep it to Compose. No Kubernetes, registry or deployment scripts unless the user asks.

## 9. In .NET

- **Endpoints are controllers** (`[ApiController]`), one per resource, with the service injected through the primary constructor. An action has the shape shown in General Rules: call the service, guard on `IsFailure`, return `Ok`. An existing project on Minimal APIs keeps them, with the same split between endpoint and service.
- **Settings:** one options class per feature, bound to its own section, with `ValidateDataAnnotations()` and `ValidateOnStart()`. A missing section must stop the application, not leave zeros. Read it through `IOptions<T>`, never through `IConfiguration` in a service.
- **Default values** are applied by the service, not the endpoint.
- **Result:** one shared `Result<T>` with `IsFailure`, `Value` and `Error`. The controller extension `this.ToProblem(result.Error)` turns the error into Problem Details with the right status.
- **Entity Framework:** project to the response type with `Select`, or use `AsNoTracking()` for reads. Raw SQL only through the interpolated methods (`SqlQuery`, `ExecuteSqlAsync`).
- **Lifetimes:** scoped for anything that uses a `DbContext`; singleton only for shared state that is safe for parallel use.
- **Logging:** `ILogger<T>` with message templates.
- **Time:** `TimeProvider`, injected, so that tests can set it.
- **Tests:** xUnit, `WebApplicationFactory` and Testcontainers.
- **Secrets:** user secrets or environment variables. The application refuses to start without them and says which one is missing.

## 10. C#: formatting

- The opening brace goes on its own line (Allman), for every block.
- Methods, constructors and operators have a block body, even with one line. No `=>`.
- Two exceptions may use `=>`, as long as they are read at a glance: short lambdas (`row => row.Id`) and a property that calculates one simple value and fits on one line (`public bool IsFailure => Error is not null;`). Anything longer gets a block body.
- Break a long call chain with one call per line, starting with the dot.
- Break a long parameter list with one parameter per line.

## 11. C#: names

- `PascalCase` for types, methods, properties and constants; `camelCase` for parameters, locals and private fields, without an underscore.
- No `Async` suffix: the return type already says it. Use it only when a synchronous version stands next to it.
- An interface starts with `I`. A type's suffix says its job: `SortingController`, `SortingService`, `SortingOptions`, `SortRequest`, `SortResponse`.
- Full names for injected things too: `database`, not `db`; `cancellationToken`, not `ct`.

## 12. C#: types

- `record` for data that does not change: requests, responses, results of a method. `class` for behaviour and for database entities.
- One public type per file, named after it. Small records of one feature that are read together may share a file, such as `SortingModels.cs`.
- Properties are `init` or read-only unless they really have to change.
- An `enum` instead of text or numbers with a fixed set of values.
- Inject dependencies through the primary constructor. Assign one to a field only when you need a part of it: `private readonly SortingOptions limits = options.Value;`.
- File-scoped namespaces that match the folder.

## 13. C#: null

- Nullable reference types are on, and `?` tells the truth: a value that can be missing has it, others do not.
- Never silence the compiler with `!`. Check the value, or change the type so that the check is not needed. The only exception is inside an Entity Framework query, which runs as SQL.
- Compare with `is null` and `is not null`.
- Return an empty collection, not `null`.

## 14. C#: language features

- Use `var` for local variables. Write the type when the right side does not show it and it matters for understanding.
- Collection expressions (`[]`, `[.. items]`), pattern matching and raw string literals are welcome when they read better than the older form.
- A `switch` expression replaces a chain of `if` that only picks a value. With branches that do something, use `if` or a `switch` statement.
- LINQ for selecting and transforming data; a loop when there are side effects or several steps per element. No LINQ that has to be decoded.
- `await using` and `using` declarations instead of nested `using` blocks.
- `async void` never.
- Format and parse text for machines (files, protocols, keys) with `CultureInfo.InvariantCulture`.

## 15. C#: enforced by tools

The project turns on `Nullable`, `TreatWarningsAsErrors` and `EnforceCodeStyleInBuild`, and has this `.editorconfig`:

```ini
root = true

[*.cs]
indent_style = space
indent_size = 4

csharp_new_line_before_open_brace = all
csharp_prefer_braces = true
csharp_style_namespace_declarations = file_scoped
csharp_style_expression_bodied_methods = false
csharp_style_expression_bodied_constructors = false
csharp_style_expression_bodied_operators = false
csharp_style_expression_bodied_local_functions = false

dotnet_diagnostic.IDE0011.severity = warning
dotnet_diagnostic.IDE0021.severity = warning
dotnet_diagnostic.IDE0022.severity = warning
dotnet_diagnostic.IDE0023.severity = warning
dotnet_diagnostic.IDE0024.severity = warning
dotnet_diagnostic.IDE0055.severity = warning
dotnet_diagnostic.IDE0061.severity = warning
dotnet_diagnostic.IDE0161.severity = warning

[**/Migrations/*.cs]
generated_code = true
```

Migrations are generated, so they are exempt: a classic one would otherwise break the build. Blank lines, names and the choice of types are not checked by these rules, so they are checked in review.

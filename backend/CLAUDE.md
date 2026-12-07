# Backend instructions (`backend/`)

Architecture rules for all backend code, on top of the root `CLAUDE.md`. If a rule here
conflicts with the requirements or an approved spec, the requirements and the spec win. Raise
the conflict in your report.

## 0. The ground rule: quality within the project's constraints

Build for reliability, security and maintainability first, then availability, performance and
scalability, within the constraints in the root `CLAUDE.md`.

- Do not optimise speculatively. Design so nothing blocks scaling later, and write the scaling
  path down in the design document instead of building it.
- A pattern or abstraction must earn its place. If you cannot say in one sentence which problem
  it solves in *this* code, leave it out. "It is a best practice" is not a reason.

## 1. Before implementing (always)

1. **Inspect first.** Before editing, read the code related to the change: the modules on the
   call path, their tests, the migrations they rely on, and the spec. Do not edit a file you
   have not read.
2. **Explain how it works today, before the first edit.** Write a short explanation: which
   files, the flow (request, use case, repository, database), the contracts (types, routes,
   error codes), and the invariants involved. It goes first in your report ("Before"), so the
   reviewer can check that your understanding was right.
3. **Change toward the goal, and keep the rest intact:**
   - **Layout**: the file and folder structure and module boundaries. Do not move or rename
     files as a side effect.
   - **Copy**: user-facing text, including error messages and codes, API field names and log
     event names.
   - **Design**: API shapes, the architecture in this file, and patterns already in use.

   If the goal truly requires changing one of these, change it on purpose and as little as
   possible, and say what changed and why in your report. Contract changes go through the spec
   first.
4. **List the edge cases that apply**, and give each one a test:
   - **Input and boundaries:** empty collections, null or missing values, zero and negative
     numbers, maximum lengths, Unicode and special characters, malformed payloads.
   - **State and concurrency:** duplicate or retried requests (idempotency), races,
     out-of-order events, invalid state transitions.
   - **External dependencies:** timeouts, rate limits (429), partial failures, malformed
     responses, unavailable storage.
   - **Time:** time zones, clock skew, daylight-saving changes, leap dates.
   - **Security:** missing permissions, cross-tenant access, injection.

## 2. Layers and the dependency rule

```text
backend/
  domain/        Pure code. Entities, value objects, state machines, policies, domain errors.
                 No I/O, no framework, no database driver, no system clock.
  application/   Use cases. Each orchestrates one transaction through ports (interfaces).
                 No HTTP, no SQL.
  infra/         Adapters that implement the ports: repositories, unit of work, queues,
                 clients of external systems, clock, id generator.
  http/          HTTP adapter: routes, request schemas, error mapping, DTO <-> domain mapping.
  app            Composition root: the only place that builds concrete objects and wires them.
  server         Process entry point.
```

Dependencies point inward only: `http` and `infra` depend on `application` and `domain`;
`application` depends on `domain` and on port interfaces it owns; `domain` depends on nothing.

## 3. Design choices

Use any principle or pattern that earns its place (section 0). These choices are fixed:

- A route handler parses, calls one use case and maps the result. It holds no business rules.
- One repository per aggregate, mapping rows to domain objects in one place. Ports are small
  and shaped by their consumer: no god "Database" interface.
- State machines are tables: a new transition is a table entry, not a new `if`.
- Dependency injection with plain functions, no container. No service locators or imported
  module-level instances. Singletons are created once in the composition root.
- A strategy interface needs more than one real implementation.
- Test fakes honour the port's contract, including its errors.

## 4. Queues, events and notifications

- **State that must survive a crash lives in the datastore**, not in memory: work queues, retry
  counters, next-attempt times.
- **An event that must not be lost is written in the same transaction as the change it
  describes** (a transactional outbox), and published afterwards by a worker. Delivery is at
  least once; a stable event id lets consumers deduplicate.
- **External systems are called outside transactions**, and only for committed data.
- **In-process notifications are hints, never the source of truth.** Emit them only after the
  commit. If one is lost, a periodic poll catches up. A listener's failure is logged, never
  thrown back into the request that committed.

## 5. Quality attributes: concrete rules

### Reliability

- Enforce invariants twice: in the domain (a clear error) and in the datastore (constraints),
  so a bug fails loudly instead of corrupting data.
- Every operation a client may retry is idempotent.

### Availability

- An outage of a dependency does not fail requests that do not strictly need it.
- Shut down gracefully: stop accepting requests, stop background work safely, then close the
  datastore.
- The health endpoint stays cheap and touches no external system.

### Performance

- Keep transactions short: no network calls, no timers, no heavy work inside them.
- Every query that filters or sorts has an index. Avoid N+1 queries.
- Lists are always paginated, with bounded limits. Batches are bounded.

### Security

- Validate every request body, parameter and query against a schema: no unknown properties,
  length limits, numeric bounds. Never trust the input type.
- Queries use bound parameters only. Never build a query by concatenating input.
- Error responses never leak stack traces, queries or internal messages.
- Authentication and authorisation follow the spec. If they are out of scope, record that as a
  known gap; do not add a half-implemented version.

### Maintainability

- Time, ids and randomness are injected. No direct calls to the system clock or a random
  source in the domain or application layers.
- Keep each function small.

## 6. Error handling, observability and redaction (always)

### 6.1 Handle exceptions cleanly

- **Typed errors only.** Every expected failure is a class with a `code`, an HTTP status, a
  safe `message` and optional safe `details`. Never throw strings or a bare error for an
  expected case.
- **Catch only where you can act.** Re-throw with the cause attached to add context. An empty
  `catch` is forbidden. The one exception is a documented best-effort path, and even that logs
  a warning.
- **One mapping point.** Errors become HTTP responses in one error handler. Route handlers
  contain no mapping `try/catch`.
- **Unknown errors** become a generic 500. The client gets the code, a generic message and the
  error ids. The full error goes only to the server log.
- **Background work never crashes the process.** A worker catches errors per item, records
  them, backs off, and keeps running. An unhandled rejection or exception is logged as fatal,
  then the process shuts down gracefully.

### 6.2 Unique identifiers for errors

| Identifier | Unique per | Example | Purpose |
|---|---|---|---|
| `code` | error **type**, stable forever | `ORDER_INVALID_TRANSITION` | Clients branch on it; docs and alerts reference it |
| `errorId` | error **occurrence** | `err_<uuid>` | Correlates a client's report with exactly one log line |

- All codes live in one catalog: code, HTTP status and a one-line description. A test fails if
  a code is duplicated or an error uses a code that is not in the catalog.
- Codes are `SCREAMING_SNAKE`, prefixed by area. Once published, a code is never renamed or
  reused.
- Every response carries a request id header. Error bodies include it, and so does every log
  line for that request.

### 6.3 Observability

- Use the framework's structured logger. No `console.log`.
- Every log line is structured, with an `event` field naming what happened and the relevant
  ids.
- Levels: `info` for state changes and worker outcomes; `warn` for retries, client misuse and
  best-effort failures; `error` for unexpected errors; `fatal` for process-ending errors.
- Log durations for requests and for batches of background work.

### 6.4 Obfuscate sensitive information

Sensitive means personal data (names, addresses, contact details) and any credential, token or
`authorization` or `cookie` header. The spec lists the sensitive fields of each feature.

- **Redact centrally**, in the logger's configuration. Do not rely on every call site
  remembering.
- Never log full request or response bodies. Log ids and states.
- Never put sensitive values into error messages. Values that fail validation are not echoed
  back; only the field name and the rule that failed are.
- A test captures the log output of a full flow and asserts that no sensitive value appears.

## 7. Report when done

Return, in this order:

0. **Before:** how the related code worked before your change, as you wrote it before editing.
1. **Done:** behaviours implemented, each with the test that covers it and the failure seen
   before the code existed. Anything existing you had to change, with the reason.
2. **Review requests:** each change the reviewer asked for, done or refused, with a one-line
   reason. Write "none" if there were none.
3. **Check:** the result of the check command (pass, or the exact failure).
4. **Spec gaps and open questions:** anything you could not decide.
5. **Needs from others:** shared-file changes, API details the frontend must know, and
   dependency requests (the package, the version, why, and the alternative without it).
6. **Not verified:** what you did not run or could not check.

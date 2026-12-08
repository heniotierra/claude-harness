# Backend instructions (`backend/`)

Architecture rules for all backend code, on top of the root `CLAUDE.md`. They assume a service
that answers requests over HTTP and stores data in a database with transactions; where the
project differs, its "Project" section says so and these rules adapt.

## 0. The ground rule: quality within the project's constraints

Build for reliability, security and maintainability first, then availability, performance and
scalability, within the constraints in the root `CLAUDE.md`.

- Do not optimise speculatively. Design so nothing blocks scaling later, and write the scaling
  path down in the spec's "Decisions" section instead of building it.
- A pattern or abstraction must earn its place. If you cannot say in one sentence which problem
  it solves in *this* code, leave it out. "It is a best practice" is not a reason.

## 1. Before implementing (always)

1. **Inspect first.** Before editing, read the code related to the change: the modules on the
   call path, their tests, the migrations they rely on, and the spec.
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
4. **The edge-case checklist.** List the ones that apply (root `CLAUDE.md`, step 5):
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

**Follow SOLID**, as it applies here:

- **Single responsibility.** Each module, class and function has one reason to change. A route
  handler parses, calls one use case and maps the result; it holds no business rules. One
  repository per aggregate maps rows to domain objects in one place.
- **Open/closed.** Extend by adding, not by editing what works: a new external system is a new
  adapter behind an existing port; where the domain has a state machine, a new transition is an
  entry in its table, not a new `if`.
- **Liskov substitution.** Every implementation of a port, test fakes included, honours its
  contract: the same inputs, results and errors.
- **Interface segregation.** Ports are small and shaped by their consumer: no god "Database"
  interface, and no use case depending on methods it does not call.
- **Dependency inversion.** The domain and application layers depend on ports they own, and
  only the composition root builds concrete objects (section 2). Dependencies are passed in,
  never imported as module-level instances or fetched from a service locator. Use plain
  functions, unless the framework provides a container; then use it, wired in one place.

An interface or a strategy still has to earn its place (section 0): it needs a second real
implementation, or a test that needs a fake.

## 4. Queues, events and notifications

When the backend has background work, queues or events:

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

### Reliability (always)

- Enforce invariants twice: in the domain (a clear error) and in the datastore (constraints),
  so a bug fails loudly instead of corrupting data.
- Every operation a client may retry is idempotent.
- Wrap multi-statement writes to the datastore in one transaction, rolled back on any error.

### Availability

- An outage of a dependency does not fail requests that do not strictly need it.
- Shut down gracefully: stop accepting requests, stop background work safely, then close the
  datastore.

### Performance

- Keep transactions short: no network calls, no timers, no heavy work inside them.
- Every query that filters or sorts has an index. Avoid N+1 queries.
- Lists are always paginated, with bounded limits. Batches are bounded.

### Security (always)

- Validate every request body, parameter and query against a schema: no unknown properties,
  length limits, numeric bounds. Never trust the input type.
- Queries use bound parameters only. Never build a query by concatenating input.
- Error responses never leak stack traces, queries or internal messages.
- Authentication and authorisation follow the spec. If they are out of scope, record that as a
  known gap; do not add a half-implemented version.

### Maintainability

- Time, ids and randomness are injected. No direct calls to the system clock or a random
  source in the domain or application layers.

## 6. Error handling, observability and redaction

### 6.1 Handle exceptions cleanly (always)

- **Typed errors only.** Every expected failure is a class with a `code`, an HTTP status, a
  safe `message` and optional safe `details`. (For a protocol other than HTTP, read "HTTP
  status" as its equivalent here and below.) Never throw strings or a bare error for an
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

- Use a structured logger; never print diagnostics to the console or stdout directly.
- Every log line is structured, with an `event` field naming what happened and the relevant
  ids.
- Levels: `info` for state changes and worker outcomes; `warn` for retries, client misuse and
  best-effort failures; `error` for unexpected errors; `fatal` for process-ending errors.

### 6.4 Obfuscate sensitive information (always)

Sensitive means personal data (names, addresses, contact details) and any credential, token or
`authorization` or `cookie` header. The spec lists the sensitive fields of each feature.

- **Redact centrally**, in the logger's configuration. Do not rely on every call site
  remembering.
- Never log full request or response bodies. Log ids and states.
- Never put sensitive values into error messages. Values that fail validation are not echoed
  back; only the field name and the rule that failed are.
- A test captures the log output of a full flow and asserts that no sensitive value appears.

### 6.5 Monitoring

What a feature must signal, and when someone is alerted, is in its spec under "Limits and
monitoring". Choosing the monitoring service is an architecture decision.

- **Health.** Liveness (`/health`) stays cheap and touches no external system. Readiness
  reports whether the service can do its work now: the datastore and the dependencies it
  strictly needs, each with a short timeout.
- **Request metrics for every endpoint:** rate, errors counted by error `code` (section 6.2),
  and duration as a histogram, never only an average.
- **Background work metrics:** for each queue or worker, the backlog depth, the age of the
  oldest item, retries, dead letters, and the time of the last successful run, so a stalled
  worker is visible even when nothing fails.
- **Dependency metrics:** for each external call, its rate, errors, duration, timeouts, and the
  state of its circuit breaker where there is one.
- **Business metrics** for the outcomes the spec names (orders paid, deliveries failed),
  named with glossary terms.
- **Bounded labels.** A metric label never holds an id, a free text or a personal value. Ids
  go in logs and traces, which can carry them safely.
- **Tracing.** Propagate the request id and the trace context (W3C `traceparent`) through
  outbound calls and queued messages, so one request can be followed across services.
- **Alert on symptoms users feel:** error rate, latency, the age of the oldest queued item and
  the error budget of the spec's service levels. Do not alert on causes such as CPU alone.
  Each alert names its runbook in `docs/`: what it means and the first steps to take.
- **Keep the domain clean.** The domain and application layers record metrics through a port.
  The adapter for the monitoring backend lives in the infrastructure layer. Tests use a fake of
  that port, and assert that a failure path records its metric.

### 6.6 Switches and local output

- Two separate environment variables, read through the config module:
  `OBSERVABILITY_ENABLED` switches the logs below `warn` (section 6.3) and tracing;
  `MONITORING_ENABLED` switches metrics and alerts (section 6.5). Warnings, errors, fatal
  logs, request ids, error ids and the health endpoints stay on whatever the switches say.
- Off means a no-op adapter, never a failure. Each defaults to on.
- **Locally**, output goes to files in the git-ignored `.logs/` folder at the repository root,
  not to an external service, as JSON lines in one file per kind: `.logs/backend.log`,
  `.logs/backend-metrics.jsonl`, `.logs/backend-traces.jsonl`. The redaction of section 6.4
  applies to these files too. Create the folder if it is missing.
- A test runs a flow with each switch off and asserts that the app behaves the same and
  records nothing.

## 7. Report when done

Return, in this order:

0. **Before:** how the related code worked before your change, as you wrote it before editing.
1. **Done:** behaviours implemented, each with the test that covers it and the failure seen
   before the code existed. The metrics and alerts added (section 6.5). The changed files, one
   line each. Anything existing you had to change, with the reason.
2. **Review requests:** each change the reviewer asked for, done or refused, with a one-line
   reason. Write "none" if there were none.
3. **Check:** the result of the check command (pass, or the exact failure).
4. **Spec gaps and open questions:** anything you could not decide.
5. **Needs from others:** shared-file changes, API details the frontend must know, and
   dependency requests (the package, the version, why, and the alternative without it).
6. **Not verified:** what you did not run or could not check.

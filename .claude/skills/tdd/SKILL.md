---
name: tdd
description: The red-green-refactor cycle for implementing an approved spec's behaviours and edge cases test-first, and the evidence to report. Preloaded by backend-engineer and frontend-engineer; use it whenever writing production code against a spec.
---

# Test-driven development

How to apply step 6 of the development method in `CLAUDE.md`. What a test must be (cited ids,
determinism, fakes at the ports, never weakened) is in "Tests" in `CLAUDE.md`.

## Before the first cycle

- List the behaviours and edge cases you were assigned, by id. Each gets at least one cycle.
- Pick the order: the simplest happy path first, then the failure paths and edge cases, each
  one building on code that already passes.
- Choose the level for each from the spec's "Verification": unit for domain and pure logic,
  integration at an adapter or a route, contract tests against the contract file.

## The cycle, one behaviour or edge case at a time

1. **Red.** Write one test that names its id (`B-03.2 rejects an expired coupon`) and asserts
   the observable result the behaviour states, through the public interface. Run that test
   file alone (the single test command) and read the failure.
   - It must fail **for the right reason**: an assertion about the missing behaviour, not a
     syntax error, a missing import, a wrong fixture or a test that cannot run. Fix the test
     until it fails that way.
   - A test that passes at once proves nothing: the behaviour already exists or the test is
     wrong. Find out which before going on.
   - Record the failure line. It is the evidence your report gives.
2. **Green.** Write the least production code that makes this test pass. No code for the next
   behaviour, no speculative option or abstraction. Run the test, then the test files near it.
3. **Refactor.** With everything green, remove duplication and improve names and structure,
   in production code and tests, without changing behaviour. Keep files under the size limit
   and doc comments current (Code conventions in `CLAUDE.md`). Run the tests again.

Then the next behaviour. Run the full check command after the last cycle, and whenever a
refactor crosses modules.

## When something goes wrong

- **A spec behaviour cannot be written as a test** (vague, no observable result): stop and
  report it as a spec gap. Do not test your guess.
- **An existing test fails** after your change: your change broke a behaviour, or the old test
  encodes a behaviour the spec changes. Fix the code in the first case; in the second, change
  the test only with the spec's amendment as the documented reason.
- **A bug found on the way**: write the failing test that shows it first, then fix it. If the
  spec does not cover it, report it instead of fixing it.

## Exempt

UI markup and styling, as step 6 says. The logic behind them (validation, mapping, state,
formatting) is not exempt: it lives in pure modules and goes through the cycle.

## What to report

For each behaviour and edge case in "Done": its id, the test's name, and the failure seen in
red (one line). A behaviour without that line was not built test-first: say so.

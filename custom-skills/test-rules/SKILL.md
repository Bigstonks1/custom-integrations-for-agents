---
name: test-rules
description: Rules for writing, reviewing and pruning automated tests (unit, integration, component, end-to-end), including Arrange-Act-Assert layout, what earns a test, mocking, and a TDD loop for bug fixes. Use when adding or changing tests, fixing a bug with a regression test, or reviewing a test suite.
---

# Test rules

## What earns a test

A test earns its place only if it can fail for a plausible real bug that a user or caller would see. If you cannot name that bug, do not write the test.

Do not test:
- tautologies (the expected value comes from the code under test, or from data the test built itself);
- implementation details (private helpers, internal call order, intermediate data);
- near-duplicates of another test;
- glue code with no decisions in it;
- someone else's library or framework.

Prefer no new test over a bad test.

## Test behavior, not implementation

Drive the code through its public interface with a concrete input. Assert on what callers can observe: return values, raised errors, state they can read back, and what an external system receives.

Check each test against two imagined edits:
1. **Break the behavior** (wrong value, skipped or doubled effect). The test must fail.
2. **Change the internals and keep every result.** The test must still pass.

Also:
- Derive the expected value from the requirement, and write it as a literal.
- Pair "this never happens" with a case where it does happen.
- Assert the error type callers branch on, not the message text.

## Layout: Arrange, Act, Assert

```python
def test_a_discarded_person_is_not_saved():
    # Arrange
    draft = make_draft(people=["Ana", "Ben"])
    # Act
    result = resolve(draft, discard=["Ben"])
    # Assert
    assert result.saved == ["Ana"]
```

- One Act: one state-changing call.
- Blank lines between the three parts. The `# Arrange / Act / Assert` labels are optional.
- A test that acts and asserts several times is usually several tests. A sequence is fine when the behavior is the sequence (for example, events into a reducer).
- Several asserts on one result are fine.
- Clean up anything the test changed outside itself.
- Name the test after the behavior, not the function: `test_a_discarded_person_is_not_saved`, not `test_resolve_2`.

## Mocks

Mock only at system boundaries: external APIs, time, randomness, and the file system or database when a real one is not practical. Never mock your own modules or classes. If a unit is hard to test without mocking an internal, change its interface: pass dependencies in, and return results instead of causing side effects. Prefer a real local instance (a test database, a dev server) to a mock.

## Repetition

- Use table-driven tests (`pytest.mark.parametrize`, `test.each`) for pure functions with many cases.
- Use a small `setup(overrides)` factory when setup hides what differs between tests. Each test passes only the values that matter to it.
- Do not abstract early. A reader must see what differs between two tests, and why.

## Which kind of test

- Most confidence per cost comes from integration tests through real interfaces.
- UI logic goes in pure functions or reducers, tested without rendering (see the `react-state` skill).
- Component tests are rare: only for wiring and browser-only behavior. Run them in a real browser when the project supports it.
- End-to-end tests cover the few journeys that must never break.
- When you merge shallow modules into a deep one, replace their tests with tests at the new interface. Delete the old ones. See `module-design/references/deepening.md`.

## TDD loop for a bug fix

Use it when the request asks for a test, or the bug has a cheap, obvious test path. If only production state shows the bug, no test can catch it: use the nearest real check (a script, a reproduction command, browser automation) and say so.

1. State the intended behavior, the current behavior and the smallest reproduction. Prove the cause first (the `root-cause` skill).
2. Pick the narrowest existing test layer for that code path.
3. Write one focused test that encodes the intended behavior.
4. Run it. It must fail **for the intended reason**. If not, fix the test first.
5. Make the smallest production change that removes the cause, not only the symptom.
6. Run it again, then the nearby tests.

### An expensive test

The only test that can catch the bug needs a broad setup, many fakes or slow infrastructure. Say what it costs to write and to run. Then ask the user: write it, or prove the fix with the nearest real check. In full automation, write it.

### New features

Agree the interface ("seams") with the user first, then do one vertical slice at a time, red then green. Do not write all tests first.

Never change a test only to match a wrong implementation. Never weaken an assertion unless the required behavior changed, and say why.

## Prune tests

Use this when the user asks to clean up tests, or when a test you read breaks "What earns a test". Look only at the tests of the task, unless the user asks for the whole suite.

1. Name the real bug that the test can catch. If you can name one, keep the test.
2. Prove the problem. Work in a copy, or undo each trial edit.
   - **Tautology:** break the behavior that the test names. The test still passes.
   - **Near-duplicate:** break the behavior. Both tests fail for the same reason, and the second one has no case of its own.
   - **Implementation detail:** change the internals and keep every result. The test fails.
   - **Glue code or a library:** name the code that the test runs. No line of it is a decision of this project.
3. If no other test protects a behavior that matters, correct the test. Do not delete it.
4. Show one list: the test, the reason, the proof, and "delete" or "correct". Ask the user before you delete a test.
5. Run the remaining tests after the change.

In full automation, delete only a test that git has in a commit and that has a proof. Name each one in the report. A run of `software-factory` is different: it deletes no test, and lists them in its summary.

A slow test, or a test that fails only sometimes, is not a reason to delete it. Find the cause.

## Report

Name the test that failed before the fix, and the failure. Name the run that passes after. If you could not show a failure first, say why, and name the check you used instead.

## Sources

- Matt Pocock: `tdd` skill (github.com/mattpocock/skills, MIT); course-video-manager `TESTING_STANDARDS.md`.
- Lauren Tan: pstack `tdd` and `principle-test-behavior-not-implementation` (github.com/cursor/plugins, MIT).
- Bill Wake, "3A: Arrange, Act, Assert" (xp123.com); pytest "Anatomy of a test".
- Kent C. Dodds, "Write tests. Not too many. Mostly integration." and "AHA Testing".
- Rewritten in our own words.

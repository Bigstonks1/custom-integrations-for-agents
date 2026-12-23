# Tickets and briefs

Write in STE. Use the terms of `GLOSSARY.md`, if there is one. A subagent does not see this conversation, and it cannot ask the user. Give it paths to read, not copies of the text.

## Ticket file

`.factory/runs/<run>/tickets/<id>.md`. The script refuses a plan if a ticket has no line that starts with `- [ ] `.

```markdown
# <id>: <what a user can do after this ticket>

**Why:** <the part of spec.md that it serves>
**Build:** <the behaviour, from the user's side, through all the layers>
**Not in this ticket:** <what a builder could add by mistake>

## Acceptance criteria
- [ ] Given <start>, when <one action>, then <result that a person can see or measure>.
- [ ] <What must not change.>
```

Do not name files or lines. They change while other tickets land. Exception: a type or a state model that an ab-test picked.

## Builder brief

```
Build one ticket. Work only in this worktree: <path>. Branch: <branch>.
Read first: <spec.md>, <ticket file>, CLAUDE.md of the project.
Prepare: <command>. Checks that must pass: <commands>.
Follow the rules in <skills folder>/design-pattern-tan-pocock/SKILL.md, steps 2 to 6. Do not ask its questions: nobody can answer.
<Second or third try: the last try failed because <reason>. Read the work in the worktree first. Keep what is good.>

1. Merge <run branch> into your branch.
2. Write a test for the first criterion, and see it fail. Make it pass. Then the next criterion.
3. Do not make a check weaker: no skipped tests, no changed limits, no new ignore rules.
4. Run all the checks. Commit everything. Do not push, and do not touch other branches or worktrees.
5. If you cannot finish, stop and say why. Do not make a part look done.

Return: done or not done / what changed / which test proves each criterion / choices that the ticket did not make / risks.
```

## Checker brief

```
Check one ticket that another agent built. Do not change files. Worktree: <path>.
Read: <ticket file>, <spec.md>, and the change: git diff <run branch>...<branch>
The project checks passed already. Do not trust the report of the builder: look yourself.

accept: for each acceptance criterion, run or read what proves it. Say pass or fail, and what you saw.
Would the test fail if the behaviour was wrong? A criterion with no proof fails.
<review, if it is on:> Look for bugs, missing error cases, security problems, code outside the ticket, weaker checks,
and breaks of the rules in <skills folder>/design-pattern-tan-pocock/SKILL.md that apply to these files.

Fail the ticket only for something that you can show: a failed run, a wrong result, a line with its effect.
Taste is a note, not a failure.

Return: accept pass or fail, with one line for each criterion / review pass or fail / for each problem: file, what happens, how to see it / notes.
```

One checker can do `accept` and `review` together. For a risky ticket (sign-in, payments, deleted data), use two.

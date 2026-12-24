# Ticket and report format

Write in STE (the `ste-writing` skill). Use the glossary terms. Replace each `<...>`.

## Ticket

````markdown
# <What goes wrong, and when>

**Severity:** <level>: <one-sentence reason>
**Priority:** <level that the user confirmed>
**Status:** <open, or "not reproduced">
**Related:** <Links to a closed ticket or a blocking ticket. Leave this line out if there are none.>

## User story
As a <kind of user>, I want <what the user wants to do>, so that <why it matters to them>.

## Bug
**Environment:** <app version or commit, browser or OS, screen size, role, flags>

**Steps to reproduce**
1. <Start condition, with the data that is necessary>
2. <One action>

**Expected result:** <what must happen> (<source: the spec, ticket, doc or test, or "confirmed by the user">)

**Actual result:** <what happened>

**Reproduced:** <n> of <n> tries <For "not reproduced": "seen one time, and then 0 of <n> tries".>

**Evidence:** <What you saw, with short log lines.> File: `<path>`

## Acceptance criteria
- [ ] Given <start condition>, when <one action>, then <result that a person can see or measure>.
- [ ] <A rule that does not fit Given/When/Then, as one sentence that is true or false.>
````

For a local file, use the name `<NN>-<short-title>.md`. For a tracker, put severity, priority, status and links in its own fields. Leave a line out of the text only if the tracker has a field for it.

### Rules

- **Title:** the behavior, not the cause. "Checkout shows success when the card is declined", not "Fix `applyPayment`".
- **User story:** name a real kind of user of this app, not "a user". If one cause harms two kinds of user, write two stories.
- **Steps:** a person who does not know the app can follow them.
- **Expected result:** if the failure is clear and has no source, write "clear failure" as the source.
- **Comment rules:** as in the `comment-rules` skill, describe behavior, and say each thing one time. Do not tell the story of how you found the bug.
- **Code:** do not put file paths or line numbers of product code in the ticket, because they go out of date. If you proved the cause, put it in the session report.
- **Secrets:** remove passwords, tokens and personal data from the text and the logs.
- **Evidence files:** other people cannot open a local path. Write what you saw in the text. Tell the user which files to attach.

### Acceptance criteria

- The first criterion is the correct behavior for the steps in the ticket.
- Add one for each other effect that must be true, for example "no order is created".
- Add one for behavior near the bug that must not change, if the fix can break it.
- Each criterion has one action, and a clear pass or fail result. "Works correctly" and "is fast" are not criteria.
- Say what must be true, not how to build it.

### Severity

Severity is the impact. Priority is how soon to fix it. Use this scale only if the tracker has none:

| Level | Use it when |
|---|---|
| **critical** | Data is lost or exposed, or most users cannot use the app. |
| **high** | A main feature does not work, and there is no other way to do the task. |
| **medium** | A feature is wrong, but there is another way to do the task, or few users see it. |
| **low** | The task still works. The problem is in text, look or a rare case. |

## Session report

````markdown
# QA: <target>, <YYYY-MM-DD>

Commit: `<short sha>`. <Add "With uncommitted changes." if true.> Harness: `verify-<app>`. Testers: <n>.

| Feature | Verdict | Cases run | Cases blocked | Tickets |
|---|---|---|---|---|
| <name> | <pass, fail or blocked> | <n> | <n> | <links> |

## Cases
<For each feature: each case, its expected result, its actual result and its evidence path.>

## Explored
<What the testers tried outside the plan.>

## Causes
| Ticket | Status | Cause | Proof |
|---|---|---|---|
| <ticket> | proven | `<file>:<line>` <what it does wrong> | <what you saw that proves it> |
| <ticket> | not proven | <the best idea, or empty> | <what you tried> |

## Not reproduced
<What was seen, the steps, the number of tries, and the evidence path.>

## Decided at the review
<Each unclear behavior, and what the user said. Write "open" if the user did not decide.>

## Not tested
<Blocked cases with the missing prerequisite, and parts that nobody tried.>

## Other observations
<For example, a difference from the map, or an accessibility problem.>
````

Remove a section if it has nothing in it. Always keep "Causes" and "Not tested". If there is no ticket, write "No ticket." under "Causes", without the table. A ticket that is not reproduced has the status **not proven** there.

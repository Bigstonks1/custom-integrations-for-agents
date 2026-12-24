---
name: root-cause
description: Find and prove the cause of a bug before you fix it, and fix the cause and not the symptom. Use when something is broken, fails, crashes, is flaky or got slower, when a test or a build fails and the reason is not obvious, when a fix did not work, or when a change adds a retry, a delay, a swallowed error or a special case to make a failure go away.
---

# Root cause

The **cause** is the first place where the code did something wrong, or did not handle a state that it must handle. The **symptom** is where you saw it. Fix the cause. A change that only hides the symptom is a **workaround**.

For a failure whose message names the exact mistake (a typo, a missing import), skip steps 2 and 3. Correct the mistake, and do steps 5 and 6.

## 1. Reproduce it

Get one command or one list of steps that fails because of this bug. Run it, and keep the output.

- It must show the symptom that was reported, not a different failure near it.
- Remove each input, step and setting that is not necessary. Run it again after each one.
- **It fails only sometimes:** repeat it many times, add load, or fix the clock and the random seed, until it fails often.
- **You cannot make it fail:** stop. Say what you tried, and what you need: access, a log, or permission to add logging. Do not write a fix for a failure that you cannot see.

Remove secrets from each output that you save or show.

## 2. Trace it back

Start at the symptom. Read the full error. Find the wrong value or state, and ask where it came from. Go back one step at a time, until the state before a step is correct and the state after it is wrong. That step is the cause.

- Read the real values with a debugger or a log. Give each temporary log one tag, such as `[DEBUG-a4f2]`.
- If it worked before, find the change that broke it: `git log` for the area, or `git bisect`.
- If a similar part works, compare the two.
- For slow code, measure first.

Do not stop at a fixed number of "why" questions. Stop at a wrong decision in the code. A bug can need two conditions together: name both.

## 3. Prove it

1. Write two or more possible causes. The first idea often looks correct and is wrong.
2. For each one, write what you will see if it is true: "If X is the cause, then Y happens when I change Z."
3. Test the predictions, one change at a time. Undo each change that proved nothing.

The cause is **proven** when its prediction came true, and the others are ruled out. "Probably" is not proven. If you cannot prove it, say **not proven**, and give the best idea as an idea.

**Stop here if the task is only to find the cause**, for example in a `qa` session.

## 4. Fix it at the cause

First ask: **can the state that caused the symptom exist in a correct program?**

- **Yes** (the network is down, the user sends an empty form): handle it, at the place that did not handle it.
- **No** (an ID is missing after sign-in): do not add a check for it. Find what made that state, and correct that.

These usually hide a cause:

- an empty `catch`
- a retry, a delay or a longer time limit
- a default for a value that must exist
- a special case for one input
- a changed test

Use one only for a state that can correctly exist, and name that state.

Then:

1. Write the test first, at a place that runs the real path of the bug. See it fail for the right reason (the `test-rules` skill). If the only possible test is expensive, follow [An expensive test](../test-rules/SKILL.md#an-expensive-test) first.
2. Make the smallest change that removes the cause. Add nothing that "can also help".
3. Search for the same fault in other places. Correct each one, or report it.
4. Ask what the bug already damaged: saved data, sent messages, wrong totals. A fix in the code does not repair them. Repair them if the task includes it. If not, report them, because the user can still see the symptom.

If no test can reach the bug, that is a finding about the design. Report it, and suggest `/improve-codebase-architecture`.

**After three fixes that did not work, stop.** The design is probably wrong, not the last line. Tell the user what each try showed.

## 5. Check it

1. Run the command from step 1 again, in its first form. It must pass.
2. Run the other tests.
3. Remove the temporary logs: search for the tag.
4. Say in the commit message what the cause was.

## 6. Say what you found

Give the symptom, the cause with its file and line, the proof, and the fix. If another agent or a script must check it, write a cause note as [`references/cause-note.md`](references/cause-note.md) says.

**A workaround is allowed only in the open.** Use one if the cause is in code that you cannot change, or if the user needs help before the real fix. Call it a workaround, say what still goes wrong, and say what the real fix is. Ask the user before you use it.

## Sources

- Lauren Tan: pstack `principle-fix-root-causes` skill and `bug-fix` playbook (github.com/cursor/plugins at commit `48669ee`, MIT). From them: the first wrong place, the question if a state is legitimate, the usual ways to hide a bug, and a search for the same fault.
- Matt Pocock: `diagnosing-bugs` skill (github.com/mattpocock/skills at commit `6634aff`, MIT). From it: a failing command before a theory, a small reproduction, several predictions, tagged logs, and a test at a place that can catch the bug.
- Jesse Vincent: Superpowers `systematic-debugging` skill (github.com/obra/superpowers at commit `522986d`, MIT). From it: trace the value back, and stop after three fixes.
- Andreas Zeller: "Why Programs Fail" slides (st.cs.uni-saarland.de/whyprogramsfail), for the chain from defect to failure, and a workaround that is marked as one.
- Alan Card, "The problem with '5 whys'" (BMJ Quality & Safety, 2016), for no fixed number of questions and no single cause by rule.
- "Outrunning LLM Cutoffs" (arXiv 2602.02690) reports that agents often make fixes at the symptom, such as an early return before a failed assertion.
- Rewritten in our own words. The cause note and its script are ours.

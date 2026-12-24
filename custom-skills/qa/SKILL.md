---
name: qa
description: Test a running app as a careful tester does, and try to break it. Drives a feature, a branch diff or the whole app through the project's verify-<app> skill, reproduces each bug, and writes tickets with a user story, bug details and acceptance criteria. Never changes product code. Start with /qa <area>, /qa diff, /qa full or /qa retest <ticket>.
disable-model-invocation: true
argument-hint: "<area> | diff | full | retest <ticket>"
---

# QA

Try to make the app fail. Prove each failure. Give the user tickets that a developer can use immediately.

Read these before you start:

- `../feature-map/SKILL.md`: the safety rules in step 4. They apply to every tester.
- [`references/ticket-format.md`](references/ticket-format.md): the ticket, the severity levels and the session report.

## Scope

- Write only in the `qa/` folder of the verification skill, and in the tracker after the user's yes.
- Do not change product code, the harness, `features/` or `map/`. Do not commit or push.

## 1. Choose the target

| The user types | Target |
|---|---|
| `/qa <area>` | One feature, service or connection. Match the words as step 1 of `../pinpoint/SKILL.md` says. |
| `/qa diff` | What the branch changed since its merge base with the main branch. Include uncommitted and untracked files. |
| `/qa full` | Every user-facing feature in the map. |
| `/qa retest <ticket>` | One ticket. Go to [Retest](#retest). |

If the user types nothing, ask which target to use. If the user describes a bug, the target is the feature that has it. Make that bug the first test case. Ask for the steps only if you cannot find them yourself.

## 2. Check the harness and the map

1. Find `.claude/skills/verify-*/SKILL.md`. If there is more than one, ask which one. If there is none, offer to create it with `../create-verification-skill/SKILL.md`. If the user says no, stop.
2. Find its `map/README.md`. If it is missing, or says "Partial map", offer `/feature-map`. If the user says no, stop.
3. **Scan the source for hidden dependencies.** Do this before you trust the map. Start from the code of the target, and search in both directions: what it uses, and what uses it. Look for shared modules, schemas, migrations, config, flags, stores, topics, and other readers of the same data.
4. Make the list of **target rows**: the map rows of the target, and of each dependency that the scan found. If a dependency has no row, the map is not current.
5. Check that the target rows are current. For each row, compare the commit in its **Checked** column with the code. Look at the files in **Source**, and at the files that the scan found. Use the rule "When a row is current" in `../maintain-feature-map/SKILL.md`. An old commit alone does not make a row old.
   - For an area or `full`, compare with the code now, including uncommitted changes.
   - For `diff`, compare with the merge base. The changes in the branch do not make a row old, because they are what you test. A row that was checked on the branch, and still matches the code now, is also current. An item that only the branch adds does not need a row.
6. If a target row is not current, name it, and offer `/maintain-feature-map`. For `diff`, recommend a run on the base branch. A bug in the branch then does not go into the map as correct behavior. If the user says no, stop.

## 3. Write the test plan

Find the expected behavior first. Use tickets, specs, ADRs, docs, `GLOSSARY.md`, tests and `features/`. The current code and the map show what the app does. They do not prove that it is correct.

Write the cases for each feature. Each case has a start condition, an action, and an expected result with its source. Use the checks that fit:

- **Function:** the normal path through each entry point, empty input, wrong input, limits, a missing permission, a repeated action, a cancelled action, and each failure that you can cause safely.
- **Regression:** the features that share code or data with the target. For `diff`, include each downstream effect from the scan.
- **Visual and layout:** for a screen, look at a small size and a large size. Look for overlap, cut text, broken layout, and missing loading, empty and error states.

Accessibility is not part of this skill. If you see a problem, put it in the report under "Other observations".

Before you ask the user, read the Launch section of the verification skill, and what it says about separate instances:

- **It can run separate instances:** each subagent drives its own instance, with its own ports and data. Do not offer more subagents than the number of instances that the machine can run.
- **It cannot, or it does not say:** subagents only read source and suggest more cases. You do all the driving. Tell the user this in the question.

Then show the user the features, the cases, the path of the `qa/` folder, and what the harness can change. In the same question, ask for the number of subagents, as "How many subagents" in the `asking-the-user` skill says. The items are the features. Do not drive the app before the answer.

## 4. Test

Each tester follows Launch, Doctor, Drive, Evidence and Cleanup in the verification skill, on its own instance.

1. Run each planned case. Record the action, the result and the evidence path immediately.
2. Then explore the feature without a plan. Follow what looked strange. Stop when a pass finds nothing new.
3. After a failure, run Doctor before the next case. A broken instance is not a bug in the app.
4. If a case cannot run, record the reason and the missing prerequisite.

Give each subagent its features, its cases, the path of the verification skill, its instance details and the safety rules. Ask for this return shape: cases run / failures with steps and evidence / cases blocked / findings that can affect other features. Subagents do not write tickets, and do not ask the user questions.

**Findings that affect other testers.** Subagents do not message each other. They report to you. If a finding affects the feature of another tester, send it to that tester only. If that tester is done, start it again or test the effect yourself. Keep all other work separate.

## 5. Prove each bug

Do this yourself for each failure, also for one that a subagent or the user reported:

1. Start from a clean state, and repeat the steps. Remove each step that is not necessary.
2. Decide what the result is:

   | Result | What to do |
   |---|---|
   | It fails again, and the expected behavior has a source. | It is a bug. Draft a ticket. |
   | It fails again, and the failure is clear: a crash, lost data, or an action that does nothing. | It is a bug. Draft a ticket. |
   | It happens again, but nothing says what is correct. | Put it in the question list for the review. |
   | It does not happen again. | Draft a ticket with the status **not reproduced**, the number of tries and the evidence. Also put it in the report under "Not reproduced". |

3. Look for the cause. Follow steps 1 to 3 of `../root-cause/SKILL.md`, and stop there. **QA finds a cause. It does not fix it.** Do not change product code for a test: read the source, the logs and the values in the running app.
   - Record **proven** or **not proven**, with the proof or with what you tried. "Not proven" is a correct result. Do not spend more time on the cause than on the test of the next feature.
   - Put symptoms in one ticket only if you proved that they have one cause. If not, write one ticket for each wrong behavior.
   - The ticket still describes the behavior. The cause goes in the session report.

After the last run, clean up each instance that this session started. Confirm that the evidence still exists.

## 6. Draft the tickets

1. Find the trackers that you can use now: connected MCP servers (for example Jira or Linear) and command-line tools (for example `gh`). Recommend the one that the project uses. Its docs, commit messages and remotes show which one.
2. Ask where the tickets go. Give the trackers first, and local files last. For a tracker, also get the project or repository.
3. Search the tracker for the same behavior, in open and closed tickets. For local files, search the older `qa/` folders.
   - **Open match:** draft a comment with the new evidence, in place of a new ticket.
   - **Closed match:** draft a new ticket that links the old one.
   - **Closed as "won't fix":** ask the user at the review.
4. Write each ticket as [`references/ticket-format.md`](references/ticket-format.md) says. Read the severity levels of the tracker and use them. If it has none, use the four levels in that file.

## 7. Review with the user

1. Show each draft in full, with your severity, its reason and your suggested priority.
2. Ask the questions from the list: "Is this behavior correct?" A "no" makes a new draft. Search for duplicates, and show that draft too.
3. Ask the user to confirm the priorities, and to remove or change drafts.
4. Name the tracker, the project, and the number of tickets and comments. Ask for one yes.

Send nothing before that yes. Then send only what the user approved. If a call fails, say which tickets were not sent, and write them as local files.

## 8. Report

Write `report.md` in `.claude/skills/verify-<app>/qa/<YYYY-MM-DD>-<target>/`, as `references/ticket-format.md` says. If the folder exists, add `-2` to the name. Local tickets go in the same folder.

With Node 18+, check the causes: `node <root-cause folder>/check.mjs --qa <report.md>`. Correct what it finds.

Give each feature one verdict:

- **fail:** it has one or more proven bugs. Name the blocked cases too.
- **blocked:** it has no proven bug, but a planned case did not run. Give the reason.
- **pass:** every planned case ran, and there is no proven bug. Name each ticket that is **not reproduced**.

A pass means that these cases found no bug. It does not mean that the feature has none.

Tell the user the verdicts, the tickets with their links, what was not reproduced, what was not tested, and the report path. If the run did not match the map, offer `/maintain-feature-map`.

## Retest

A retest needs the verification skill. It does not need a current map.

1. Read the ticket from the tracker or the local file. If it has no steps or no acceptance criteria, tell the user, and ask what "fixed" means.
2. Confirm that the instance runs the code that has the fix. Record the commit.
3. Repeat the steps, and check each acceptance criterion. If the status of the ticket is **not reproduced**, a pass does not show that something was fixed. Say so, and do not offer to close it for that reason only. Then test the behavior next to it, because a fix can break it. If the session report has a proven cause, also start that cause in a different way. If it still fails, the fix is only at the symptom: say so in the comment.
4. Give each criterion **pass**, **fail** or **blocked**. The ticket passes only if every criterion passes.
5. Draft a comment with the commit, the results and the evidence. If the ticket passed, offer to close it. If it failed and is closed, offer to reopen it.
6. Ask for a yes before you change the ticket. For a local ticket, change its **Status** line and add the result.

If you find a new bug, prove it as step 5 says, and continue from there.

## Sources

- Matt Pocock: `qa` skill, now removed (github.com/mattpocock/skills at commit `697d4ce`, MIT), for bugs that the user describes, tickets about behavior, and the split into tickets.
- Lauren Tan: pstack `interrogate` (github.com/cursor/plugins at commit `48669ee`, MIT), for the rule that a finding must survive a second run.
- Cursor: cursor-team-kit `verify-this` (same repository and commit, MIT), for fixed verdicts with evidence.
- Session-based testing, by Jonathan and James Bach (en.wikipedia.org/wiki/Session-based_testing), for exploration with a target and a session report. We read a search summary, not the full page.
- Rewritten in our own words. The dependency scan, the map check, the relay, the tracker choice, the review and the retest are ours.

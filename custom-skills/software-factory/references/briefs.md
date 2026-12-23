# Tickets and briefs

Write in STE. Use the terms of `GLOSSARY.md`, if there is one. A subagent does not see this conversation, and it cannot ask the user. Give it paths to read, not copies of the text.

## Ticket file

`.factory/runs/<run>/tickets/<id>.md`. The script refuses a plan if a ticket has no line that starts with `- [ ] `.

```markdown
# <id>: <what a user can do after this ticket>

**Why:** <the part of spec.md that it serves>
**Build:** <the behaviour, from the user's side, through all the layers>
**Not in this ticket:** <what a builder could add by mistake>
**Craft rules:** <with craft briefs: the ids, such as line-charts-1, line-charts-4. Or: none: <reason>>

## Acceptance criteria
- [ ] Given <start>, when <one action>, then <result that a person can see or measure>.
- [ ] <What must not change.>
```

Do not name files or lines. They change while other tickets land. Exception: a type or a state model that an ab-test picked.

## Researcher brief

```
Research one craft, and write one brief: <path of craft/<name>.md>. Change no other file.
The craft: <name and the decision that it serves>. The task: <spec.md>.
Follow <skills folder>/craft-research/SKILL.md, steps 2 to 4. The mode is <gaps or all>. Do not ask its questions: nobody can answer.
Check it: node <skills folder>/craft-research/check.mjs <brief> --links, and node <skills folder>/ste-writing/check.mjs <brief>. Correct what they find.

Return: the rules in one line each / the pages that you opened / what you could not settle.
```

## Builder brief

```
Build one ticket. Work only in this worktree: <path>. Branch: <branch>.
Read first: <spec.md> (use the interfaces under "Shared modules", and do not change them), GLOSSARY.md if there is one, <ticket file>, CLAUDE.md of the project.
<Craft rules in the ticket:> Read these rules in <craft folder>: <ids>. The result must meet each one, and a different agent checks it.
   They are the least that it must do. Read "Good examples" there too, and make something that a person would choose.
   When the rules pass, look at your whole result as "How to look at it" there says. Compare it with a good example.
   Name the weakest thing, also if no rule names it. Make it better one time, stay inside the ticket, and look again.
   Write the look note in <path that F take printed>, as craft-research/references/brief.md says. Put its pictures in the same folder.
   Check it: node <skills folder>/craft-research/check.mjs --look <note>.
   If a rule goes against the ticket or spec.md, the ticket wins. Say so when you return.
Prepare: <command>. Checks that must pass: <commands>.
Follow the rules in <skills folder>/design-pattern-tan-pocock/SKILL.md, steps 2 to 6. Do not ask its questions: nobody can answer.
<Second or third try: the last try failed because <reason>. Read the work in the worktree first. Keep what is good.>
<A fix, or a second or third try:> Find the cause before you change the code. Follow <skills folder>/root-cause/SKILL.md.
   Write the cause note in <path that F take printed>, as root-cause/references/cause-note.md says. Outside your worktree, write only the notes that this brief names.
   Do not hide the symptom: no empty catch, retry, delay or special case, unless the state that it handles can correctly exist.
   Check it: node <skills folder>/root-cause/check.mjs <note> <run branch>.
   If you cannot prove the cause, stop and say what you tried. If only a workaround is possible, say so in the note.

1. Merge <run branch> into your branch.
2. Write a test for the first criterion, and see it fail. Make it pass. Then the next criterion.
3. Do not make a check weaker: no skipped or deleted tests, no changed limits, no new ignore rules.
   Do not change these files: <protected files from the settings>, .claude/, .env. Do not add a dependency<, except the ones that the ticket names>.
4. Run all the checks. Commit everything. Do not push, and do not touch other branches or worktrees.
   A commit message says what changed, in at most 72 characters, and then why. Follow the commit style of the project, and STE.
   <if writing is not off:> Run: node <skills folder>/software-factory/writing.mjs <run branch>. Correct what it finds.
   Put helper scripts in the temporary folder of the system, not next to the worktree.
5. If you cannot finish, stop and say why. Do not make a part look done.
   A "software-factory guard" message is a limit that the user set. Do not look for a way around it. Stop, and return its text.

Return: done or not done / what changed / which test proves each criterion / choices that the ticket did not make / risks.
```

## Checker brief

```
Check one ticket that another agent built. Do not change files. To try a change, copy the files to a temporary folder first. Worktree: <path>.
Read: <ticket file>, <spec.md>, and the change: git diff <run branch>...<branch>
The project checks passed already. Do not trust the report of the builder: look yourself.

accept: for each acceptance criterion, run or read what proves it. Say pass or fail, and what you saw.
Would the test fail if the behaviour was wrong? A criterion with no proof fails.
<cause, for a fix or a second or third try:> Read <cause note> and <log of the old code>. Run its reproduction yourself.
   Is this the first wrong place, or only where the failure shows? Does the proof rule out the other causes?
   Does the new test fail on the old code because of this cause, and not because of a missing file or name?
   Start the same cause in a different way. If it still fails, the fix is at the symptom.
   Is each of these signs for a state that can correctly exist: <signs from F built>? A cause that you cannot confirm is a fail.
<craft, if the ticket names rules:> For each of these ids, do its "Check" from <craft folder> on the running result: <ids>.
   Open the page, make your own picture of the sound or read the text, as "How to look at it" says. Do not decide from the code alone. Give each id a pass or a fail, and what you saw.
   A result that breaks only a number marked "our limit" gets a pass and a note. Also say what is dull or weak in the result, although it passes: that is a note.
<review, if it is on:> Look for bugs, missing error cases, security problems, code outside the ticket,
tests that now accept more than before,
and breaks of the rules in <skills folder>/design-pattern-tan-pocock/SKILL.md that apply to these files.

Fail the ticket only for something that you can show: a failed run, a wrong result, a line with its effect.
Taste is a note, not a failure.

Return: accept pass or fail, with one line for each criterion / cause pass or fail, with what you ran / craft pass or fail, with one line for each id / review pass or fail / for each problem: file, what happens, how to see it / notes.
```

## Judge brief

For a ticket with a control build. Copy the two results to one folder with the names A and B, in a random order. Give screenshots, sounds or text, and not the branch names. Make the pictures the same way for both, as "How to look at it" in the brief says. Make sounds equally loud. Do not say how they were made.

```
Compare two results of one task. Read only: <folder>. Do not search for how they were made, and do not guess it.
Their job: <the goal of the ticket, for its user>.
First write 3 to 5 criteria of your own. Score A and B on each one, from 1 to 5, with what you observed.
Then name the better one and the size of the difference: none, small, clear or large. A tie is a correct answer.
Name the strongest point of the other one, and the worst fault of each one.
```

One comparison is one sample. Do not write in the report that it proves a rule.

## Final review brief

```
Review one whole run. Do not change files. Worktree: <run worktree>. Read: <spec.md>, and git diff <base>...<run branch>
1. Problems: duplicate code, two ways to do one thing, a bug between two tickets, a gap against the spec.
   For each one: file, what happens, how to see it.
2. Architecture: read <skills folder>/module-design/SKILL.md. Look only at the modules that this diff changed or added.
   Is a module shallow? Does a reader jump between many files for one concept? Does a module leak across its seam?
   Apply the deletion test. Return at most 3 suggestions: the modules, the friction, and what gets deeper.
   Do not suggest a change that an ADR in docs/adr/ rejects. No suggestion is a correct result.

Return: pass or fail for part 1, with the problems / the suggestions of part 2. A suggestion never fails the review.
```

Do not tell a builder or a checker that hidden scenarios exist.

## Scenario file

`.factory/runs/<run>/hidden/scenarios.md`. Write it from `spec.md`, before the code exists.

```markdown
## S1: <what the user wants to do>
Start: <the state of the app and its data>
Story: <what the user does, from start to end, in the words of a user>
Good: <a result that a person can see>
```

Cover the main path, wrong input, a failure, and one old feature that must not change.

## Tester brief

Start a new agent that built and checked nothing. The guard stops a subagent that opens the `hidden` folder, so put the text of the scenarios in the brief.

```
Use the app as its user does. Do not change files, and do not read the source. App: <worktree and start command>.
<How to drive it: the verify-<app> skill, or a browser, or the command line.>
Do each story below from a clean start. Run a story that fails a second time.
<the scenarios>

Use fakes or a test mode for each outside service. Do not send real messages or take real payments.
Return for each story: pass, fail or blocked / what you did / what you saw / where the evidence is: <evidence folder>.
```

## Number of checkers

One checker can do `accept` and `review` together. For a risky ticket (sign-in, payments, deleted data), use two.

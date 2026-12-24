---
name: upkeep
description: Check that your skills and CLAUDE.md agree with each other, are up to date, and still do what you want. Finds conflicts, broken names and changes by the original authors, then asks what you want in real situations. You approve each fix. Start with /upkeep, /upkeep <skill> or /upkeep check.
disable-model-invocation: true
argument-hint: "[<skill> ... | check]"
---

# Upkeep

Many small edits, each one correct, can move a set of skills away from what the user wants. Find where that happened. **The user decides what is right. You find the facts, and show them.** Finding nothing is a correct result.

`U` = `node <this folder>/upkeep.mjs`. It only reads the skills. `S` = `node <self-improve folder>/improve.mjs`. It makes the edits.

| The user types | Do |
|---|---|
| `/upkeep` | All steps |
| `/upkeep <skill> ...` | All steps for these skills. In step 2, compare them with the skills that `U check <skill>` names. |
| `/upkeep check` | Steps 1 to 3, and stop. Ask no situations, and change nothing. |

This skill does not look for rules that are correct but no longer help. `/self-improve prune` does that.

## 1. Quick check

Run `U status`, `U check` and `U sources`. The first line of `U status` names the folder. If it is the wrong one, add `--skills <folder>` to each command.

- `U sources` asks GitHub about public projects. It sends only the project name and the commit.
- For each skill that an author changed, open the link, and read the change of the named file. Say in one sentence what is new, and if it matters for our version. A change of a typo or of a part that we did not take is not a finding.
- `U check` also shows rules that two skills repeat, with the same words or almost the same. A repeat is a finding for step 3, and not an error. For almost the same words, drop it if the difference is correct. The script cannot see one rule in different words: step 2 finds that.
- "Not known" means that nobody compared it. Say so in the report, and do not call it current.

## 2. Deep check

Look for rules that disagree, and for facts that are no longer true. Follow [`references/conflicts.md`](references/conflicts.md).

- **First run:** read all the skills with their references, and each CLAUDE.md.
- **Later runs:** read what `U status` shows as changed or new, and the related skills. Offer to read everything again.

This can need subagents. Ask how many, as the `asking-the-user` skill says. An item is one skill.

## 3. Findings

Show one list, the most harmful first. Give each finding a number, the two sentences or the old fact, the file and line, and one case where it matters. Then show what you could not check.

## 4. Pick

Ask with the picker:

1. **Which skills do we go through?** Say why for each one: a finding, changed since the user confirmed it, or never confirmed. Put the skills with a finding first. Let the user name others.
2. **How do we talk?** Real situations (Recommended) / Real situations, and then grilling. With grilling, follow `../grilling/SKILL.md` for the decisions that the situations opened. Do not ask its start questions again if the user answered them in this conversation.

## 5. Real situations

For each picked skill, follow [`references/situations.md`](references/situations.md): read `U wishes <skill>`, ask what must happen in a real case, and only then show what the skill does. Record each answer with `U confirm`.

## 6. Fix

Show the old and the new text of each fix, and ask. For a conflict, the user says which rule wins. For a change by an author, the user says if we take it.

If `S setup` shows no setup, do step 1 of `../self-improve/SKILL.md` first. Then make each approved fix as step 4 of that file says, with `--why "upkeep: <the finding>"` and `--approved "<the user's words>"`. So each fix has a snapshot, a log and an undo. That step also runs the quick check again. The word "upkeep:" keeps the fix out of the count for the next reminder. For a CLAUDE.md, its setup must allow `claude-md`.

- One rule has one home. Correct the home, and let the other skill link to it.
- **A repeated rule:** ask the user for each one: one home (name the skill that you recommend), keep both on purpose, or decide later. Change nothing before the answer. For "one home", the other skill gets a link to the section, and says beside it what is different there. If it changes the rule itself, and not only a value, recommend to keep both. For "keep both", add the sentence and the reason to `repeats.json` in this folder. That is an edit too, so make it with `S`.
- An exception can be right. Then write it at the rule: "in a factory run, the setup gave the answer". Do not remove it.
- If we take a change of an author, correct the commit in "Sources" too. If the user does not want it, also move the commit, and record the reason with `U confirm`. The next run then does not ask again.
- After a fix, confirm the skill again with `--result changed`, because its text is new.

## 7. Report

Say what was wrong and is now corrected, with the undo commands. Name the questions that stay open, what nobody could check, and which files the user must commit. After a full run: `U done`.

## Without Node

Do steps 2 to 6 by hand. For step 1, search for each path and skill name in the skills, and compare the installed folders with the source. Keep the answers in `~/.claude/self-improve/upkeep.md`: date, skill, situation, the user's words. Tell the user that nothing shows which skills changed.

## Sources

- Nous Research: Hermes agent, curator docs (github.com/NousResearch/hermes-agent at commit `c080d349`, MIT), for a regular look at all skills, separate from the review of one session.
- The conflict check, the real situations, the record of answers and the script are ours.

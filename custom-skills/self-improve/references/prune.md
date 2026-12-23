# Prune

Find rules that no longer help, and remove the ones that the user picks. Each rule costs attention in every session that reads it. A rule that stops a rare, bad mistake can be worth that cost.

**Only the user removes a rule**, also if the setup says `alone`. Finding nothing is a correct result.

## 1. Agree on what to look at

Run `S usage` and `S list`. Then ask which skills or files to look at, with the picker. Recommend at most 3: the longest ones that are used most, and the ones with many edits. Read them completely, with the files that they link to.

## 2. Find candidates

A candidate needs one of these signs, with its proof:

| Sign | Proof |
|---|---|
| **Covered:** a check stops the same mistake | Make the mistake in a temporary copy, and see the check fail |
| **Double:** two places say the same thing | Both sentences, and the place that must stay |
| **Conflict:** two rules cannot both be followed | Both sentences, and a case where they disagree |
| **Old:** it names a file, tool, option or step that is gone | The search that finds nothing, or the docs that say so |
| **No effect:** an agent does it without the rule | A replay, in step 4 |
| **Not used:** no session started the skill | The line of `S usage`. This is a weak sign alone. |

For a conflict, do not choose the winner. The user says which rule is right.

Leave these alone:

- Safety rules, the limits that the user set, and what they said about their taste. A conflict is the only reason to ask about one.
- A rule that an edit in `S list` added for a real mistake, if no check covers it now.
- The "Sources" section, licences, and skills that belong to a plugin or are synced.

## 3. Let the user pick

Show one table: the rule in its own words, the file and line, the sign, the proof, and what can go wrong without it. Then ask with the picker, with more than one answer. Mark a candidate as recommended only if its sign is not "No effect" or "Not used". Tell the user which rules you looked at and keep.

## 4. Remove and prove

For the rules that the user picked, use one edit for each skill:

1. `S begin <path> --why "<sign and proof>" --behaviour yes --prune --approved "<the user's words>"`
2. Remove the sentence. Do not write that it was removed. For a double rule, put a link where the reader needs one.
3. Prove it as step 3 of SKILL.md says. A replay uses a task where the rule applies. The result "both are correct" passes, because nothing got worse. For "No effect", a review is not enough.
4. `S commit <id> --proof replay`, or `--proof review --evidence "<text>"`. The script refuses a prune that does not make the text shorter.

To remove a complete skill, use `S archive`. If other skills link to it, name them first.

## 5. Report

Say what is gone, how much shorter each file is, the proof, and the undo command of each edit. Offer to look again after about 10 new edits.

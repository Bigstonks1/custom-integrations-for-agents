---
name: maintain-feature-map
description: Keep the map that /feature-map made true after the code changes. Finds the rows that the changes touch, drives those parts again through the verify-<app> skill, adds new items, removes deleted ones, and marks pinpoint files that are out of date. Start with /maintain-feature-map, or /maintain-feature-map full to check every row.
disable-model-invocation: true
argument-hint: "[full]"
---

# Maintain a feature map

Make `map/` agree with the app again, without a new map. Check what changed, and what the change can reach. Keep the rest.

Read these before you start:

- `../feature-map/SKILL.md`: "Labels", and the safety rules in step 4. They apply here.
- `../feature-map/references/map-format.md`: the columns and the check dates.

## Edit scope

- Edit `map/`, and the files in `features/` for the features that you drove in this run.
- Do not edit the harness. If Launch, Doctor or Drive is broken, stop and offer `/maintain-verification-skill`. That skill owns the harness and the full audit of `features/`.
- Do not edit product code. If the app no longer does what the map says, decide which one is wrong. A planned change is an old map: correct the map. A defect is a possible bug: record what you saw, and report it.

## 1. Find the map

1. Find `.claude/skills/verify-*/map/README.md` in the project. If there is more than one, ask which one. If there is none, stop and offer `/feature-map`.
2. If the overview says "Partial map", tell the user. Recommend `/feature-map` to finish it first.
3. Choose the mode. **Full** checks every row. **Changes** checks only what steps 2 and 3 find. Use **changes**, unless the user typed `full`. Recommend **full** if most of the rows are stale.

## 2. Find the stale rows

Compare the code now, with uncommitted changes, to the commit in the **Checked** column of each row. Group the rows by commit, and run `git diff --name-status -M <commit>` one time for each group. Also list the untracked files.

### When a row is current

The other map skills use this rule too. A changed file is only a sign: read its diff before you decide. A row is stale if one of these is true:

- The code of the item changed, or code in the same file that it uses. A change in a different part of the file does not count.
- A file in its **Source** column moved or was deleted.
- An item at one end of the connection is stale.
- A file that it depends on changed, although no row names that file. Examples are a shared module, a schema, a migration, a config file, a flag or a dependency version. Search for what uses the file. If it reaches most of the app, say so, and recommend **full**.
- Its **Checked** commit is not in the git history, or is marked `+`.
- It is **unreachable** or **source only**, and the reason is no longer true. For example, the local stack now starts the mailer.

All other rows are current, also if their **Checked** commit is old. If the line numbers moved, correct the **Source** column. Do not drive the item for that reason only, and do not change its **Checked** commit.

## 3. Find what is missing

1. In the changed and new files, look for the kinds of item in step 2 of `feature-map`. Give each new item and connection a row with the label `not checked`.
2. If an entry point is gone, search for it by name before you call it deleted. It can have moved. If it moved, keep its ID.
3. Look at "Left out". If the reason for an item is no longer true, ask the user whether to add the item.
4. In **full** mode, make the whole candidate list again, with both searches. Compare it with the map.

## 4. Agree on the plan

Tell the user the number of stale, new and deleted rows, and name the areas. In the same question, name each item that you recommend to leave out. Ask as the `asking-the-user` skill says. Do not edit files or drive the app before the answer.

If there are no stale, new or deleted rows, skip this question. Go to step 5 for the sample only.

## 5. Drive

Follow the verification skill and step 4 of `feature-map`. You do all the driving.

1. Drive each stale and new row. In **full** mode, drive every row.
2. In **changes** mode, also drive a sample of the rows that are not stale: one main journey for each area. A file comparison cannot find every effect of a change. If a sample row is wrong, treat all rows in that area as stale.
3. Write the label, the proof and the **Checked** commit immediately after each row.
4. If a row was **observed** and you cannot drive it now, do not keep the old label. Use **unreachable** or **source only**, with the reason.

## 6. Update the files

1. **Deleted items.** Delete the row, its connections, its feature file, its line in `features/README.md` and its pinpoint file. Git keeps the history. Do not use a deleted ID again for a different item.
2. **Feature files.** Correct the recipes that you drove. Add a file for each new user-facing feature.
3. **Pinpoint files.** Do not write them again. If a file in `map/pinpoint/` explains a stale part, put this line under its title: "Out of date: the code changed after this check. Run `/pinpoint <id>`."
4. **Overview.** Write the counts, the diagram and the parts again from the tables. Change the maintenance line. Change the full check line only after **full** mode.

Then do the checks in step 6 of `feature-map` for the rows that you changed. In **full** mode, do them for all rows. Confirm that no row, link or diagram names a deleted item.

## 7. Report

Pick one outcome, and say which:

- **clean**: the rows and the sample are correct. Only the check commits changed.
- **changed**: you corrected the map. List the rows that you added, corrected and deleted.
- **blocked**: you could not finish. Say what blocked you, and which rows are still stale. Do not change the maintenance line.

Also give the mode, the rows that you drove, the rows that you did not drive, the pinpoint files that are out of date, and possible bugs. Never say that you checked the whole map after **changes** mode.

Do not commit or push.

## Sources

- Lauren Tan: pstack `maintain-verification-skill` (github.com/cursor/plugins at commit `48669ee`, MIT), for the edit scope, the live check and the three outcomes.
- Rewritten in our own words. The stale row rules, the two modes and the sample are ours.

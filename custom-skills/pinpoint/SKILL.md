---
name: pinpoint
description: Zoom in on one part of a project's feature map (a feature, service, job, store or connection). Drives that part again through the verify-<app> skill, and explains its flow, states, failures and code locations, with a proof for each claim. Needs the map that /feature-map makes. Start with /pinpoint <area>.
disable-model-invocation: true
argument-hint: <area>
---

# Pinpoint

Explain one part of the feature map in depth, to a person who does not know it. Drive it again now. Do not explain it from the old map or from memory.

Use the labels and the proof rules in `../feature-map/SKILL.md` ("Labels"). Read that section first.

## 1. Find the part

1. Find `.claude/skills/verify-*/map/README.md` in the project. If there is no map, stop and offer `/feature-map`. If there is more than one, ask which app.
2. Match the user's words to an ID or a name in `inventory.md` or `connections.md`. Also look at the area names in the overview.
   - One match: say which part you will look at, and continue.
   - More than one match, or no words from the user: ask which part. Offer the closest names.
   - No match: search the source. If you find the part, tell the user that the map does not have it, and continue. If you do not find it, say so and stop. Do not explain a part that you cannot find.
3. Set the edge of the part. Include the part and its direct connections. Name the parts beyond them, but do not explain them.
4. Compare the **Checked** commit of the part's rows with the current code: `git diff --stat <commit> -- <files of this part>`. Include uncommitted changes. If the rule "When a row is current" in `../maintain-feature-map/SKILL.md` makes a row stale, treat each old claim about it as not checked.

## 2. Read the source

Follow the part from its entry point to its last effect. Record a file and line for each of these:

- The entry points, and what each one accepts.
- The steps, in the order that they run.
- The data that it reads and writes, and who owns that data.
- The states that it can be in, and what moves it between them.
- The checks, permissions, flags and limits.
- What happens when a step fails: errors, retries, timeouts and partial results.

From this list, write the claims that a run can prove or disprove. Those claims are the plan for step 3.

## 3. Drive the part

Follow the Launch, Doctor, Drive, Evidence and Cleanup sections of the verification skill, and the safety rules in step 4 of `feature-map`. You do all the driving.

1. Drive the normal path through each entry point.
2. Drive the edges: empty input, wrong input, a missing permission, a repeated action, and a cancelled action. Use the ones that fit the part.
3. Cause each failure that you can cause safely in the disposable instance, for example a stopped dependency.
4. Capture both ends of each direct connection.
5. If the result is not what the source led you to expect, find out why before you write. The run is the fact. Your reading of the source can be wrong.

If the part cannot run, explain it from the source. Say at the top that no run confirmed it.

## 4. Explain it

Write the detail file as [`references/pinpoint-format.md`](references/pinpoint-format.md) says, to `map/pinpoint/<id>.md` in the verification skill. If the file exists, update it in place.

Then explain the part in the chat:

1. Say what the part is and why a user needs it, in one or two sentences.
2. Walk through what happens when a user does the main action. Name the code location of each step.
3. Draw the flow. Follow the `diagramming` skill, and build a complex picture up one part at a time.
4. Say which claims are **source only** or **unreachable**.
5. Offer the next places to zoom in: the direct connections, by ID.

Explain why the code is this way only if an ADR, a commit message or a comment gives the reason. Name that source. If nothing gives the reason, say that nobody wrote it down.

## 5. Update the map

If this run proves or disproves a row in `inventory.md` or `connections.md`, correct that row, its **Checked** commit and the counts in the overview. Add a part that the map did not have. Do not change the check lines at the top of the overview, because you did not check the full map again.

If many rows near this part are old, offer `/maintain-feature-map`.

Report possible bugs. Do not fix product code. Do not commit or push.

## Sources

- Lauren Tan: pstack `how` (explain one subsystem to an engineer who is new to it) and `teach` (start with what it is, then build the picture up) (github.com/cursor/plugins at commit `48669ee`, MIT).
- Rewritten in our own words. The live run, the labels and the map update are ours.

---
name: self-improve
description: Review a session, find lessons that last, and change the skills, project checks or CLAUDE.md so that the next session starts better. Each edit has a snapshot, a log and an undo. Start with /self-improve, /self-improve setup, /self-improve pending, /self-improve prune, /self-improve undo <id>, /self-improve redo <id> or /self-improve <transcript path>.
disable-model-invocation: true
argument-hint: "[setup | pending | prune | list | undo <id> | redo <id> | <transcript path>]"
---

# Self-improve

Make the next session start better than this one. Correct the skill that was in use. Make a check if a check can catch the mistake. Finding nothing is a correct result.

`S` = `node <this folder>/improve.mjs`. It holds the setup, and it refuses an edit that the setup does not allow. **Make each edit between `S begin` and `S commit`.** An edit outside them has no undo.

| The user types | Do |
|---|---|
| `/self-improve` | Review this session: steps 1 to 5. |
| `/self-improve <transcript path>` | Review that session. |
| `/self-improve pending` | Go to [Pending](#pending). |
| `/self-improve prune` | Look for rules that no longer help. Follow [`references/prune.md`](references/prune.md). |
| `/self-improve setup` | Do the setup again. Show the old answers first. |
| `/self-improve list`, `undo <id>` or `redo <id>` | Run `S list`. For an undo, run `S diff <id>` and then `S undo <id>`. `S redo <id>` uses an undone edit again. |

## 1. Setup

Run `S setup`. If there is a setup, say it in one line and continue. If there is none, look first: which skills are in `~/.claude/skills`, is there a clone of a skills repo, what is in `.claude/skills`, and which checks does the project have. Use that in the recommendations.

Ask with the picker (the `asking-the-user` skill), in two calls:

1. **What can I change?** (more than one answer) Skills / project checks / CLAUDE.md. Recommend the first two. CLAUDE.md is in every session, so a bad line there costs the most.
2. **Must you approve each edit?** Yes, each edit (`ask`) / No, I edit with a log and undo (`alone`).
3. **What happens when a session ends?** Nothing (`none`) / A note, and the next session offers a review (`note`) / A review in the background, which uses tokens (`background`).
4. **Which copy of a skill do I edit?** The source repo, and then I update the installed copy (`source`) / The installed copy (`installed`) / Only skills of a project (`project`). Recommend `source` if you found a clone, and name its path.
5. Only if the answer to 2 is `alone`: **When nobody can answer, how is an edit proven?** I only propose it (`propose`) / I review it and apply it (`review`) / I replay the mistake, and propose it when I cannot replay (`replay`). For `ask`, use `propose`, and do not ask.

Write the answers to a temporary file, then run `S setup save <file>`:

```json
{ "targets": ["skills", "checks"], "approval": "ask", "hook": "note", "copy": "source", "sourceDir": "C:/code/my-skills/custom-skills", "unattended": "propose" }
```

`sourceDir` is the folder that holds the skill folders. Leave it out for the other two copies. A skill in the project's own `.claude/skills` has only one copy, so each choice allows it.

If the user wants a hook, or no longer wants one, follow [`references/hook.md`](references/hook.md). It needs its own yes. **Never edit a settings file yourself.**

## 2. Find the lessons

Read [`references/lessons.md`](references/lessons.md), and follow its four parts. For this session, use the conversation. If it was summarized, read the transcript file too.

Show three short lists: **accepted** (lesson, proof, file, the exact edit), **rejected** (with the reason), and **not allowed by the setup**. If nothing is accepted, say so and stop.

## 3. Get the answers

- **Approval.** If the setup says `ask`, ask about each edit. Show the old and the new text.
- **Proof.** For each edit that changes behaviour, ask how to prove it. Group edits of the same skill.
  - **Replay (Recommended):** "2 new subagents do the task that went wrong, one with the old skill and one with the new skill. A third one judges the results, and does not know which is which."
  - **Review only:** "I read the new text for errors. Nothing shows that it helps."
  - **Full evaluation:** "More tasks and more runs. It is slower and uses more tokens."

A yes to "Replay" is also the yes for its subagents.

If no user can answer, use `unattended` from the setup. For `propose`, or for `replay` when you cannot start subagents, save the edits for later: `S propose <file.json> --session <name>`. The file is a list of `{ "path", "why", "behaviour", "old", "new" }`.

## 4. Edit and prove

For each edit:

1. Open it. Use one edit for each skill folder. For a project check, name all its files.

   ```
   S begin <path> --why "<the lesson>" --behaviour yes --approved "<the user's words>"
   ```

   Leave out `--approved` if the setup says `alone`.
2. Read the file again, then change it as `references/lessons.md` says.
3. Prove it:
   - **Replay:** follow [`references/replay.md`](references/replay.md). `S replay <id>` makes the two copies without labels. A third agent judges the results, and `S verdict` records it. You wrote the edit, so you do not judge it.
   - **Review only:** read the new text as an agent that knows nothing about this session. Look for a second meaning, and for a conflict with other rules.
   - **Full evaluation:** use the `skill-creator` skill if it is installed. If not, make one replay with 3 or more tasks, 2 times each. Include one task that the edit must not change.
   - **Project check:** it must fail on the real mistake, and pass on the corrected code. Then run all the checks of the project. Do not change product code here.
4. If the proof fails, run `S cancel <id>`, and tell the user. Do not weaken the test. If it passes:

   ```
   S commit <id> --proof replay
   S commit <id> --proof review --evidence "<what you saw>"
   S commit <id> --proof full --evidence "<the tasks, the runs and the results>"
   ```

   Use `--proof full` for a project check, and for an evaluation with `skill-creator`. If you made your own replay with more tasks, use `--proof replay`. For a replay, the script uses the verdict. It refuses the commit if the new copy did not win, or if the edit changed after the replay.

   **A new or changed rule, but the replay ended with "both":** the old text was enough for this task. Show the user the result, and ask: keep the edit, or drop it? If they keep it, use `--proof review --evidence "<what you saw>" --answer "<their words>"`. If nobody can answer, cancel it. If the old text states something false, also save the edit as a proposal, because a good agent only worked around it.

   Then, if the `upkeep` skill is installed, run `node <upkeep folder>/upkeep.mjs check <skill>`. For a skill of a project, add `--skills <project>/.claude/skills`. Correct what it shows as broken. It also names the related skills: read their rules on the same subject. If one disagrees with your edit, show the user both sentences and ask.

   With `copy: source`, this also updates the installed copy. If that copy has its own changes, the script stops. Show the difference, and ask before you use `--sync overwrite` or `--sync skip`.

A skill is never deleted. If one must go, ask, then run `S archive <path> --why "<reason>" --approved "<words>"`. `S undo` puts it back.

## 5. Report

For each edit, give the ID, the file, the lesson, the proof with its result, and the undo command. Then name the lessons that wait for the user, and each area that needs `/improve-codebase-architecture`. Edits in a source repo are not committed: say which files changed, and let the user commit.

If `S list` shows more than 10 edits since the last prune, offer `/self-improve prune`. This skill adds rules faster than it removes them.

If the `upkeep` check says to suggest `/upkeep`, do that. It finds rules that disagree or are out of date, and asks if the skills still do what the user wants. Only the user starts it.

## Pending

Run `S pending`. It shows sessions that no one reviewed, edits from a background review, and proposed edits.

1. Show the edits that the background review applied, with `S diff <id>`. Offer an undo.
2. Check each proposed edit with `references/lessons.md`, then do steps 3 and 4 for it. A proposal can be wrong.
3. Offer to review a session that has a transcript and no result.
4. Run `S close <session>` for each one that is done.

## In a software-factory run

The setup of that run says how to work. The targets and the copy always come from the setup here.

**Edits of files in the project go on the run branch, not in the user's checkout.** Run `S` in the run worktree, and edit the project skill there. After `S commit`, also commit it with git on the run branch. The user then reviews it with the rest of the work. To undo it after the run, use `git revert`: the worktree is gone. A lesson for a project check becomes a new ticket, because each code change needs its tests and its checker. If its file is protected, only save it as a proposal.

- `propose`: save the edits with `S propose <file.json> --session <run name>`.
- `ask`: ask at the end of the run, as in step 3.
- `edit`: work without questions. Use `--approved "factory setup: edit"`. Prove by replay, or by review if `unattended` is `review`.

## Without Node

Copy the skill folder to `~/.claude/self-improve/edits/<date>-<skill>/` before each edit. Add a line to `~/.claude/self-improve/log.md`: date, file, lesson, proof. Copy the source to the installed folder yourself, after you compare them. The hook does not work without Node.

## Sources

- Nous Research: Hermes agent, `background_review.py` and the curator docs (github.com/NousResearch/hermes-agent at commit `c080d349`, MIT), for the review of a session, the preference for the skill that was in use, what not to save, and the log with undo and archive.
- Lauren Tan: pstack `reflect`, `correct` and the `eval` playbook (github.com/cursor/plugins at commit `48669ee`, MIT), for the filter, checks before prose, and a test that the tested agent does not know about.
- Matt Pocock: `retro` skill (github.com/mattpocock/skills at commit `688f28b`, MIT), for the rule that a mistake with a fixed pattern gets a check.
- Rewritten in our own words. The script, the setup, the source and installed copies, the replay without labels, the prune and the read-only background review are ours.

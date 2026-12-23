# custom-integrations-for-agents

Custom Claude Code skills, kept in one place so other machines and agents can use them.

## Install on another machine

```sh
git clone https://github.com/Bigstonks1/custom-integrations-for-agents.git
cp -r custom-integrations-for-agents/custom-skills/* ~/.claude/skills/
```

To update, run `git pull` in the clone and copy the folders again.

## Skills

| Skill | Note |
|---|---|
| ab-test | Compares versions of a UI or a logic design: references, prototypes, your pick, then the real build |
| asking-the-user | Picker and subagent-count rules that other skills point to |
| comment-rules | Has a script that checks the comments of a change (Node 18+, git) |
| craft-research | Finds what good work looks like in a craft (charts, interfaces, text, music) before the build. Writes a brief of rules with a source and a check, and a way to look at the result. Has scripts (Node 18+), and one of them draws a sound as a picture |
| create-verification-skill | User-invoked only (`/create-verification-skill`) |
| design-pattern-tan-pocock | Entry point that loads the rule skills |
| diagramming | Asks once for the method: plain text, Mermaid, Excalidraw or draw.io |
| domain-modeling | Keeps `GLOSSARY.md` and ADRs |
| extract-taste | |
| feature-map | User-invoked only (`/feature-map`). Maps every feature, service and connection. Uses the `verify-<app>` skill |
| grill-me | User-invoked only (`/grill-me`). Writes no files |
| grill-with-docs | User-invoked only (`/grill-with-docs`). Grilling and domain-modeling |
| grilling | Interview in rounds until no decision is open |
| improve-codebase-architecture | User-invoked only (`/improve-codebase-architecture`) |
| in-your-own-words | User-invoked only (`/in-your-own-words`). Grilling uses it at the end |
| maintain-feature-map | User-invoked only (`/maintain-feature-map`). Updates the feature map after the code changes |
| maintain-verification-skill | User-invoked only (`/maintain-verification-skill`) |
| module-design | |
| pinpoint | User-invoked only (`/pinpoint <area>`). Zooms in on one part of the feature map |
| qa | User-invoked only (`/qa <area>`, `diff`, `full` or `retest <ticket>`). Finds bugs in the running app and writes tickets. Uses the `verify-<app>` skill and the feature map |
| react-state | |
| root-cause | Find and prove the cause of a bug, then fix the cause and not the symptom. Has a script that checks a cause note (Node 18+, git) |
| self-improve | User-invoked only (`/self-improve`). Finds lessons in a session and edits skills or project checks, with a log, undo and redo. Proves an edit with a replay that another agent judges without labels. `prune` finds rules that no longer help. Optional hook. Has a script (Node 18+) |
| software-factory | User-invoked only (`/software-factory <idea>`). From an idea to a branch, a pull request or a merge. Uses craft-research, ab-test, qa and self-improve. Needs the scripts of craft-research, root-cause, ste-writing and comment-rules. The run can be autonomous, manual, or mixed: you keep the decisions that you pick. A settings file and an optional guard hook keep the agents inside your limits. Has a script (Node 18+, git) |
| ste-writing | Has a script that counts words, and finds words to avoid and phrases that sound generated (Node 18+) |
| test-rules | |
| ts-types | |
| ui-skills-root | |
| venue-research | |
| wait-what | User-invoked only (`/wait-what`). Grilling uses it at the end |

## Test the scripts

```sh
node --test custom-skills/craft-research/look.test.mjs custom-skills/self-improve/improve.test.mjs custom-skills/software-factory/factory.tickets.test.mjs custom-skills/software-factory/factory.merge.test.mjs custom-skills/software-factory/factory.stages.test.mjs custom-skills/software-factory/guard.test.mjs custom-skills/software-factory/writing.test.mjs custom-skills/software-factory/cause.test.mjs custom-skills/software-factory/craft.test.mjs custom-skills/software-factory/agents.test.mjs custom-skills/software-factory/mode.test.mjs custom-skills/software-factory/breaks.test.mjs
```

The tests use temporary folders. They do not start Claude, and they do not change `~/.claude`. They take about two minutes on Windows.

## Licence

MIT, see [LICENSE](LICENSE). Some skills come from other MIT projects. Those projects and their licences are in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). A folder with its own `LICENSE` file uses that licence.

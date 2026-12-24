# custom-integrations-for-agents

Custom Claude Code skills, kept in one place so other machines and agents can use them.

## Install on another machine

```sh
git clone https://github.com/Bigstonks1/custom-integrations-for-agents.git
cd custom-integrations-for-agents
npm run install-skills            # shows what is new and what changes
npm run install-skills -- --yes   # copies to ~/.claude/skills, and keeps a backup of each replaced skill
```

To update, run `git pull` and install again. Without Node, copy the folders in `custom-skills/` to `~/.claude/skills/`.

`extract-taste` works better with the [Awwwards MCP server](https://github.com/INSANE0777/Awwwards-mcp) (optional, Node 22.13+). It reads only public pages, and needs no account.

```sh
# macOS and Linux
claude mcp add --scope user awwwards -e AWWWARDS_MCP_PROFILE=core -- npx -y awwwards-mcp@1.24.0
# Windows, in PowerShell. Git Bash changes "/c" into a path
claude mcp add --scope user awwwards -e AWWWARDS_MCP_PROFILE=core '--' cmd /c npx -y awwwards-mcp@1.24.0
```

## Folders

```
custom-skills/<name>/   one skill
  SKILL.md              what the agent reads first
  references/           long formats, read only when a step needs them
  scripts/, tests/      in a skill with many scripts. A small skill keeps them beside SKILL.md
scripts/                install and check this repo
tests/                  tests of scripts/
```

The skill folders are flat on purpose. Skills point to each other by path, and Claude Code looks for `skills/<name>/SKILL.md`. The groups are only in this file.

### One rule, one home

- **A rule lives in the skill that owns its topic.** Another skill links to the section. For example, `capture-3d` links to [When to stop](custom-skills/recreate/SKILL.md#when-to-stop) in `recreate`. There is no folder for shared rules.
- **A difference stands beside the link.** Write "Here, the target is 90". Do not change the home for one skill. A skill that needs a different rule, and not only a different value, keeps its own.
- **A short safety rule is repeated on purpose**, because an agent can skip a link. `custom-skills/upkeep/repeats.json` lists each repeat that you want to keep, with the reason.

`npm run check` stops if two skills have the same sentence of 11 words or more, or if a link names a section that is gone. It changes nothing: you pick one home, or add the sentence to the list. `/upkeep` also shows sentences that are almost the same, and asks you about each one.

## Skills

A note that starts with a command is for a skill that only you can start. Claude can start the others when they fit.

### Plan and decide

Agree on what to build before the build starts.

| Skill | Note |
|---|---|
| [grilling](custom-skills/grilling/SKILL.md) | Interview in rounds until no decision is open |
| [grill-me](custom-skills/grill-me/SKILL.md) | `/grill-me`. Grilling that writes no files |
| [grill-with-docs](custom-skills/grill-with-docs/SKILL.md) | `/grill-with-docs`. Grilling that also keeps the glossary and the decision records |
| [domain-modeling](custom-skills/domain-modeling/SKILL.md) | Keeps `GLOSSARY.md` and ADRs |
| [asking-the-user](custom-skills/asking-the-user/SKILL.md) | Rules for picker questions and subagent counts. Other skills point to it |
| [in-your-own-words](custom-skills/in-your-own-words/SKILL.md) | `/in-your-own-words`. Says your goal back to you. Grilling uses it at the end |
| [wait-what](custom-skills/wait-what/SKILL.md) | `/wait-what`. Explains the last message again. Grilling uses it at the end |
| [diagramming](custom-skills/diagramming/SKILL.md) | Asks once for the method: plain text, Mermaid, Excalidraw or draw.io |

### Research and design

Find good examples, and compare versions.

| Skill | Note |
|---|---|
| [craft-research](custom-skills/craft-research/SKILL.md) | Finds what good work looks like in a craft (charts, interfaces, text, music) before the build. Writes a brief of rules with a source and a check, and a way to look at the result. Scripts: Node 18+ |
| [venue-research](custom-skills/venue-research/SKILL.md) | Finds papers from peer-reviewed venues first |
| [extract-taste](custom-skills/extract-taste/SKILL.md) | Turns a site, image, video or app into a canvas of its style in real code. Looks on Awwwards if you name no source. Can record a site that moves, on desktop or phone, and list what moved. Script: Node 18+ and Chromium |
| [refine-taste](custom-skills/refine-taste/SKILL.md) | Brings an `extract-taste` canvas closer to its source, one version at a time. You can comment on the canvas in the browser. Uses a server on your machine only. Script: Node 18+ |
| [recreate](custom-skills/recreate/SKILL.md) | `/recreate <url>`. Rebuilds a page, a section or an element, and scores the rebuild against the source. You choose how much, or `auto`. Uses extract-taste and capture-3d. Script: Node 18+ and Chromium |
| [capture-3d](custom-skills/capture-3d/SKILL.md) | `/capture-3d <url>`. Reads the camera, lights, materials and motion of a live Three.js scene, and can rebuild it. You choose how much, or `auto`. Uses extract-taste. Script: Node 18+ and Chromium |
| [ab-test](custom-skills/ab-test/SKILL.md) | Compares versions of a UI or a logic design: references, prototypes, your pick, then the real build |
| [ui-skills-root](custom-skills/ui-skills-root/SKILL.md) | Picks a UI skill from the ui-skills.com registry |

### Rules for code and text

Claude loads these when the work needs them.

| Skill | Note |
|---|---|
| [design-pattern-tan-pocock](custom-skills/design-pattern-tan-pocock/SKILL.md) | Entry point that loads the rule skills of this group |
| [module-design](custom-skills/module-design/SKILL.md) | Deep modules, seams and small interfaces |
| [ts-types](custom-skills/ts-types/SKILL.md) | TypeScript types that make wrong states impossible |
| [react-state](custom-skills/react-state/SKILL.md) | One reducer for each screen, and few effects |
| [test-rules](custom-skills/test-rules/SKILL.md) | What to test, and which tests to remove |
| [comment-rules](custom-skills/comment-rules/SKILL.md) | Rules for code comments. Script that checks the comments of a change: Node 18+, git |
| [ste-writing](custom-skills/ste-writing/SKILL.md) | Simplified Technical English. Script that counts words, and finds phrases that sound generated: Node 18+ |
| [improve-codebase-architecture](custom-skills/improve-codebase-architecture/SKILL.md) | `/improve-codebase-architecture`. Finds shallow modules, and shows how to make them deep |

### Understand and verify an app

Know what the app does, and prove that it works.

| Skill | Note |
|---|---|
| [create-verification-skill](custom-skills/create-verification-skill/SKILL.md) | `/create-verification-skill`. Makes a `verify-<app>` skill that drives your app |
| [maintain-verification-skill](custom-skills/maintain-verification-skill/SKILL.md) | `/maintain-verification-skill`. Keeps that skill true to the app |
| [feature-map](custom-skills/feature-map/SKILL.md) | `/feature-map`. Maps every feature, service and connection. Uses the `verify-<app>` skill |
| [maintain-feature-map](custom-skills/maintain-feature-map/SKILL.md) | `/maintain-feature-map`. Updates the map after the code changes |
| [pinpoint](custom-skills/pinpoint/SKILL.md) | `/pinpoint <area>`. Zooms in on one part of the map |
| [qa](custom-skills/qa/SKILL.md) | `/qa <area>`, `diff`, `full` or `retest <ticket>`. Finds bugs in the running app, and writes tickets |
| [root-cause](custom-skills/root-cause/SKILL.md) | Finds and proves the cause of a bug, then fixes the cause and not the symptom. Script that checks a cause note: Node 18+, git |
| [statechart](custom-skills/statechart/SKILL.md) | `/statechart`. Checks a TLA+ model or a Lean 4 proof, and draws it. Needs Node 22.18+, and mise or elan for its tools |
| [visualize-work](custom-skills/visualize-work/SKILL.md) | Shows your agents live, as workers in a small world in the browser. You choose the world: a restaurant, an assembly line, a town of your folders, or one made for your project. Reads local session files only. Script: Node 18+ |

### Automate

Let agents work alone, inside your limits.

| Skill | Note |
|---|---|
| [software-factory](custom-skills/software-factory/SKILL.md) | `/software-factory <idea>`. From an idea to a branch, a pull request or a merge. Autonomous, manual or mixed. Uses craft-research, ab-test, qa and self-improve, can prove a risky design with statechart before the build, can list old tests that prove nothing, and can show its agents live with visualize-work. Needs the scripts of craft-research, root-cause, ste-writing and comment-rules. A settings file and an optional guard hook keep the agents inside your limits. Script: Node 18+, git |
| [self-improve](custom-skills/self-improve/SKILL.md) | `/self-improve`. Finds lessons in a session and edits skills or project checks, with a log, undo and redo. Proves an edit with a replay that another agent judges without labels. `prune` finds rules that no longer help. Optional hook. Script: Node 18+ |
| [upkeep](custom-skills/upkeep/SKILL.md) | `/upkeep`. Checks that the skills and CLAUDE.md agree with each other, are up to date, and still do what you want. Finds rules that two skills repeat. Asks you about real situations, and fixes only what you approve. Edits through self-improve. Script: Node 18+ |

## Check and test

```sh
npm run check   # dead links and sections, repeated rules, and skills that this file does not show
npm test        # the same check, then all tests
node scripts/run-tests.mjs recreate   # only the test files with this word in their path
```

The tests use temporary folders. They do not start Claude, and they do not change `~/.claude`. They take about three minutes on Windows. Tests that open a browser run one file at a time, and are skipped if there is no Chromium.

## Licence

MIT, see [LICENSE](LICENSE). Some skills come from other MIT projects. Those projects and their licences are in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). A folder with its own `LICENSE` file uses that licence.

# Setup questions

Ask as the `asking-the-user` skill says. Ask every question that applies. Do not decide one silently.

## 1. Find the facts first

Do not ask for these. Find them, and use them in the questions:

- Is this a new project or an existing one? What does the idea touch: screens, logic, data, an API?
- How clear is the idea? Name the decisions that are open.
- The check commands (tests, types, lint, build), and the command that prepares a new worktree (for example `npm ci`). Run the checks one time on the base branch. If they fail now, tell the user: each ticket would fail too.
- The remote, the base branch, the branch protection, and if `gh` or a similar tool is signed in.
- `.claude/skills/verify-*`: is there one? Is there a `map/` in it? With one, the plan names the features that each ticket can break. With a map that is missing or old, name `/feature-map` or `/maintain-feature-map` as a step before the run. The user starts them.
- `node <self-improve folder>/improve.mjs setup`: is there a setup?
- The permission mode. If Claude Code asks for each command, the run stops at each question. Tell the user this before the run, and let them choose the mode. Do not change it yourself.
- Saved ab-test results in `docs/ab-tests/*.md` and `.factory/runs/*/ab-test/*.md`. A pick for a question of this idea is a decision: put it in the plan, and do not ask or test that question again.
- The risky states of the idea: money, syncing, retries, a queue, a lock, or two people or programs that write the same data. With one of them, run `F model tools`. It says if this machine can check a model, and what the first check downloads.
- Earlier picks of the user in `.factory/taste.md`. They say what the user likes.
- The crafts that decide if the result is good (charts, interface, text, music), the installed skills that cover them, and the briefs in `docs/craft/`.
- The files that a ticket must not change without the user: CI, the config of the linter, types and tests, deploy files, secrets. These go in `guard.protectedFiles`.
- The `visualize-work` skill: is it installed, and does the project have a `.visualize-work/world.json`?
- Another hook on `PreToolUse` in the project. The guard works next to it.
- The size: about how many tickets, and how many of them can run at the same time.

## 2. Make the questions personal

Put a fact in each question, and give the reason in the recommended option. The words "your project" in a question mean that you did not look.

- Not: "Do you want an A/B test?"
- But: "The notes list has no design yet, and the idea names two ways to search. Do I test versions of that screen first?"

Recommend what fits this idea, not always "on". For a change with no screen and one clear design, recommend no ab-test. For work on payments or data that can be lost, recommend review, verify, and the user at `merge` and `finish`.

## 3. Five screens

Each screen is one `AskUserQuestion` call. If a screen has more than four questions, use a second call. Leave out a question only if an earlier answer makes it empty.

**Screen 1: who decides, and what runs**

| Question | Setting | Say in the options |
|---|---|---|
| How much do I decide alone? | `mode` | **Autonomous** (`autonomous`): you answer the setup and the grilling, and then I work to the end without questions / **Mixed** (`mixed`): you keep the points that you pick next / **Manual** (`manual`): I stop at each point and wait for you. Recommend `mixed` for a first run, or if the idea has a look or a sound. Name how many times each one would stop for this idea. |
| Grilling: do I ask you about the open decisions first? | `grilling` | Name the open decisions. **Grilling** (`plain`): questions only / **Grilling with docs** (`docs`): I also write the terms to `GLOSSARY.md` and the hard decisions to ADRs / **No** (`off`): I choose, and list the assumptions. Recommend `docs` for a project that will grow, or that has a glossary. |
| Craft research: do I learn what good work looks like before I plan? | `research` | Name the crafts that you see in the idea, and the skill that covers each one. **Only the gaps** (`gaps`): I use the installed skills, and search the web for the rest / **Each craft** (`all`): I also search where a skill exists / **No** (`off`). Recommend `gaps` if the result needs a craft that no installed skill covers. If each craft has a skill, recommend `off`: builders load those skills alone. Say that rules prevent mistakes, and that ab-test is better if taste decides. |
| ab-test: do I compare versions of the open designs? | `abTest` | Name the screens or the models. |
| Formal check: do I prove the design on a small model before I build? Ask only if the facts show a risky state. | `model` | Name the risky state, and one thing that must never happen, such as "a user pays two times". **Yes** (`true`): a tool tries each order of events, and finds the ones that break a rule. Name the download, if `F model tools` named one. **No** (`false`): only tests look for it. Recommend "yes" if an error costs money or data. Say that it checks the design and not the code: tests connect the two. |
| Review: does a second agent review the code of each ticket? | `review` | "No" keeps the tests and the acceptance check. |
| Verify and QA: do I drive the real app and try to break it? | `verify` | Name the `verify-<app>` skill, or say that there is none. |
| Test check: do I look for old tests that prove nothing? Ask only if the project has tests. | `testCheck` | Name the number of tests, and the folder. **Yes** (`true`): at the end, an agent looks at the tests near the change. It breaks the code in a copy, and lists each test that does not notice. The run deletes none, and you decide later / **No** (`false`). Recommend "yes" if the project has many tests that agents wrote. |

**If the mode is `mixed`,** ask two more questions, each with more than one answer. What the user does not pick, you decide alone. Leave out a point whose stage is off.

- "Which decisions before the build are yours?" The crafts (`crafts`) / The design (`design`) / The hidden scenarios (`scenarios`) / The plan (`plan`). Recommend `design` and `plan`.
- "Which decisions during the build are yours?" Each new try after a failure (`retry`) / Each ticket before its merge (`merge`) / The end (`finish`). Recommend `finish`. For a result that people see or hear, also recommend `merge`.

Put the answers in `approvals`. `autonomous` and `manual` have no `approvals`.

**Leave out the options that go against the mode,** because the script refuses them:

| Mode | Not possible |
|---|---|
| `autonomous` | `ask` for self-improve, new packages and workarounds. A second build without craft rules, because only the user judges it. |
| `manual` | `edit` for self-improve, and `allow` for new packages and workarounds. |

If the end is `merged` and the mode is `autonomous`, say it in plain words: "Code reaches `<base>`, and nobody looks at it first." An incomplete run still waits for the user before that merge.

**Screen 2: control**

| Question | Setting | Options |
|---|---|---|
| Self-improve: what happens with the lessons of this run? | `selfImprove` | Nothing (`off`) / Save proposed edits for later (`propose`) / Ask me at the end (`ask`) / Edit alone, with a log and undo (`edit`) |
| Where does the run end? | `end` | A local branch (`branch`) / An open pull request (`pull-request`) / Merged into `<base>` (`merged`). Offer the last two only if they can work here. |
| Only if verify is on and there is no `verify-<app>` skill: do I create one? | (none) | Yes: follow `../../create-verification-skill/SKILL.md` before the first ticket, or after the first ticket in a new project / No: I test by hand, with less proof, and the report says so |

**Screen 3: subagents**

| Question | Setting | Recommend |
|---|---|---|
| How many builders work at the same time? | `subagents.build` | The number of tickets that can run together, at most 3 for a first run |
| How many checkers? | `subagents.check` | 1 for each 2 builders |
| How many for craft research? (only with research) | `subagents.research` | 1 for each craft that no skill covers, at most 3 |
| How many for the prototypes? (only with ab-test) | `subagents.prototype` | 1 for each version |
| How many for verify and QA? (only with verify) | `subagents.verify` | The number of app instances that can run side by side. 0 if only one can run. |
| Do I build some tickets a second time, without the craft rules, to see if the rules help? (only with research) | `controlBuilds`, `subagents.control` | No (`false`). If yes, 1 at the same time. You pick between the two results, and nobody tells you which is which. Your reasons guide the next builders. Each one costs a second build, and its ticket waits for you. |

0 means that the main session does the work. Control builds need 1 or more. Recommend none if the user cannot be there to pick. Builders and checkers cannot both be 0.

**Screen 4: limits**

| Question | Setting | Recommend |
|---|---|---|
| Do I add a guard hook for the time of the run? It stops an agent that leaves its ticket. | `guard.hook` | Yes. Name the file: `.claude/settings.local.json`. "No" keeps only the check of each ticket before its merge. Then only the `ask-first` hook of `asking-the-user` stops a force-push or a skipped git hook, if it is installed. |
| A ticket needs a new package. What do I do? | `guard.newDependencies` | `ask`: I ask you, and park the ticket if you are away / `allow` / `block` |
| Which files must a ticket not change without you? | `guard.protectedFiles` | The files that you found, by name. |
| How far can the run go? | `limits` | 3 tries for each ticket, 12 tickets, and a total number of subagents (`maxAgents`). For the total, take 3 for each expected ticket. Add the researchers, prototypes, testers and the test check, and 1 for each control build. Give the number for this idea. |

**Screen 5: text, workarounds, diagrams and the live view**

| Question | Setting | Options |
|---|---|---|
| What happens when a text breaks the writing rules? | `writing` | Stop the step until it is correct (`block`, recommended) / Continue, and list it in the report (`warn`) / No check (`off`) |
| A bug has a cause that a ticket cannot correct. Can I use a workaround? | `guard.workarounds` | Ask me, and park the ticket if I am away (`ask`, recommended) / Yes, and list it in the report (`allow`) / No (`block`) |
| How do I draw the diagrams? | `diagrams` | The options of the `diagramming` skill (`text`, `mermaid`, `excalidraw`, `drawio`), or none (`off`) |
| Do you want to see the agents work, live in the browser? Leave it out if `visualize-work` is not installed. | `watch` | Name one world that fits this project, or the world that it has. **Yes** (`true`): each agent is a worker in a small world, and you see the tickets and who waits for you. It only reads, and uses no tokens during the run / **No** (`false`): you see only this session. Recommend "yes" for two or more builders. |

Name what the rules cover: the spec, tickets, commit messages, code comments, Markdown and the pull request. Recommend `warn` if the project writes its docs in a language other than English. If the project has its own style for commits, the builders follow it, and the length of the title still counts.

Tell the user what is fixed:

- **With and without the guard hook:** `.claude/`, `.factory/` and `.env` are protected. A deleted or skipped test stops a ticket. A fix needs a proven cause.
- **Only with the guard hook:** nobody skips git hooks or forces a push. If the user answered "No" to the hook, look for `ask-first.mjs` in the `PreToolUse` hooks of the user. If it is there, say: "The `ask-first` hook still stops a force-push or a skipped git hook." If it is not there, say it before the start: "Nothing blocks a force-push or a skipped git hook. The agents only have the instruction not to do it."

If the user names a command that must never run, put it in `guard.blockedCommands`.

[`guard.md`](guard.md) says what the guard does and what it cannot do.

If self-improve is on and has no setup, do its setup now (`../../self-improve/SKILL.md`, step 1). Nobody may be there later.

## 4. Save and confirm

Write the settings to a temporary file, then run `F settings save <file>`:

```json
{
  "mode": "mixed",
  "stages": { "grilling": "docs", "research": "gaps", "abTest": true, "model": false, "review": true, "verify": true, "testCheck": false, "selfImprove": "propose" },
  "approvals": ["plan", "design"], "end": "pull-request",
  "subagents": { "build": 2, "check": 1, "research": 2, "prototype": 3, "verify": 1 },
  "limits": { "triesPerTicket": 3, "maxTickets": 12, "maxAgents": 40 },
  "guard": {
    "hook": true,
    "protectedFiles": [".github/**", "eslint.config.*", "tsconfig*.json"],
    "blockedCommands": ["npm publish"],
    "newDependencies": "ask",
    "workarounds": "ask"
  },
  "writing": "block", "diagrams": "text", "watch": true, "controlBuilds": false,
  "checks": ["npm test", "npm run lint"], "prepare": "npm ci"
}
```

If you did not ask about the formal check, set `model` to `false`. Do the same with `testCheck` and `watch`.

`checks` and `prepare` are facts that you found, and the script runs them. Show them with the other settings, because the user must see each command that runs. Then ask one question: "Do I start with these settings?"

If the hook is on, run `F guard show`, show the entry, and ask: "Do I add this hook to `<file>` until the run ends?" The answer on screen 4 is not a yes to this change. After a clear yes: `F guard install --answer "<their words>"`. Then run `F start` as its own command. It refuses if Claude Code does not run the hook.

## 5. The live view, if `watch` is on

Do this before `F start`. After the start, the guard stops each change in the user's checkout.

1. **No world yet:** follow `../../visualize-work/SKILL.md`, steps 1 to 4. Ask its questions now. The yes to `watch` did not answer them.
2. **A world exists:** use it. Do not ask again.
3. If `controlBuilds` is on, set `show.detail` in `world.json` to `tools`. The names and files of the agents can tell the user which build is which.
4. Run its `serve` command, and give the user the address. The page shows the run when it starts.

The live view is not a check. If it breaks during the run, tell the user, and continue the run.

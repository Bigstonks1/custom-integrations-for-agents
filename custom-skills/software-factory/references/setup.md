# Setup questions

Ask as the `asking-the-user` skill says. Ask every question that applies. Do not decide one silently.

## 1. Find the facts first

Do not ask for these. Find them, and use them in the questions:

- Is this a new project or an existing one? What does the idea touch: screens, logic, data, an API?
- How clear is the idea? Name the decisions that are open.
- The check commands (tests, types, lint, build), and the command that prepares a new worktree (for example `npm ci`). Run the checks one time on the base branch. If they fail now, tell the user: each ticket would fail too.
- The remote, the base branch, the branch protection, and if `gh` or a similar tool is signed in.
- `.claude/skills/verify-*`: is there one? Is there a `map/` in it?
- `node <self-improve folder>/improve.mjs setup`: is there a setup?
- The permission mode. If Claude Code asks for each command, the run stops at each question. Tell the user this before the run, and let them choose the mode. Do not change it yourself.
- The size: about how many tickets, and how many of them can run at the same time.

## 2. Make the questions personal

Put a fact in each question, and give the reason in the recommended option. The words "your project" in a question mean that you did not look.

- Not: "Do you want an A/B test?"
- But: "The notes list has no design yet, and the idea names two ways to search. Do I test versions of that screen first?"

Recommend what fits this idea, not always "on". For a change with no screen and one clear design, recommend no ab-test. For work on payments or data that can be lost, recommend review, verify, and an approval before the end.

## 3. Three screens

Each screen is one `AskUserQuestion` call. Leave out a question only if an earlier answer makes it empty.

**Screen 1: what runs**

| Question | Setting | Say in the options |
|---|---|---|
| Grilling: do I ask you about the open decisions first? | `grilling` | Name the open decisions. "No" means that you choose, and list the assumptions. |
| ab-test: do I compare versions of the open designs? | `abTest` | Name the screens or the models. |
| Review: does a second agent review the code of each ticket? | `review` | "No" keeps the tests and the acceptance check. |
| Verify and QA: do I drive the real app and try to break it? | `verify` | Name the `verify-<app>` skill, or say that there is none. |

**Screen 2: control**

| Question | Setting | Options |
|---|---|---|
| Self-improve: what happens with the lessons of this run? | `selfImprove` | Nothing (`off`) / Save proposed edits for later (`propose`) / Ask me at the end (`ask`) / Edit alone, with a log and undo (`edit`) |
| Where does the run end? | `end` | A local branch (`branch`) / An open pull request (`pull-request`) / Merged into `<base>` (`merged`). Offer the last two only if they can work here. |
| Where do I stop for your approval? (more than one answer) | `approvals` | The plan (`plan`) / The design pick (`design`, only with ab-test) / Before the end (`finish`) / Nowhere |
| Only if verify is on and there is no `verify-<app>` skill: do I create one? | (none) | Yes: follow `../../create-verification-skill/SKILL.md` before the first ticket, or after the first ticket in a new project / No: verify by hand, with less proof |

If ab-test is on and `design` is not picked, say what it means: "I take the version with the best score. The report shows the others."

**Screen 3: subagents**

| Question | Setting | Recommend |
|---|---|---|
| How many builders work at the same time? | `subagents.build` | The number of tickets that can run together, at most 3 for a first run |
| How many checkers? | `subagents.check` | 1 for each 2 builders |
| How many for the prototypes? (only with ab-test) | `subagents.prototype` | 1 for each version |
| How many for verify and QA? (only with verify) | `subagents.verify` | The number of app instances that can run side by side. 0 if only one can run. |

0 means that the main session does the work. Builders and checkers cannot both be 0.

If self-improve is on and has no setup, do its setup now (`../../self-improve/SKILL.md`, step 1). Nobody may be there later.

## 4. Save and confirm

Write the settings to a temporary file, then run `F settings save <file>`:

```json
{
  "grilling": true, "abTest": true, "review": true, "verify": true, "selfImprove": "propose",
  "approvals": ["plan", "design"], "end": "pull-request",
  "subagents": { "build": 2, "check": 1, "prototype": 3, "verify": 1 },
  "checks": ["npm test", "npm run lint"], "prepare": "npm ci"
}
```

`checks` and `prepare` are facts that you found, and the script runs them. Show them with the other settings, because the user must see each command that runs. Then ask one question: "Do I start with these settings?"

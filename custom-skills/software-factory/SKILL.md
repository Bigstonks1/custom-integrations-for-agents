---
name: software-factory
description: End-to-end autonomous development in this Claude Code session, from an idea to a branch, a pull request or a merge. Asks how to run (grilling, craft research, ab-test, a formal check of the design, review, verify and QA, a check of old tests, self-improve, end point, subagents, a live view of the agents, and if the run is autonomous, manual or mixed), then plans tickets, builds them with tests in git worktrees, checks them, and reports. Can be resumed. Start with /software-factory <idea> or /software-factory resume.
disable-model-invocation: true
argument-hint: "<idea or spec path> | resume | settings"
---

# Software factory

You run the factory. Builders build, other agents check, and `factory.mjs` keeps the state. At the start, the user decides how the run works, and how much you decide alone.

`F` = `node <this folder>/scripts/factory.mjs`. Run it in the project folder, not in a worktree. It refuses a step that breaks a rule, and says what to do. **Do not work around a refusal, and do not edit `run.json`.** After each command it names the next step. `F status` shows everything.

The script holds these rules, so you do not have to count or remember:

- A ticket starts only when its blockers are done, and a builder place is free.
- Too many failed tries (3, if the user did not change it) park a ticket. Tickets that do not depend on it continue.
- A ticket that changes a protected file, deletes or skips a test, or adds a dependency stops until the user allows it.
- Code reaches the run branch only through `F merge`.
- A fix needs a proven cause: a cause note, a test that fails on the old code, and a different agent that checks the cause. A workaround stops until the user allows it.
- With craft research on, each ticket names the craft rules that it must meet, and a different agent checks each one.
- With the formal check on, each ticket names the rules of the model that its code must keep. Each rule needs a test with its name, and a different agent checks it.
- Each subagent needs a place. The settings limit the places of each kind, and the total for the run.
- If a ticket has two builds, the user judges them, and no agent does. The user does not know which build is which.
- The builder of a ticket cannot check it. A check is for one commit only.
- The script runs the project checks itself, before and after each merge into the run branch. It undoes a merge that breaks them.
- A run cannot end while a stage that is on has no result, or an approval is missing.
- The text for people follows the writing rules: the spec, tickets, commits, comments, Markdown, report and pull request. The setting `writing` says if a break stops the step.
- The report names each check that was off.

If the guard hook is on, it also stops a tool call that leaves these limits. [`references/guard.md`](references/guard.md) says how. **Only the user changes a limit.** If one stops you, ask the user, or park the ticket and continue.

| The user types | Do |
|---|---|
| `/software-factory <idea>` | Start at step 1. If a run is active, `F status` shows it. Ask: resume it, or end it. |
| `/software-factory resume` | Go to [Resume](#resume). |
| `/software-factory settings` | Do step 1 only. |

## 1. Setup

Read [`references/setup.md`](references/setup.md). It has the questions, and how to make them fit this project and idea.

- **No saved settings:** find the facts, ask the five screens, then save: `F settings save <file.json>`.
- **Saved settings:** run `F settings`. Show them, and ask: use them (recommended) / change some / ask everything again.

`F settings` prints a confirm code. Use it only after the user said yes to exactly these settings.

**The setup answers are the user's yes** for the subagents, the commits on the run branch, and the end point that they picked. Other skills ask about these again. Do not ask twice: [`references/other-skills.md`](references/other-skills.md) has the answer to give for each one.

**If `watch` is on,** the user wants to see the agents work. Make the world and open the page before step 2, as part 5 of `references/setup.md` says.

## Mode

The setting `mode` says who decides at each point:

- **`autonomous`**: after the setup and the grilling, you decide all of them. Do not ask. Park what you cannot do.
- **`manual`**: the user decides all of them.
- **`mixed`**: the user decides the points in `approvals`, and you decide the others.

| Point | What the user decides | Record it |
|---|---|---|
| `crafts` | Which crafts to research | `F topics <name> ... --answer "<words>"` |
| `design` | The pick of an ab-test | `F approve design` |
| `scenarios` | If the hidden scenarios are right | `F approve scenarios` |
| `plan` | The tickets, before the build | `F approve plan` |
| `retry` | How to continue after a failed try | `F approve retry <id>` |
| `merge` | Each ticket, before its merge | `F approve merge <id>`, or `F revise <id>` for a change |
| `finish` | The end | `F approve finish` |

Each of these commands needs `--answer "<words>"`. For a point that you decide, do not write words for the user. Decide, and give the reason with `--evidence` or in `summary.md`. The report says who decided what.

At `merge`, let the user try the result: say how to open it, and what the checks found. Continue with the other tickets while one waits.

The agents still build, test and check in each mode. The limits of the script are the same in all three. The user can change the mode during a run: see the end of [When to stop and ask](#when-to-stop-and-ask).

## Subagents

Open a place before you start a subagent. Put its name in the description of the subagent:

- A builder: `F take` opens it.
- All others: `F agent check|research|prototype|verify|other <name>`. When it returns: `F agent done <name>`. `F check` does this for you. A final reviewer is `check`. An agent that searches the code, writes the model or replays a lesson is `other`.

To continue a subagent that ran already, open its place again with the same name, and send it a message. It does not count as a new one. A new subagent always gets a new name. If the total is used up, ask the user, or finish with what is done.

## 2. Start

```
F start <run-name> --idea "<one sentence>" --base <branch> --confirm <code>
```

This makes the branch `factory/<run>` and a worktree for it. The user's checkout does not change. All notes go in `.factory/runs/<run>/`. Git ignores that folder. `.factory/settings.json` is not ignored. The user decides if it goes into the repo.

## 3. Decide

1. **Grilling, if it is on.** The setting says which one:
   - `plain`: follow `../grilling/SKILL.md` with the user.
   - `docs`: follow `../grill-with-docs/SKILL.md`. Write the agreed terms and ADRs in the run worktree, and commit them there. The builders read them.

   This is the last long talk before the build. It happens in each mode, if grilling is on. Also ask about the accounts, keys and services that the work needs.
2. Write `.factory/runs/<run>/spec.md`: the goal, the decisions, what is out of scope, and how a person sees that it works. If grilling is off, write it from the idea and the code. Mark each choice that you made as an assumption. The report repeats them.
3. **Craft research, if it is on:** follow `../craft-research/SKILL.md`. Name at most 3 crafts that the result of this idea depends on, with the reason for each one. If the user decides `crafts`, ask right after the grilling, and use `--answer`: `F topics <name> ... --answer "<words>"`, or `F topics none --answer "<words>"`. If you decide, use `--evidence "<reason>"`.

   Each craft gets one brief in `.factory/runs/<run>/craft/<name>.md`. `gaps` searches the web only for what no installed skill covers. `all` searches for each craft. Start the researchers with the brief in `references/briefs.md`. Open one link of each brief yourself, and compare it with its rule.
4. **ab-test, if it is on:** follow `../ab-test/SKILL.md` for each design question that is still open. A saved pick from an earlier ab-test closes its question. Put each pick in `spec.md`. If nothing is open, record `skipped`. A craft rule that all versions must meet is a constraint. Do not use it as a criterion too.

```
F stage grilling --result pass --evidence "spec.md"
F stage research --result pass --evidence "<which skills and pages gave the rules>"
F stage abTest --result pass --evidence "<question: pick and reason>"
```

**If the user decides `design`,** ask as step 4 of `ab-test` says, and wait. For a question of taste, the user picks before they see your scores. Before you record `pass`, run `F approve design --answer "<words>"`. If you decide, pick the references and the version with the best scores. Say in the evidence what it does worse than the others.

5. **Formal check of the design, if `model` is on:** follow [`references/model.md`](references/model.md). It proves the rules of the design on a small model, before code exists. A bug path means that `spec.md` is wrong. Correct it now.
6. **Hidden scenarios, if verify is on:** write `.factory/runs/<run>/hidden/scenarios.md` from the spec, as [`references/briefs.md`](references/briefs.md) says. If the user decides `scenarios`, show them, and run `F approve scenarios --answer "<words>"`. A builder that knows the test can build for the test. So do not show them to a builder or a checker. Do not name their path.

## 4. Plan

First design what the tickets share. Follow `../module-design/SKILL.md` for each module that two or more tickets use. Write its name, its interface and its owner ticket in `spec.md`, under "Shared modules". Without this, two builders at the same time make two interfaces for one thing.

**Look up what exists.** If the project has a `.claude/skills/verify-<app>/`, read its `map/README.md`, and the rows of the inventory and connections that the idea touches. With no map, read its `features/`. Follow each connection one step from what a ticket changes: a feature at the other end can break. The map says where to look. The code is right if they differ.

Then split the spec into tickets. Write `.factory/runs/<run>/tickets/<id>.md` for each one, as [`references/briefs.md`](references/briefs.md) says. Then write `plan.json`, and run `F plan <file>`:

```json
[{ "id": "01-notes-list", "title": "A user sees the saved notes", "kind": "feature", "blockedBy": [] },
 { "id": "02-search", "title": "A user finds a note by a word", "kind": "feature", "blockedBy": ["01-notes-list"] }]
```

- Each ticket is a thin slice through all the layers, and can be checked alone. One agent can finish it in one context.
- A ticket is blocked only by a ticket that it cannot work without. Two tickets that change the same files also need an order. A feature whose criteria use behaviour that a `fix` corrects waits for that fix.
- `kind` is `fix` for a ticket that corrects wrong behaviour, and `feature` for all others. Each bug that a stage finds later is a `fix`.
- With a map or `features/`, each ticket file has a line "**Could break:**". It has the IDs of the features that must still work, or "none:" and the reason. The checker tries each one. `F plan` says which rows of the map are old.
- With craft briefs, each ticket file has a line "**Craft rules:**" with the ids that it must meet, or "none:" and the reason. `F plan` lists each rule that no ticket uses.
- With a checked model, each ticket file has a line "**Model rules:**" with the names that its code must keep, or "none:" and the reason. `F plan` refuses a rule that no ticket keeps.
- If `controlBuilds` is on, put `"control": true` on the tickets that the user wants to compare. Recommend 1 or 2 tickets where people see, hear or read the result. Each one costs a second build, and the ticket waits for the pick of the user.
- In a new project, ticket 01 makes the app start and the checks pass.

If a ticket needs a protected file or a new package, say so when you show the plan. After a yes: `F allow <id> <file> --answer "<words>"`.

`F plan` prints a map of the tickets: what blocks what, and what runs at the same time. Show it to the user. If `diagrams` is `excalidraw` or `drawio`, draw that map as the `diagramming` skill says.

If the user decides `plan`, show the tickets, and then run `F approve plan --answer "<words>"`. You can add tickets later with the same command. New ones need a new approval.

## 5. Build

Repeat until `F ready` names no ticket and nobody builds:

1. **Take.** For each ready ticket: `F take <id> --builder <name>`. It prints the worktree, the branch and the last failure. Start a subagent with the builder brief from `references/briefs.md`. Start all free places at the same time. Do not use `isolation: "worktree"`: that worktree starts from the default branch, not from the run branch.
   **Control build.** If the ticket has `"control": true`, also run `F control <id> --builder <other name>`. It makes the same ticket without its craft rules. Start that builder at the same time, with the builder brief. Say nothing about craft rules, the look note or a comparison. In your brief, do not use the word "control".
2. **Lock.** When the builder reports: `F built <id>`. A ticket with craft rules needs a look note: the builder looked at its whole result, and made the weakest part better. If the writing rules refuse a text, send the list back to the same builder. Do the same if it refuses the cause note or the look note. The builder has the facts, so do not write the note yourself. If it could not finish: `F fail <id> --reason "<why>"`.
3. **Test.** `F test <id>`. Run it in the background if the checks are slow.
4. **Check.** Give a different agent the checker brief. Then record what it found:
   ```
   F check <id> --by <name> --kind accept,review --pass --evidence "<what it saw>"
   F check <id> --by <name> --kind review --fail "<reason that the next builder can use>"
   ```
   `accept` (each acceptance criterion is true) always runs. `cause` (the cause is true, and the fix removes it) runs for each `fix`, and for each ticket that failed before. Give the checker the cause note, the log of the old code, and the list of signs from `F built`.

   `craft` runs for each ticket that names craft rules. Its evidence has one result for each id, from the running result and not from the code.

   `model` runs for each ticket that names rules of the model. Its evidence has one result for each rule.

   `review` (the code is good) runs if review is on. Open the changed files yourself for a sample of the claims.

   **User pick.** Do this for a ticket with a control build, after its checks pass. `F compare <id>` names the two results A and B. Show them as "User pick" in `references/briefs.md` says, and give no opinion. Then record it: `F pick <id> A|B|tie|change --answer "<words>" --evidence "<what differs>"`.

   **Only the user judges taste.** If the user is away, the ticket waits, and the others continue. After a pick of the control build, or `change`, do 2 again.

   `.factory/taste.md` keeps each pick and its reason. `F take` gives its path to the next builders, also in later runs.
5. **Merge.** If the user decides `merge`, show the result first. Then `F merge <id>`. After a conflict, the builder merges the run branch into its branch, and the ticket goes back to 2.

If the user decides `retry`, tell them the reason, and ask how to continue. A failed ticket gets a builder with the reason. If the check named a small fault, continue the same builder: `F take` with its name, then a message. If the approach was wrong, start a new one.

The reason is a symptom. The builder must find the cause before it changes the code, as `../root-cause/SKILL.md` says. If two tries fail for the same reason, do not send the same brief again. Read the code and the cause notes yourself. Then correct the ticket, split it, or give the builder a different approach.

If the user must do something for one ticket (a key, an account, a decision that `spec.md` does not have), run `F park <id> --reason "<what you need>"`, and continue with the others.

## 6. Final stages

Do the stages that are on, in this order. Record each one with `F stage <name> --result pass|fail|skipped --evidence "<text>"`.

1. **review:** an agent that built nothing reads the full diff of the run branch against the base. It looks for what a ticket review cannot see: duplicate code, two ways to do one thing, and gaps against `spec.md`. It also looks at the architecture, as the final review brief says. An architecture note is a suggestion for `summary.md`. **It never becomes a ticket in this run**, because the user picks the refactors. If the run has only one ticket, its checker read the same diff. Give that checker part 2 of the brief too, and record `skipped` with that reason.
2. **verify:** put all evidence in `.factory/runs/<run>/evidence/`.
   - **With a `verify-<app>` skill:** drive the real app from the run worktree with it, then follow `../qa/SKILL.md` with the target `diff`. Record with `--method skill`.
   - **With none:** start the app as its README says, and use it as a user does, with a browser or the command line. For each changed feature, try the main path, wrong input, and one feature next to it. Also try each feature that a ticket names under "Could break". Prove each bug two times. Record with `--method hand`. The report says that this proof is weaker.
   - **Then the hidden scenarios:** give a new agent the tester brief. If one fails, write a ticket that describes the wrong behaviour, and do not copy the scenario into it. After the fix, run all of them again, at most 2 rounds. Never change a scenario to make it pass. If one is wrong, record `fail`, and tell the user why.
3. **testCheck:** an agent that built nothing looks for old tests that earn no place. Give it the "Test check brief" in `references/briefs.md`, and write its list to `.factory/runs/<run>/tests.md`. The run deletes and corrects none of them, so a finding never becomes a ticket.
4. **selfImprove:** read `../self-improve/SKILL.md`, and follow "In a software-factory run".

A problem from `review` or `verify` becomes a new ticket of the kind `fix`: `F plan <file>`, then step 5. Describe the symptom in it. If a stage also found a cause, give it to the builder as an idea to test.

Do the stage again after it. Do at most 3 rounds. Then record `fail` with what is left. If code lands after verify, check again what it can affect, and record verify again.

## 7. Report and deliver

1. Write `.factory/runs/<run>/summary.md`, in STE and at most one page: what a user can do now, how to try it, and what the user must do next. Add the risks, and the choices that you made alone. Do not hide a parked ticket or a failed stage.
   Give each architecture suggestion one line there: the modules, the problem, and what to do. Name `/improve-codebase-architecture` as the way to continue.
2. If `diagrams` is not `off`, write `.factory/runs/<run>/map.md`: a diagram of what was built, from the code and not from the plan. Follow the `diagramming` skill, with the method in `diagrams`. If grilling made a final map, name each difference. For a file method, put a link to the file.
3. `F report` adds the tickets, the tries, the stages, the approvals and the list of what was off.
4. If the run ends beyond a local branch and there is a remote, write `.factory/runs/<run>/pr.md`. Line 1 is `# <title>`. The rest is the text:
   - **The project has a pull request template:** use its sections.
   - **It has none:** "What changed", "Why", "How to try it", "Proof" and "Risks". Take them from the report, and keep it short. Name each ticket that is not done.
5. If the user decides `finish`, show the report, and then run `F approve finish --answer "<words>"`.
6. `F gate`. If it refuses, do what it says.
7. Deliver, as far as the user picked and no further:
   - **branch:** nothing more. Do not push.
   - **pull-request:** push the run branch, and open the pull request with the title and text of `pr.md`. `F finish` compares them, if `gh` can read the pull request.
   - **merged:** if there is a remote, open a pull request, wait for its checks, and merge it. Do not bypass a protection rule or a required review. If there is no remote, merge into the base in the user's checkout. If that checkout has changes, stop and ask.
8. `F finish --result <branch, link or commit>`. It removes the run worktree, and keeps the branch.
9. Tell the user the result, the path of `report.md`, what was off, and what is parked. If `tests.md` lists a test, say how many tests it lists. Say how to continue in a new session: "Use `test-rules` on `<path of tests.md>`". The user picks the tests there.

## When to stop and ask

After the setup, stop only for:

- A point that the user decides (see [Mode](#mode)), and the pick between two builds.
- A design that still breaks a rule of the model after 3 corrections. Only the user can accept it.
- An expensive test for a bug, if the mode is not `autonomous`. See `test-rules` in `references/other-skills.md`.
- A merge of an incomplete run into the base. This one also waits in an `autonomous` run.
- A blocker that stops all the tickets that are left. One blocked ticket is parked.
- A step that cannot be undone, and that the setup did not name: delete data, change production, send a message to a person, pay, publish a package, force-push, or make a secret public.

The factory writes no comment on a pull request alone. If the user asks for an answer to a review, write it in STE, check it with `../ste-writing/check.mjs`, and show it before you post it.

Do not stop to give progress or to ask "Do I continue?". For a decision that is not in the table of points and can be undone, choose, and write it in `summary.md`.

If the user changes how the run works, save the new settings, show them, and run `F settings apply --confirm <code>`. "Do the rest alone" is such a change: set `mode` to `autonomous`.

## Resume

1. Run `F status`. It shows the settings, the tickets and the next step. The settings of the run stay the same. Do not ask the setup again. If `watch` is on, run the `serve` command of `visualize-work`, and give the user the address.
2. Read `spec.md`, and the files of the open tickets.
3. A ticket in "building" has no builder if this session did not start one. Run `F release <id> --reason "the session stopped"`. Its worktree keeps the work, and it costs no try. Tell the next builder to read that work first.
4. Compare the state with git: `git worktree list` and `git log --oneline <run branch>`. **Git is right, not the state:**

   | The state says | Git shows | Do |
   |---|---|---|
   | `building` | no new commit on the ticket branch | `F release`, as in 3 |
   | `building` | commits, and a clean worktree | `F built <id>`, then test and check it |
   | `building` | changes that are not committed | `F release`. The next builder reads them first. |
   | `built` | the commit is in the run branch: the session stopped during the merge | `F merge <id>` again. It runs the checks and sets the ticket to done. |
   | `done` | the commit is not in the run branch | `F gate` names it, and says what to do. |
   | `parked` | anything | Leave it. If the user now gave the answer, `F unpark <id>`. |

   If the run worktree is gone, `F status` makes it again.
5. If the guard is on and `F take` says that it did not run, follow that message.
6. Continue at the step that `F status` names.

## Without Node or git

- **No git:** the factory cannot run. Offer `git init` and one first commit. Do it only after a yes.
- **No Node:** keep `.factory/runs/<run>/run.md` by hand, with one row for each ticket: state, blockers, failed tries, builder, checker, commit. Update it before you do the next thing. Follow the rules at the top of this file. Run the checks yourself in the ticket worktree, and again after each merge. Tell the user that nothing enforces the rules in this run, and that the guard does not work.

## Sources

- Matt Pocock: `implement-spec`, `to-tickets` and `software-factory` skills (github.com/mattpocock/skills at commit `688f28b`, MIT), for thin tickets with blockers, one new agent and one worktree for each ticket, the run branch, and a limit on each loop. His `software-factory` designs a system on servers. This one runs in your session.
- Lauren Tan: pstack `autopilot-full` and `autonomous-run` playbooks (github.com/cursor/plugins at commit `48669ee`, MIT), for checks by agents that did not write the code, checks for one commit, work that a new agent can continue, and when to stop.
- Rewritten in our own words. The script, the setup, the switches, the approvals, the 3 tries and the report are ours.

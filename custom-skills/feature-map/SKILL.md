---
name: feature-map
description: Map every feature, service, job and store of a codebase, and how they connect, for a person or agent who is new to it. Finds the items in the source, then drives the real app through the project's verify-<app> skill. Labels each item as observed, source only or unreachable, so nothing is assumed. Start with /feature-map.
disable-model-invocation: true
---

# Feature map

Make a complete map of the app for a reader who is new to the codebase. The source says what to look for. The running app says what is true.

The map lives in the project's verification skill:

```
.claude/skills/verify-<app>/
├── features/            one recipe per user-facing feature (from create-verification-skill)
└── map/
    ├── README.md        the overview: read this first
    ├── inventory.md     every item, with its label and proof
    ├── connections.md   every connection, with its label and proof
    └── pinpoint/        detail files that /pinpoint writes
```

Read [`references/map-format.md`](references/map-format.md) before you write a file.

## Labels

Give each item and each connection exactly one label:

| Label | Use it when | Required proof |
|---|---|---|
| **observed** | You drove it in this run and saw it work or fail. | The action, the result that you saw, and the evidence path. |
| **source only** | The code shows it, but no run showed it. | The file and line, and why the run did not show it. |
| **unreachable** | You tried to drive it, and could not. | The file and line, the route that you tried, and the missing prerequisite. |

- Do not write an item that has no proof. If you cannot prove it, do not guess. Write it as a question under "Open questions" in the overview.
- A result on the screen proves the feature. It does not prove which service made the result.
- A connection is **observed** only when the evidence shows both ends. Examples are a network request with its response, a log line with a shared ID, a new database row, or a message that a consumer received.
- A name, a comment, a README or an old map is a clue, not proof.
- If the run and the source disagree, record both. Report the difference to the user.

## 1. Find the harness

1. Look for `.claude/skills/verify-*/SKILL.md` in the project. If there is more than one, ask the user which one to use.
2. If there is none, stop. Tell the user that this skill needs one, and ask whether to create it now. If yes, read `../create-verification-skill/SKILL.md` and follow it. Then continue. If no, do not make a map.
3. Read the verification skill and all of its `features/` files. If a finished `map/` exists, offer `/maintain-feature-map` instead. If the map is partial, or the user wants a new full map, continue from it in place, and keep its item IDs.
4. Confirm that the harness starts an isolated instance with disposable data. If it does not, tell the user what a run can change, and wait for a yes.

## 2. Make the inventory from source

List every candidate before you drive anything. Look in each place that the project has:

- Routes, screens, menus, commands, keyboard shortcuts and settings.
- API endpoints, webhooks, GraphQL operations and RPC methods.
- Services, workers, scheduled jobs, queues and topics.
- Databases, caches, file stores and external systems.
- Workspace packages, deploy files, compose files and CI jobs that start or deploy something.
- Feature flags, roles and plans that hide a feature.

For each candidate, record its name, its kind, and the file and line of its entry point. Use the glossary terms (see "Use the glossary" in the `domain-modeling` skill). Then list the candidate connections: which item calls, reads, writes, publishes to or consumes from which other item.

For a large codebase, offer read-only `Explore` subagents. Follow "How many subagents" in the `asking-the-user` skill. The items are the apps, services or areas. Subagents return candidates with a file and line. They do not drive the app and do not edit files. Open the file and line of a sample from each subagent before you use its list.

Search again by a second route, to find what the first search missed. For example, compare the route table with the navigation menu, and the service list with the deploy files. Continue until a search finds nothing new.

## 3. Agree on the scope

Show the user the number of candidates of each kind, and name the areas. Recommend which candidates to leave out, for example generated code, dead code or internal debug pages. Ask as the `asking-the-user` skill says.

Tell the user the path of the map files in the same question. Do not write files or drive the app before the answer.

Put each item that the user leaves out in the "Left out" list with its reason. Never leave out an item silently.

## 4. Drive the app

You do all the driving. Follow the Launch, Doctor, Drive, Evidence and Cleanup sections of the verification skill.

1. Start the instance, and run Doctor.
2. Group the candidates into user journeys, so that one run shows many items and connections.
3. Drive each user-facing feature through each of its entry points. Capture the action and the result.
4. During each journey, capture what shows the connections: network requests, service logs, database rows, queue messages and files.
5. For a job, a worker or a service with no screen, start it the way that production starts it, or cause the event that it waits for. Then look at its effect.
6. Write the label, the proof and the **Checked** commit immediately after each item. A stopped run can then continue from the inventory.
7. If a drive fails, run Doctor again before you continue. Try to find the prerequisite. If the item still fails to respond, use **unreachable**.
8. If a feature runs but gives a wrong result, use **observed**, record the result, and report a possible bug. Do not fix product code.

Safety rules:

- Do not send real messages, take real payments, or change data in a shared or production system. If a feature can only do that, use **source only** and give the reason.
- Do not copy passwords, tokens or personal data into the map or the evidence.
- Do not add test-only code to the product to make an item observable.

## 5. Write the map

1. **Feature files.** Each user-facing feature that you drove has a file in `features/` and a line in `features/README.md`. Add the files that are missing. Follow the feature entry contract in that README. Write only steps that you ran.
2. **Inventory and connections.** Each item and each connection from step 2 is in a table, or in the "Left out" list.
3. **Overview.** Write `map/README.md` last, from the inventory and the connections. Do not add a fact that is not in them.
4. **Diagrams.** Use Mermaid in the files, so that the diagram shows on GitHub. Follow "States and edges" in the `diagramming` skill. Do not ask for a diagram method. Draw **observed** connections with a solid line, and all others with a dotted line.
5. **Link.** Add one line to the verification skill's `SKILL.md` that points to `map/README.md`, if it has none.

## 6. Check the map

- Count the candidates from step 2. The count must equal the items in the inventory plus the items in "Left out". Do the same for the connections.
- Each row has one label, its proof and its **Checked** commit. No row says "not checked".
- Open each file and line that the map names. Confirm that it shows what the map says.
- Confirm that each evidence path exists after cleanup.
- Read the overview as a new person. It must answer these questions: What does this app do? What are its parts? How does one main action go through them? Where do I start?

If you must stop early, keep the "not checked" rows and write "Partial map" at the top of the overview. Do not call the map complete.

## 7. Report

Tell the user:

1. The path of the overview.
2. The number of items and connections with each label, and the number left out.
3. The largest gaps, and what would close them (an account, a flag, a service).
4. Possible bugs, and differences between the run and the source.
5. That `/pinpoint <area>` gives more detail on one part, and `/maintain-feature-map` updates the map after the code changes.

Do not commit or push. The files are inside `.claude/`, so offer to add a link in the project's README. Add it only after a yes.

## Sources

- Lauren Tan: pstack `create-verification-skill` and `maintain-verification-skill` (github.com/cursor/plugins at commit `48669ee`, MIT), for the harness, the feature files, and the split between source readers and one driver.
- Matt Pocock: `zoom-out` skill, now removed (github.com/mattpocock/skills at commit `221ffca`, MIT), for the map of modules and callers in glossary terms.
- The labels, the connections, the count check and the overview are ours.

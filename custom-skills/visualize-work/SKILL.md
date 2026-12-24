---
name: visualize-work
description: 'Shows the AI agents of a project as workers in a small live world in the browser: a restaurant, an assembly line, a town with a house for each folder, or a world made for the project. The user picks the world, and sees who works, on which file, and who waits for an answer. Use when the user wants to see, watch or visualize what the agents or subagents do now, wants a live map, dashboard or office of agents, or wants to change such a world. Not for a diagram of the code (diagramming) or a map of the features of an app (feature-map).'
argument-hint: "[<idea for a world> | stop]"
---

# Visualize work

Show the user what the agents do now, in a world that fits the project. Each agent is a worker. It walks to the place that stands for its work.

`V` = `node <this folder>/work.mjs`. Run it in the project. It needs Node 18+, and no packages.

```
Claude Code --session files--> V serve --127.0.0.1--> page in the browser
                                  ^
.visualize-work/world.json -------+   you write this file, and the page shows a change at once
```

It only reads files that Claude Code writes on this machine. It uses no tokens, changes no settings, and cannot control an agent. It also sees sessions that started before it.

| The user says | Do |
|---|---|
| Show the agents, and there is no world | Steps 1 to 4 |
| Show the agents, and there is a world | `V serve`, and give the address |
| Change something in the world | Edit `world.json`, then `V check` |
| Stop | `V stop` |

## 1. Look at the project

Run `V facts`. Read the README too. Find out what the product does and who uses it, because the best world comes from there.

## 2. Ask

Ask in one picker call, as the `asking-the-user` skill says. Skip a question that the user answered already.

1. **Which world?** Give three, and put the best one first. Say for each one what a place stands for in this project.
   - One world that you make for this project. A bakery app gets a bakery. A shipping API gets a harbour. A game gets its own level.
   - Two start worlds that fit: `restaurant`, `assembly-line` or `town`.
   - The user can type any other idea in "Other".
2. **What does a place stand for?**
   - **A step of the work:** read, change, test, ship. Recommend it for one or two agents, or a small project.
   - **A part of the code:** one place for each large folder. Recommend it for many agents at the same time, because it shows who works near whom.
   - **Both:** places for the main folders, and places for the other steps.
3. **Which agents?** The agents of this project (Recommended) / All the agents on this machine.
4. **How much does the page say?** The task, the file and the action (Recommended) / Only the name of the tool. The second one is for a shared screen.

## 3. Make the world

1. Run `V new <restaurant|assembly-line|town>` with the start world that is nearest to the answer. `town` makes the houses from the real folders.
2. Change `.visualize-work/world.json`, as [`references/world.md`](references/world.md) says. For a world of your own, replace the names, colours, blocks and places. A restaurant with new names is not a harbour.
3. Run `V check`. Correct each line that it prints. Its table shows where each activity happens.

If `world.json` exists, do not replace it without a yes from the user.

## 4. Show it

1. Run `V serve`. It prints two addresses: the real agents, and `?demo` with invented agents.
2. If you have a browser tool, open the `?demo` address and look at a screenshot. Each place must be easy to recognize, and no place can hide a different one. Correct the weakest place, and look again.
3. Give the user the real address. Say in one sentence what they see. If no other agent works now, give the `?demo` address too, and say that its agents are invented.
4. Ask what to change. The page shows each saved change at once, so the user can look while you edit.

Tell the user to click a worker for its latest actions and its changed files, or a place for its meaning.

The user decides if `.visualize-work/` goes into git. The file has no data about agents.

## What the page can and cannot know

| It shows | From | How sure |
|---|---|---|
| Works, thinks, finished its turn | The session files | Sure |
| "Waits for you" with a question or a plan | The open call | Sure |
| "No result": slow, **or** it waits for a permission | A call that is open for 90 seconds | Not sure. The page says both. |
| The kind of a shell command | The words of the command | Good, not perfect |
| The tickets of a `software-factory` run | `.factory/runs/` | Sure |

- It shows Claude Code only. It does not see an agent in the cloud, or on a different machine.
- The session files are not a public format. After an update of Claude Code, a part can be missing. Tell the user, and do not guess what an agent does.
- It never shows the full text of a command, because that can hold a password. It shows the description of the command and its file.
- The server stops itself when no page was open for 30 minutes.

## If `V` does not work

- **No agents:** run `V status`. Check that the project folder is the folder where the agents started. Agents in its git worktrees count too.
- **No Node:** this skill cannot run. Name [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents) for VS Code as a different way. Let the user decide.

## Sources

We looked at these projects on 2026-12-23, and used ideas and no code:

- Vibecraft (github.com/Nearcyan/vibecraft at commit `8278a4b`, MIT), for one place for each kind of tool.
- CodeMap Hotel (github.com/JamsusMaximus/codemap at commit `ff4e39f`, no licence), for folders as rooms.
- Pixel Agents (github.com/pixel-agents-hq/pixel-agents at commit `746663c`, MIT), for one character for each subagent, and a clear sign when an agent waits.
- Mindwalk (github.com/cosmtrek/mindwalk at commit `77cd795`, MIT), for the session files as the only source.
- Matt Pocock and Lauren Tan have no skill for this in `mattpocock/skills` or `cursor/plugins`.
- The world as a file that an agent writes, its check, the page and the reader are ours.

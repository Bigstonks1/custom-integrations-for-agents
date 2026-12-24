# The guard

The guard keeps each agent inside the settings that the user confirmed. It has three layers:

```
.factory/settings.json --the user confirms--> the run
                                                |
an agent calls a tool --hook: guard.mjs--> allowed, or stopped with a reason
                                                |
a ticket is built --factory.mjs reads its real diff--> merge, or stop for the user
```

## What the hook stops

| Who | What |
|---|---|
| A builder | A file outside the worktree of its own ticket. The first file that it writes says which ticket is its own. |
| A builder | A protected file, if the user did not allow it for that ticket |
| Each subagent | The hidden scenarios, `factory.mjs`, a push, a pull request, a new worktree |
| The main session | The code of a ticket, if the run has builders. Code on the run branch without a ticket. The user's checkout. |
| The main session | A new subagent with no open place. So the number for each kind, and the total, hold. |
| Each subagent | A new subagent. Only `web-fetch` can start, because Claude Code can need it to open a page. |
| The main session | A push or a merge before `F gate` passes, or beyond the end that the user picked |
| Everyone | `.factory/settings.json`, `run.json`, Claude settings files, a blocked command, `--no-verify`, a forced push, a package that is not allowed |

The same file rules hold for the shell. The hook reads which files a command writes: redirects, `sed -i`, `rm`, `mv`, `cp`, `tee`, the PowerShell commands such as `Set-Content`, and short `node` or `python` scripts. A git command that can throw away work counts as a write in its whole folder: `reset --hard`, `clean`, `stash`, `restore`, and `checkout` with a path. In our trial, the builders and checkers made each edit in the shell, and none with the file tools.

The hook writes each stop in `.factory/runs/<run>/guard.log`, and the report shows the last ones. A message that starts with "software-factory guard" is not an error to repair.

It acts only in a session that used `factory.mjs`, and only while a run is active. The user can work in the same project in a different session.

## What the diff check finds

`F built` and `F merge` compare the ticket with the run branch. They find protected files, deleted tests, new `skip` or `eslint-disable` lines, and new packages. This check always runs, also when the hook is off. It sees the result, so a shell command cannot hide a change from it.

`F gate` finds code that reached the run branch without a ticket.

## What the cause check finds

This check runs for each ticket of the kind `fix`, and for each ticket that failed before. No setting turns it off.

| Step | What must be true |
|---|---|
| `F built` | The cause note is complete, names a file that exists, and has no guess such as "probably". It names each new empty `catch`, retry, delay and time limit. |
| `F built` | A workaround has the permission of the user, as `guard.workarounds` says. |
| `F test` | For a `fix`: the new tests **fail on the old code**, and pass on the new code. A test that passes on both costs a try. |
| `F merge` | A different agent confirmed the cause. |

If no test can catch the bug, the note says why. The report then names the ticket.

The script proves that the test sees the change. It cannot prove that the stated cause is the true one. The checker does that. It can also miss a guard that is written in an unusual way.

## What the craft check finds

This check runs if craft research is on, and the user confirmed at least one craft.

| Step | What must be true |
|---|---|
| `F stage research` | Each confirmed craft has a brief. Each rule has a source, and a check that is not an opinion. Each link opens a page that exists. |
| `F plan` | Each ticket names rules that exist, or says why it needs none. |
| `F merge` | A different agent gave a result for each rule of the ticket. |

After the research stage, a subagent cannot change a brief. The script cannot see if a source says what the rule says. It also cannot see if the checker looked. Open a sample yourself.

## What the writing rules find

`writing.mjs` checks the text that a person reads. It uses `check.mjs` of `ste-writing` and of `comment-rules`.

| Step | Text |
|---|---|
| `F stage research` | The craft briefs |
| `F plan` | `spec.md` and the new tickets |
| `F built` | Each commit message, each added comment, and each added line of Markdown |
| `F stage testCheck` | `tests.md` |
| `F report` | `summary.md` and `map.md` |
| `F gate` | `pr.md`: title, sections, each ticket that is not done, and STE |
| `F finish` | The live pull request against `pr.md`, if `gh` can read it |

It counts words and sentences, and finds words and patterns. It cannot see a comment that repeats the code, a wrong fact, or two names for one thing. The checker and the final review look for those. A refusal here is not a failed try.

## What it cannot do

- It reads shell commands as text. It stops mistakes and short cuts. A command that hides what it does can pass, and only the diff check then finds what it did inside a ticket.
- A script can change a file outside the ticket worktrees in a way that the hook cannot read. `F built`, `F merge` and `F report` compare the user's checkout with its last known state, and the report names each changed file. They do not undo it, because the user can work there too.
- Without the hook, `factory.mjs` still refuses a builder or a checker with no place. It cannot see a different subagent that starts without one.
- The hook sees a start and not an end. `F agent done` frees a place, so a wrong "done" lets one more run at the same time. The total still holds.
- A message to a subagent that ran already does not count as a new one, also when it builds a second try. With no hook, nobody sees a new subagent that starts under an old name.
- It does not judge quality. A test that now accepts more than before is for the checker to find.
- It does not replace the permission mode of Claude Code. "No opinion" from the guard means that the normal permission rules decide.

## Why the hook is in the settings of the project

A hook in the frontmatter of a skill does not run for the tool calls of a subagent. A hook in a settings file does. We tested both with Claude Code 2.1.357 on 2026-12-22. So the guard needs an entry in `.claude/settings.local.json`, and the user's yes.

- `F guard install` adds the entry, and keeps the others. The old file is `.factory/runs/claude-settings.before.json`.
- `F start` and `F take` refuse if the hook did not run a short time before.
- `F finish` and `F abandon` remove the entry.
- The entry has `"onFailure": "block"`: if the guard breaks, the tool call stops. This needs Claude Code 2.1.295 or newer. If the skill folder moves during a run, each file or shell tool call in the project stops. Then the user removes the entry from `.claude/settings.local.json` by hand.

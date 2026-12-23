# The optional hook

The hook makes sure that a session with lessons is not forgotten. It never blocks a session, and it does nothing if the setup says "none".

```
session ends --SessionEnd--> note in ~/.claude/self-improve/sessions/
                               | hook = "background"
                               v
                             claude -p (can only read) --proposed edits--> improve.mjs --> logged edit, or a proposal that waits
next session --SessionStart--> one line: "... wait for a review ... /self-improve pending"
```

- **note:** the script writes the path of the transcript. It costs no tokens. It ignores very short sessions.
- **background:** the script also starts `claude -p` after the session ends. That run uses tokens of the user's plan or API key. It has only the tools Read, Grep and Glob, so text in a transcript cannot make it change a file. `improve.mjs` applies its proposed edits, with the same checks as every edit.

What the background review does with a proposed edit:

| Setup | Result |
|---|---|
| `approval` is `ask` | It waits for the user. |
| `unattended` is `propose` or `replay` | It waits for the user. A background review cannot replay. |
| `unattended` is `review` | The script applies it, with a log and undo. The proof is "review". |
| It is a project check, a new file, or an edit of `self-improve` | It always waits. |

## Install it

1. Run `S hook show`. Show the user the text and the settings file. `~/.claude/settings.json` is for all projects. `.claude/settings.local.json` is for this project and this user only.
2. Ask: "Do I add this hook to `<file>`?" An answer in the setup that they want a hook is not a yes to this change.
3. After a clear yes: `S hook install --settings <file> --answer "<their words>"`. The script keeps the other settings, and saves the old file next to it.
4. Tell the user to look at `/hooks`, and how to remove it: `S hook remove --settings <file> --answer "<their words>"`.

## What it needs

- Windows, macOS or Linux, with `node` (18 or newer) on the PATH that Claude Code sees. The hook starts `node` directly and uses no shell, so it does not need Git Bash or `jq`.
- For "background", also `claude` on the PATH, signed in.
- The hook has the full path of `improve.mjs`. Install it from the installed skill, not from a clone that can move. After a move, install it again.
- Claude Code gives a `SessionEnd` hook 1.5 seconds by default. The entry sets `timeout` to 10 seconds. The review itself runs after the hook ends.
- A session that is killed does not run `SessionEnd`. Use `/self-improve <transcript path>` for it.

These facts are from the official hooks reference (code.claude.com/docs/en/hooks), read on 2026-12-22.

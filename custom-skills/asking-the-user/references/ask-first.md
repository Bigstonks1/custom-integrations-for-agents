# The ask-first hook

An agent can forget a sentence. `ask-first.mjs` makes Claude Code itself ask the user before these shell commands run:

| Command | The user is there | Full automation |
|---|---|---|
| Force-push, or delete a remote branch | Asks | Asks |
| Skip the git hooks, also with `HUSKY=0` | Asks | Asks |
| Delete a file in `docs/adr/`, or move it to a different folder | Asks | Runs |
| Use the `ui-skills` registry | Asks | Runs |

If nobody can answer the question, Claude Code denies the command, and the agent reads the reason.

**Full automation** is one of these two:

- This session runs `software-factory` with the mode `autonomous`, and the grilling is done or off. Before that, the user is there. Another session in the same project still asks. After a resume in a new session, the first factory command marks that session.
- The variable `CLAUDE_FULL_AUTOMATION=1`, which the user sets for a session that a schedule or a script starts.

## Install it

Show this entry to the user, and name the file: `~/.claude/settings.json` for all projects. Add it only after a clear yes to this change. Keep the other hooks. Then the user can look at it with `/hooks`.

```json
{ "hooks": { "PreToolUse": [{ "matcher": "Bash|PowerShell", "hooks": [{ "type": "command", "command": "node", "args": ["<full path of this skill>/ask-first.mjs"], "timeout": 10 }] }] } }
```

To remove it, delete this entry. It needs Node 18 or newer.

## What it cannot do

- It reads the command as text. A command inside a script, or in the quotes of `bash -c`, can pass.
- It does not see a delete of a folder above `docs`, for example `rm -rf .`.
- It reads only the shell. It does not see an edit that makes a decision record empty.
- If the script fails, the command continues with the normal permission rules.

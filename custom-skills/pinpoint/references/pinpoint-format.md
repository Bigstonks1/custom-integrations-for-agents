# Pinpoint file format

One file for each part: `.claude/skills/verify-<app>/map/pinpoint/<id>.md`. Write it in STE (the `ste-writing` skill). Leave out a section that has no facts. Do not fill it with guesses.

````markdown
# <Part name>

Part `<id>` of the [<App> map](../README.md). Checked at commit `<short sha>` on <YYYY-MM-DD>.
<If the code had uncommitted changes, say so.>

<What it is and who uses it, in one or two sentences.>

## Flow
<One Mermaid diagram. Solid line: observed. Dotted line: source only or unreachable.>

| Step | What happens | Code | Label | Proof |
|---|---|---|---|---|
| 1 | The user clicks `Buy`. The page sends the cart. | `web/src/checkout.tsx:44` | observed | `POST /orders` gave 201. |

## States
<Each state, and what moves the part to the next state.>

## Data
<What it reads and writes, where, and which part owns it.>

## Rules and limits
<Checks, permissions, flags and limits, each with its code location and label.>

## Failures
| Cause | What the user sees | What the system does | Label | Proof |
|---|---|---|---|---|

## Connections
<The direct connections, by ID from ../connections.md.>

## Before you change this
<What depends on this part, the tests that cover it, and traps that the run showed.>

## Open questions
<What the source and the run did not answer.>
````

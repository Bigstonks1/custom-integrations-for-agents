# Map format

Three files in `.claude/skills/verify-<app>/map/`. Write them in STE (the `ste-writing` skill). Replace each `<...>`. Remove a section only if the app has nothing for it.

Implementation details go in these files, not in `features/`. The files in `features/` hold only user paths and recipes.

## `README.md`: the overview

Keep it short enough to read in five minutes.

````markdown
# <App> map

Full check: commit `<short sha>` on <YYYY-MM-DD>, with `verify-<app>`.
Last maintenance: commit `<short sha>` on <YYYY-MM-DD>. <Leave this line out until the first maintenance run.>

| | observed | source only | unreachable | left out |
|---|---|---|---|---|
| Items | <n> | <n> | <n> | <n> |
| Connections | <n> | <n> | <n> | <n> |

## What it does
<Two to four sentences: who uses the app, and for what.>

## Parts
<One line for each app, service and store: its name, its job, and its folder.>

## How the parts connect
<One Mermaid diagram of the apps, services, stores and external systems.
Solid line: observed. Dotted line: source only or unreachable.>

## One action, from start to end
<The most important user journey as numbered steps. Name the item and connection IDs.
Use a journey that you observed.>

## Features
<Features in groups by area. Link each to its file in ../features/ and give its label.>

## Start here
<How to run the app, and the first three files to read, with one reason for each.>

## Open questions
<What the source and the run did not answer.>
````

If the diagram has more than about 12 boxes, draw one diagram of the areas, then one for each area.

## `inventory.md`: every item

````markdown
| ID | Item | Kind | Label | Source | Proof | Checked |
|---|---|---|---|---|---|---|
| `checkout` | Checkout | screen | observed | `web/src/checkout.tsx:12` | Clicked `Buy`. Saw order number 1001. `artifacts/checkout/done.png` | `a1b2c3d` |
| `mailer` | Mailer | worker | source only | `mailer/main.go:40` | The local stack does not start it. | `a1b2c3d` |
| `refund` | Refund | endpoint | unreachable | `api/refund.ts:8` | `POST /refunds` gave 403. It needs the `admin` role. | `a1b2c3d` |

## Left out
- `debug-panel` (`web/src/debug.tsx:1`): internal debug page. The user agreed.
````

- An ID is short, in lower case, and does not change when the map is updated.
- The ID of a user-facing feature is the name of its file in `features/`, without `.md`: `checkout` is `features/checkout.md`. If the file exists, use its name as the ID. If you add the file later, name it after the ID.
- During a run, an item that you did not reach yet has the label `not checked`. A finished map has none.
- **Checked** is the commit at which a run last checked the row. If the files of the row had uncommitted changes, add `+`: `a1b2c3d+`. `/maintain-feature-map` uses this column to find old rows.
- Evidence files are often not in git. Write what you saw in the row, so that it is useful without the file.

## `connections.md`: every connection

````markdown
| ID | From | Edge | To | Label | Source | Proof | Checked |
|---|---|---|---|---|---|---|---|
| `c1` | `checkout` | endpoint: POST /orders | `orders-api` | observed | `web/src/api.ts:30` | Request gave 201. The API log has the same request ID. | `a1b2c3d` |
| `c2` | `orders-api` | topic: order.created | `mailer` | source only | `api/orders.ts:55`, `mailer/main.go:48` | The mailer does not run locally. | `a1b2c3d` |
````

- **From** and **To** are item IDs from `inventory.md`.
- **Edge** uses the format and the kinds in the `diagramming` skill.
- For a **source only** connection, give the file and line of both ends. If you found only one end, write it under "Open questions" in the overview.

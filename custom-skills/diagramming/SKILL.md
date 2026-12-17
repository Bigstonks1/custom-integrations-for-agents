---
name: diagramming
description: Draw diagrams as chains of states (producers, consumers, screens, component conditions) and labeled edges (endpoints, triggers, topics, clicks, collapse), so the user can check a mapping, a flow or a design before they answer or approve. The user picks the method once per conversation (plain text, Mermaid, Excalidraw or draw.io). Builds complex pictures up one part at a time. Use when grilling needs a diagram, when an explanation has three or more connected parts, or when the user asks for a diagram, a map or a picture of the work.
---

# Diagramming

A diagram lets the user see a wrong link before they agree to it. Draw one only when a picture is faster to read than words.

## Pick the method

Before the first diagram in a conversation, ask the user which method to use. Ask one time only. Use the same method for the rest of the conversation. If the user asks for a different method later, change to it.

Ask it as the `asking-the-user` skill says, with these options, in this order:

| Label | Description |
|---|---|
| Plain text (Recommended) | Box-and-arrow text in the chat. Shows in every terminal. |
| Mermaid | Mermaid code in the chat. Shows as a picture in an IDE preview, on GitHub or on claude.ai. |
| Excalidraw | A hand-drawn style `.excalidraw` file that opens in Excalidraw. |
| draw.io | A `.drawio` file that opens in draw.io. |

If the user writes another method in "Other" (for example FigJam, or an image), use it. For FigJam, use the `figma:figma-generate-diagram` skill if it is installed.

If another skill already asked this question in the conversation, do not ask again.

## States and edges

Every diagram is a chain of states and edges: state, edge, next state, edge, next state. Use this model for every method.

A **state** is a box. It is a thing that holds or makes data, or a condition that the user can see. Write its kind in brackets after its name:

| Area | Kinds of state | Example |
|---|---|---|
| Backend | producer, consumer, service, module, store, job | `Orders API (producer)` |
| Frontend | screen, component, or a component in one condition | `Sidebar (open)` |

An **edge** is an arrow. It is the thing that moves the work from one state to the next. Give each edge one label, in the format `<kind>: <name>`:

| Area | Kinds of edge | Example |
|---|---|---|
| Backend | endpoint, trigger, topic, call, read, write, returns | `endpoint: POST /orders`, `topic: order.created` |
| Frontend | click, type, submit, navigate, collapse, expand, load, timer | `click: Buy`, `collapse: sidebar` |

Rules:

- Each edge has a label. An arrow with no label does not show what moves the work, so it is not permitted.
- A frontend chain and a backend chain can be in one diagram. Connect them with the edge that crosses: `Cart (sending)` → `endpoint: POST /orders` → `Orders API (producer)`.
- A frontend state is a condition, not only a component. Draw `Sidebar (open)` and `Sidebar (collapsed)` as two states, with `collapse: sidebar` between them.
- Read the chain in one direction: left to right, or top to bottom. Draw a return edge back only when it is part of the mapping.
- If the user's words for a kind are different, use the user's words, and keep them the same for the whole conversation.
- In a series (D3.1, D3.2), each step adds one edge and the state at its end.

### Unclear items

Some items can be a state or an edge. For example:

- A queue or a topic: a `topic:` edge, or a store that holds messages.
- A webhook or a callback: an edge, or a consumer.
- A cache: a store, or part of a `read:` edge.
- A modal or a route: a screen, or one condition of a screen.

Do these steps for each item:

1. Look for the item in the glossary (see "Use the glossary" in the `domain-modeling` skill). If its definition makes the answer clear, use that, and do not ask.
2. If the item fits the tables above with only one meaning, use that, and do not ask.
3. If not, ask the user one time. In a grilling session, add the question to the current round as a picker question, with your recommendation first: "Is the Kafka `orders` topic a state or an edge in the diagrams?" Outside grilling, ask it with `AskUserQuestion` before you draw.
4. Keep the answer for the rest of the conversation. Do not write it to `GLOSSARY.md` or to other project files. The glossary holds what words mean, not how to draw them.

Do not ask about items that fit the tables. Do not ask the same item two times.

## When to draw

Draw when the user must agree on a mapping with three or more parts. For example: modules and their seams, data flow, a state machine, ownership, a dependency chain, or which old item maps to which new item.

Do not draw:

- A simple yes or no, or one simple point.
- A status list, a list of tasks, or boxes with no connections. Use a list.
- A Markdown table as a picture. A table is not a diagram.
- Numbers, screens or links that you do not have as facts. Draw only from facts that you found.

Do not give the same fact two times, in the text or across diagrams.

## Build up complex pictures

If a diagram has three or more parts that move or connect, do not draw all of them at one time. Draw a short series. Each diagram draws the last one again and adds one part. For example, to show a flow from A to B to C:

1. Draw A to B.
2. Draw A to B again, and add C.
3. Draw it again, and add the return edge.

The final map at the end of a session is the only diagram that shows all parts at one time. It is a reference, not an explanation.

## Numbers and names

- Give each diagram a number: D1, D2, D3. Give each step of a series a sub-number: D3.1, D3.2.
- Use the number, and the file path if there is one, when you ask about a diagram: "Is the mapping in diagram D2 correct?"
- When an answer changes the mapping, draw it again with a new number.
- Label each box and arrow with the glossary terms. Use short labels, at most five words.

## Methods

### Plain text

Draw boxes and arrows with plain characters in a code block. Keep each line shorter than 80 characters, so the diagram does not wrap. Draw long chains from top to bottom, with the edge label next to the arrow.

```
┌─────────────────────────┐
│ Cart (open)             │
└─────────────────────────┘
             │ click: Buy
             ▼
┌─────────────────────────┐
│ Cart (sending)          │
└─────────────────────────┘
             │ endpoint: POST /orders
             ▼
┌─────────────────────────┐
│ Orders API (producer)   │
└─────────────────────────┘
             │ topic: order.created
             ▼
┌─────────────────────────┐
│ Mailer (consumer)       │
└─────────────────────────┘
```

### Mermaid

Write a `mermaid` code block in the chat. Use `flowchart LR` or `flowchart TD`. Put each state label and each edge label in double quotes, because the labels contain colons and brackets:

```mermaid
flowchart LR
  cartOpen["Cart (open)"] -->|"click: Buy"| cartSending["Cart (sending)"]
  cartSending -->|"endpoint: POST /orders"| ordersApi["Orders API (producer)"]
  ordersApi -->|"topic: order.created"| mailer["Mailer (consumer)"]
```

Use a `sequenceDiagram` only if the user asks for calls over time.

Claude Code in a terminal shows the Mermaid code, not the picture. If the user cannot see the picture, offer an HTML page. Use the scaffold in `improve-codebase-architecture/references/html-report.md`, without the Tailwind script. Write it and open it as [Files for the user](#files-for-the-user) says.

### Excalidraw and draw.io

Write a file for each diagram, as [Files for the user](#files-for-the-user) says. Use the file formats in [references/excalidraw.md](references/excalidraw.md) and [references/drawio.md](references/drawio.md).

- Name each file with its number: `D2-checkout-flow.excalidraw` or `D2-checkout-flow.drawio`.
- Do not write over an old diagram. Write a new file, so the user can compare. In draw.io, one file can hold a series: one page for each step.
- If the file does not open, tell the user how to open it. For Excalidraw: drag the file into excalidraw.com. For draw.io: open app.diagrams.net, then **File > Open from > Device**.

## Files for the user

Other skills point here when they write a file for the user to look at.

1. Write the file to the OS temp folder (`$TMPDIR`, else `%TEMP%` on Windows, else `/tmp`). For diagrams, use a `diagrams/<topic>-<date>/` folder in it. Do not write the file in the repo.
2. Open the file: `start "" "<path>"` on Windows, `open` on macOS, `xdg-open` on Linux.
3. Give the user the full path in the chat.
4. If the user wants to keep the file, ask where to save it. Copy it there only after the user answers.

## State machines

If the user wants to check a state machine against its rules, suggest Lauren Tan's `statechart` skill (pstack). It checks a TLA+ model and draws it. It needs Node and Java, so suggest it only for that case.

## Sources

- Lauren Tan: pstack `teach` (step 5, build up diagram by diagram) and `ketchup` (what a visual is, draw only from facts, no fact two times) (github.com/cursor/plugins at commit `21fd23b`, MIT).
- File formats: the Excalidraw JSON schema (github.com/excalidraw/excalidraw, `dev-docs/docs/codebase/json-schema.mdx`) and the draw.io file format (github.com/jgraph/drawio wiki, "File Format").
- The method picker, the numbers and the file rules are ours.

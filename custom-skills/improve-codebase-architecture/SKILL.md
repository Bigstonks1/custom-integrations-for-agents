---
name: improve-codebase-architecture
description: Find places where shallow modules can become deep ones, show them in an HTML report with before and after diagrams, then grill the user on the candidate they pick. Start with /improve-codebase-architecture.
disable-model-invocation: true
---

# Improve codebase architecture

Find architecture friction, and propose **deepenings**: refactors that turn shallow modules into deep ones. The goal is code that is easy to test and easy for an agent to navigate.

Read the `module-design` skill first. Use its words exactly in every candidate: module, interface, implementation, depth, seam, adapter, leverage, locality. Use the project's `GLOSSARY.md` terms for the domain. Do not reopen a decision that an ADR in `docs/adr/` records, unless step 3 allows it.

## 1. Choose where to look

A deepening pays back when the code changes again. So look first where the code changes often.

1. If the user named a module, area or pain point, use it. Go to step 2.
2. If not, read a long part of `git log --oneline --name-only`. Find the files and areas that change most often. Start there.
3. If the changes have no clear center, look wider.

Read `GLOSSARY.md` and the ADRs for the area.

## 2. Explore

1. **Ask how many subagents.** Always ask before you start one. Use `AskUserQuestion`. Name the areas from step 1. Give these options, recommended first:
   - **One per area (Recommended)**, at most 5. Each subagent takes one area or a group of areas.
   - **One**: a single subagent reads all areas.
   - **None**: you read the code yourself, in this session.

   The picker always has an "Other" box for a different number. Do not start a subagent before the user answers.
2. Start the read-only `Explore` subagents, each with a fresh context. Each looks for friction, not for a fixed checklist:
   - Where must a reader jump between many small modules to understand one concept?
   - Where is a module shallow, with an interface almost as large as its implementation?
   - Where did someone extract pure functions only to test them, while the bugs are in how callers use them (no locality)?
   - Where do tightly coupled modules leak across their seams?
   - Which parts have no tests, or are hard to test through their interface?
3. Apply the deletion test to each module that seems shallow. If deleting it moves the complexity into its callers, it earns its place. If the complexity goes away, it is a candidate.
4. Sort each dependency of each candidate into a kind from `module-design/references/deepening.md`.

## 3. Write the report

Write one self-contained HTML file. Follow [`references/html-report.md`](references/html-report.md).

1. Write it to the OS temp folder, not the repo: `$TMPDIR`, else `%TEMP%` on Windows, else `/tmp`. Name it `architecture-review-<timestamp>.html`.
2. Open it: `start` on Windows, `open` on macOS, `xdg-open` on Linux. Give the user the full path.
3. If a candidate goes against an ADR, show it only if the friction is real enough to reopen the ADR. Mark it in the card: "Goes against ADR-0007. Reopen it because …"
4. Do not propose interfaces yet.
5. Ask the user which candidate to explore. Use `AskUserQuestion`, with the strongest candidate first.

## 4. Grill the chosen candidate

Read the `grilling` and `domain-modeling` skills, and follow both. Walk the design tree with the user: the constraints, the dependencies, the shape of the deep module, what goes behind the seam, and which tests stay.

When something becomes clear during the grilling:

- **A new name.** If the deep module takes the name of a concept that is not in `GLOSSARY.md`, ask the user to agree on the term. Then add it.
- **A sharper term.** If the user makes a vague term exact, ask, then update `GLOSSARY.md`.
- **A rejection with a lasting reason.** Offer an ADR: "Do you want an ADR, so a future review does not suggest this again?" Offer it only if a future review needs the reason. Do not offer it for "not now" or an obvious reason.
- **Other interfaces.** If the user wants to compare interfaces, follow `module-design/references/design-it-twice.md`. It asks how many subagents to start.

Write nothing to `GLOSSARY.md` or `docs/adr/` without a yes from the user.

## Sources

- Matt Pocock: `improve-codebase-architecture` skill and `HTML-REPORT.md` (github.com/mattpocock/skills at commit `0cf239c`, MIT).
- Rewritten in our own words. The question about the subagent count, and the rule to ask before each write, are ours.

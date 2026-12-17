---
name: grill-with-docs
description: Interview the user about a plan in a codebase until it has no open decisions, and write the agreed terms to GLOSSARY.md and the hard decisions to ADRs. Start with /grill-with-docs.
disable-model-invocation: true
---

# Grill with docs

Read these two skills in full before the first question. Then follow both together:

1. `grilling`: the interview loop.
2. `domain-modeling`: the glossary and the ADRs.

Tell the user that you loaded both. If you did not load both, the session is not this skill.

- Read `GLOSSARY.md` and the ADRs in the area before the first round. Use their terms in every question.
- When the user agrees on a term, write it to `GLOSSARY.md` in that round.
- When a decision passes the three ADR tests, offer the ADR at the end of the round. Write it only after a yes.

## Source

Matt Pocock: `grill-with-docs` skill (github.com/mattpocock/skills at commit `0cf239c`, MIT).

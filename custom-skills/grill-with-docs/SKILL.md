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

- Read the glossary and the ADRs in the area before the first round.
- In each round, follow "During the session" in `domain-modeling`: it says when to write a term and when to offer an ADR. Offer each ADR at the end of the round.
- After the alignment check in `grilling`, compare each term and ADR that this session wrote with the agreed decisions. Correct a wrong one in place, because nobody used it yet. Do this before the final map.

## Source

Matt Pocock: `grill-with-docs` skill (github.com/mattpocock/skills at commit `0cf239c`, MIT).

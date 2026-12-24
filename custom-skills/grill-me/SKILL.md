---
name: grill-me
description: Interview the user until a plan or idea has no open decisions. Writes no files and needs no repo, so it works for any topic. Start with /grill-me.
disable-model-invocation: true
---

# Grill me

Use the `grilling` skill. Read it in full, and follow it.

- Write no files in the repo. The only result is the decisions in the chat. Diagram files in the OS temp folder are allowed (the `diagramming` skill).
- The topic does not have to be code. If there is no repo, do not look for one.
- If the topic is a codebase, and the user wants a glossary or ADRs, offer `/grill-with-docs`.

## Source

Matt Pocock: `grill-me` skill (github.com/mattpocock/skills at commit `688f28b`, MIT).

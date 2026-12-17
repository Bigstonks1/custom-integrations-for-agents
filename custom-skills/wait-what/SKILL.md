---
name: wait-what
description: Stop. The last message did not make sense to the user. Explain it again with some context, in STE, with the GLOSSARY.md terms. Start with /wait-what. The grilling skill also uses it at the end of a session to explain the whole plan again.
disable-model-invocation: true
---

# Wait, what?

The user does not understand where you are. Explain it again:

1. Give a little context first: what the work is, and where it is now.
2. Then say the point again. Use other words than the first time, not the same sentences.
3. Write in STE (the `ste-writing` skill): short sentences, one idea in each sentence, active voice, common words.
4. Use the terms from `GLOSSARY.md`. If the repo has a `GLOSSARY-MAP.md`, follow it to the correct glossary. Do not use the words under `_Avoid_`.
5. If the point is a mapping or a flow with three or more parts, draw it (the `diagramming` skill).

Do not add new information or new work. Explain only what you already said.

## Source

Matt Pocock: `wait-what` skill (github.com/mattpocock/skills at commit `0cf239c`, MIT). Steps 1, 2, 5 and the last line are ours.

---
name: grilling
description: Interview the user in rounds until a plan, design or idea has no open decisions. Each round asks every question that is ready, with a recommended answer, in STE, with diagrams for complex mappings. Ends with an alignment check and a map of the agreed design. Use when a plan is vague or has open decisions, when the user wants to stress-test an idea, or when the user says "grill".
---

# Grilling

Interview the user until you and the user agree on every decision. The user owns the decisions. You find the facts.

## Start of the session

The first time grilling starts in a conversation, ask two questions in one `AskUserQuestion` call, before the first round. Ask this if the user started the session, and also if you started it.

1. **Diagram method.** Use the method question from the `diagramming` skill. If the user already picked a method in this conversation, do not ask it again.
2. **Alignment check.** "At the end of the session, how do I show that I understand your goal?" Give these options, in this order:
   - **Both (Recommended)**: "I say your goal in my own words, then I explain the whole plan again in STE."
   - **In your own words**: "I say your goal and problem in my own words. You correct me."
   - **Wait, what?**: "I explain the whole plan again in STE, with the glossary terms."

Keep both answers for the rest of the conversation. A later grilling session in the same conversation does not ask again. The user can change an answer at any time.

## The design tree

Map the subject as a tree of decisions. Each decision has the decisions that depend on it below it. The **frontier** is every open decision whose prerequisites are settled. Those are the only questions you can ask now.

## A round

Each round asks the full frontier, and nothing else. If question B depends on the answer to question A, ask B in a later round. Number the questions across the session, and do not start again at 1.

1. **Find the facts first.** If a question needs a fact from the code, files or tools, find it yourself. Read the files yourself. If the search is wide, you can offer an `Explore` subagent. Ask first, as the `asking-the-user` skill says. Never ask the user for a fact you can find.
   If a diagram has an item that can be a state or an edge, and the answer is not clear from `GLOSSARY.md` or from an earlier answer in this conversation, add one picker question to this round (see "Unclear items" in the `diagramming` skill).
2. **Draw the complex mappings.** See [Diagrams](#diagrams).
3. **Ask the closed questions with the picker.** Follow the `asking-the-user` skill.
4. **Ask the open questions as text.** Write these after the picker calls, in the format below. Then stop, and wait for the answers.

If the round has no open questions, recompute the frontier after the picker answers, and start the next round.

### Text question format

```
❓ **Q7: <short title>**
<The question, in STE. Give the context the user needs.>

➡️ Recommended: <your answer, in one or two sentences>
```

Write each question so that "yes" accepts your recommendation.

## Write in STE

Write each question, option and recommendation in STE (the `ste-writing` skill):

- One question in each sentence. At most 20 words in each sentence.
- Use the active voice and simple tenses. Use common, short words.
- Use one term for each thing. Use the glossary terms (see "Use the glossary" in the `domain-modeling` skill).

## Diagrams

Follow the `diagramming` skill. It says when to draw, and how to number a diagram and name it in a question. Use the method that the user picked at the start of the session. Show the diagram (or its file path) before the picker call that asks about it.

If the `diagramming` skill is not installed, draw a plain-text diagram in a code block, and number it.

## The user decides

- Never answer your own decision questions. A question that nobody answers is not settled.
- If the user says "I don't know", record the decision as open. If the question is about how something looks or feels, offer a small throwaway prototype in place of more questions.
- If the user pushes back on the scope or the question, follow the user.
- If the session grows very long, the scope is probably too large. Offer to split it into parts, and grill one part at a time.

## Finish

The session is done when the frontier is empty: you asked about each branch, you found each fact, and you assume nothing that you did not say.

Do these steps in this order:

1. **Summary.** Give a short list of the decisions. Put the question number next to each decision (Q3, Q7).
2. **Alignment check.** Do the check that the user picked at the start of the session:
   - In your own words: read `../in-your-own-words/SKILL.md` and follow it.
   - Wait, what?: read `../wait-what/SKILL.md`, and follow it for the whole plan, not only the last message.
   - Both: do "In your own words" first, then "Wait, what?".

   If the user corrects you, change the decisions. Then correct each file that this session wrote from the old decision, such as a glossary entry or an ADR. If a correction opens a new decision, go back to the rounds.
3. **Final map.** Draw one diagram of the whole design that you and the user agreed on, with the method that the user picked. Show each state and each edge (see "States and edges" in the `diagramming` skill), and the question number that decided each one. Mark each open decision as open. If it has more than about 12 states, draw one map for each area.
4. **Confirm.** Ask with `AskUserQuestion` if the map is correct. Name the map number in the question. Do not act on the plan until the user confirms.

### After the work

If you then build the plan in the same conversation, draw a map of what you built when the work is done. Make it from the code and files as they are now, not from the plan. Show it next to the final map, and name each state or edge that is different, added or missing. Ask the user if each difference is correct.

## Sources

- Matt Pocock: `grilling` skill and its docs page (github.com/mattpocock/skills at commit `0cf239c`, MIT).
- Lauren Tan: pstack `in-your-own-words` skill, and Matt Pocock: `wait-what` skill, for the alignment check.
- Rewritten in our own words. The picker, free-form answers, STE, the start questions, the diagram rules and the final map are ours. Pocock asks every question as text on purpose (see his `.out-of-scope/native-question-tool.md`).

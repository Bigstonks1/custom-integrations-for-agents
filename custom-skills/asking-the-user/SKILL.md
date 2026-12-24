---
name: asking-the-user
description: Rules for asking the user questions with AskUserQuestion. Recommended option first, the "Other" box, questions that are complete without the chat text, closed and open questions, what to do when nobody can answer, and the question about how many subagents to start. Use before an AskUserQuestion call, and before you start subagents for a skill.
---

# Asking the user

Other skills point here. They say what to ask. This skill says how to ask it.

## Closed and open questions

- A **closed question** has 2 to 4 clear answers. Ask it with `AskUserQuestion`.
- An **open question** needs the user's own words. Ask it as text, after the picker calls. Give your recommendation, and let the user write anything.

## The picker

1. Put at most 4 questions in each `AskUserQuestion` call. If you have more, make more calls.
2. Give each question 2 to 4 options. Put your recommended option first, and add "(Recommended)" to its label.
3. Make each label 1 to 5 words. Make each description say what happens if the user picks it.
4. Write the questions and options in STE (the `ste-writing` skill).
5. The picker can hide the text in the chat. Make each question complete without that text. Name the items that it asks about. If it asks about a diagram, name the diagram number and the file path.

## Free-form answers

The user can always answer in their own words:

- The picker always shows an "Other" box. Do not add your own "Other" option, and do not ask the user to choose only from your options.
- If an answer in "Other" or in a note changes the question, accept it. Do not force it back into one of your options.

## When nobody can answer

**If the user is there, ask, and wait.** In full automation, nobody can answer: an autonomous run of `software-factory`, or a session that a schedule or a script started. Then decide:

- Take the answer that the calling skill gives for this case. If it gives none, take the option that is easiest to undo.
- Name each decision and its reason in the report.
- A step that nobody can undo waits for the user, unless the user approved exactly that step before: a payment, a message to a person, a publication, a force-push, or deleted data that git does not keep. Leave it out, say so, and continue with the rest.

A session is not full automation only because the user is slow to answer, or because the permission mode asks less.

With the hook in [`references/ask-first.md`](references/ask-first.md), Claude Code itself asks before some of these steps. It needs its own yes from the user.

## How many subagents

Always ask before you start a subagent. Do not start one before the user answers.

1. Tell the user the number of items to read (N), and name them. An item can be an area, a feature file or a venue group.
2. Give these options, in this order:
   - **The recommended number.** Use the number that the calling skill gives. If it gives none, recommend N when N is 5 or less, and 5 when N is more than 5.
   - **One**: a single subagent reads all the items.
   - **None**: you do the work yourself, in this session.
3. Tell the user that they can type a different number in "Other".

If you start fewer subagents than items, split the items into groups of about the same size. A calling skill can give different options. Use those options, and keep steps 1 and 3.

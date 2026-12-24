# Real situations

A summary with "Is this correct?" gets a yes too easily. A case shows what the user wants, before they see what the skill says.

## 1. Read what the user said before

Run `U wishes <skill>`. It has the approved lessons of self-improve and the confirmed answers. An edit that the user undid can show what they do not want.

- If an answer still fits the text, do not ask about it again.
- If the text now goes against an answer, that is your first question. Show the old answer with its date. The user can have changed their mind.

## 2. Choose the cases

Take 1 to 3 cases for each skill. Good places to look:

- a finding of steps 1 and 2
- a rule that costs the user the most if it is wrong: money, lost work, something that other people see
- a number or a default that somebody chose for the user
- a rule that no answer covers

Do not ask about a rule that has only one sensible value.

## 3. Ask

Use the picker, with at most 4 cases in one call. Write each case so that a person who never read the skill understands it: what they did, what happened, and "What do you want now?"

- "You start the factory and go to sleep. A ticket fails for the third time. What do you want?" Stop and wait / Leave that ticket, and continue with the others / Try until it works.

Rules for the options:

- Each one is a thing that a sensible person can want. One of them is what the skill does now.
- **Mark no option as recommended, and do not say which one is the skill.** The rule of `asking-the-user` to recommend one does not apply here. A hint gives you your own opinion back.
- Put the options in a random order. The skill's way is not always first.

## 4. Show the skill

After the answers, say for each case what the skill does, in one or two plain sentences, with the file and line. Then:

| The answer | Do | Record |
|---|---|---|
| The same as the skill | Continue. | `--result agree` |
| Different | Give the reason for the rule, if the skill has one. Ask: change the skill, or keep it? | `changed` after the fix, or `explained` if they keep it |
| "I did not know that it does this" | Explain it with the case. This is not yet a reason to change it. Ask if they want it that way. | `explained`, or `changed` after the fix |
| "I don't know", or "it depends" | Ask what it depends on. With grilling, take it to the grilling. | `open`, until there is an answer |

```
U confirm <skill> --case "<the situation>" --want "<the user's words>" --result agree
```

Record the words of the user, not your summary of them. For a rule in CLAUDE.md, the name is `CLAUDE.md:global` or `CLAUDE.md:project`.

**One answer is about one case.** Do not change three other rules because of it. If it shows a wider wish, say the wish in one sentence and ask if it is true.

---
name: domain-modeling
description: Build and keep a project's domain model in GLOSSARY.md and short ADRs in docs/adr/, written in STE. Use when a domain term is unclear, used two ways or new, when a GLOSSARY.md or ADR must be written or changed, or when a design choice is hard to undo.
---

# Domain modeling

Keep the project's words and its hard decisions in files that the next agent reads. `GLOSSARY.md` holds the words. ADRs hold the reasons for decisions that the code cannot show. The code holds everything else.

If you only need the project's words, follow [Use the glossary](#use-the-glossary). Use the rest of this skill when you change the model: you challenge a term, test it with a case, or write a term or a decision down.

## Use the glossary

Other skills point here when they write for the user.

1. Find the glossary:
   - If `GLOSSARY-MAP.md` is at the root, read it. Then read the `GLOSSARY.md` of the context that the topic is about. If the topic does not show the context, ask the user.
   - If only a root `GLOSSARY.md` exists, read it.
   - If neither exists, use plain words. Do not create a glossary only to use it.
2. Use the glossary term for each thing. Do not use the words under `_Avoid_`.

## Files

Most repos have one context:

```
/
├── GLOSSARY.md
└── docs/adr/
    ├── 0001-event-sourced-orders.md
    └── 0002-postgres-for-write-model.md
```

If `GLOSSARY-MAP.md` is at the root, the repo has more than one context. Read [`references/glossary-format.md`](references/glossary-format.md) for that layout.

Create a file only when you have something to write in it. The first time you create `GLOSSARY.md` or `docs/adr/`, tell the user the path.

## During the session

- **Challenge a conflict.** If the user uses a term in a different meaning from `GLOSSARY.md`, say so at once: "The glossary defines **Cancellation** as X. You seem to mean Y. Which is correct?"
- **Make vague words exact.** If a word has two meanings, propose one term for each meaning: "Do you mean the **Customer** or the **User**? They are different."
- **Name the owner of a general word.** If "status", "action", "event" or "type" means two things in one context, put the concept that owns it in front: **Message Action**, not **Action**. In two different contexts, keep the short word, because the context already says which one it is.
- **Test with cases.** Make up specific edge cases that force a clear line between two terms.
- **Check the code.** If the user says how something works, read the code. If the code does something different, say so: "The code cancels a full **Order**. You said that part of an order can be cancelled. Which is correct?"
- **Write the term at once.** When the user agrees on a term, update `GLOSSARY.md` immediately. Do not collect terms for later. If a later answer changes the term, correct the entry at once. Use [`references/glossary-format.md`](references/glossary-format.md).
- **Offer an ADR only when all three are true:**
  1. The decision is hard to undo.
  2. A future reader will not understand it without the reason.
  3. There was a real choice: you compared real alternatives.

  If one is false, do not offer an ADR. If all are true, ask the user, and wait for a yes. Use [`references/adr-format.md`](references/adr-format.md).

## Writing rules

Write each glossary entry and each ADR in STE (the `ste-writing` skill). Follow the `comment-rules` skill too, because these files obey the same rules as comments:

- **Say what is true now.** No history: no "used to", "was changed", "after the outage". Git keeps the history.
- **No narration.** A glossary entry says what a thing is, not what the code does with it.
- **No implementation.** No class names, tables, files or framework names in `GLOSSARY.md`. It is not a spec or a notes file.
- **One term, one meaning.** List the other words under `_Avoid_`. Then use only the chosen term in code, tests, docs and chat.
- **A rule that a check can enforce goes into a check.** If an ADR says "never X", offer a type, a test or a lint rule that enforces it, as in `comment-rules`.

## Sources

- Matt Pocock: `domain-modeling` skill, `ADR-FORMAT.md` and `GLOSSARY-FORMAT.md` (github.com/mattpocock/skills at commit `688f28b`, MIT).
- Martin Fowler, "BoundedContext" (martinfowler.com/bliki).
- Rewritten in our own words. The STE and comment-rules writing rules are ours.

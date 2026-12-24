# ADR format

An ADR (architecture decision record) says that the team made a decision, and why. The code says what the system does. The ADR gives only the reason.

## File

- Put ADRs in `docs/adr/`. Create the folder only for the first ADR.
- Name each file `NNNN-slug.md`: `0001-event-sourced-orders.md`.
- To get the next number, find the highest number in `docs/adr/` and add one.

## Template

```md
# {Short title of the decision}

{One to three STE sentences: the context, the decision, and the reason.}
```

One paragraph is enough. Do not fill in sections that add nothing.

Add these sections only when they help:

- **Considered options**: only when a future reader must know why an option lost.
- **Consequences**: only when an effect is not clear from the decision.

## When to offer an ADR

Offer one only when the decision passes the three tests in [`../SKILL.md`](../SKILL.md): hard to undo, not clear without the reason, and a real choice.

If a decision is easy to undo, the team can simply undo it. If nobody will ask why, nobody needs the answer. If there was no real alternative, there is nothing to record.

Good topics:

- **Architecture shape**: "We use a monorepo." "The write model uses event sourcing."
- **How contexts talk**: "Ordering and Billing use domain events, not direct HTTP calls."
- **Technology with lock-in**: the database, message bus, auth provider or hosting. Not every library.
- **Ownership and scope**: "The Customer context owns customer data. Other contexts keep only the ID." A clear "no" is as useful as a "yes".
- **A choice against the usual path**: "We write SQL by hand, not with an ORM, because X." This stops the next engineer from "fixing" it.
- **Limits the code cannot show**: "We cannot use AWS because of compliance rules."
- **A rejected option**, when the reason is not clear. Otherwise someone will propose it again.

## When a decision changes

If this session wrote the ADR, correct it in place. The steps below are for an ADR that the project used already.

Do not edit the old ADR to tell a story. Follow the `comment-rules` skill: no history in the text.

1. Write a new ADR for the new decision.
2. Put the old approach under its **Considered options**: "We did X. We stopped because Y."
3. Delete the old ADR. Git keeps it.

An old ADR that does not pass the three tests can go too. Name it and the reason, and ask the user before you delete it. In full automation, delete it, and name it in the report. Git keeps it.

## Source

Matt Pocock, `domain-modeling/ADR-FORMAT.md` (github.com/mattpocock/skills at commit `0cf239c`, MIT). Rewritten in our own words.

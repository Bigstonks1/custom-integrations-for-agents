# GLOSSARY.md format

## Template

```md
# {Context name}

{One or two sentences: what this context is, and why it exists.}

## Language

**Order**:
A request from a **Customer** to buy one or more products.
_Avoid_: purchase, transaction

**Invoice**:
A request for payment for an **Order**. The system sends it to the **Customer** after delivery.
_Avoid_: bill, payment request

**Customer**:
A person or organization that places an **Order**.
_Avoid_: client, buyer, account
```

## Rules

- **Choose one word.** When several words mean one thing, choose the best one. Put the others under `_Avoid_`.
- **Keep it short.** One or two STE sentences, at most 25 words each. Say what the thing is, not what it does.
- **Bold other terms.** When a definition uses another term, write `**Order**`. Let the sentence say how the two terms relate.
- **Only terms of this project.** Do not add general programming words (timeout, retry, cache), even if the code uses them a lot.
- **Group terms** under subheadings when clear groups appear. A flat list is fine for one area.
- **No history and no implementation** (see the writing rules in `../SKILL.md`).

## More than one context

A repo with more than one context has a `GLOSSARY-MAP.md` at the root, and one `GLOSSARY.md` in each context:

```md
# Glossary map

## Contexts

- [Ordering](./src/ordering/GLOSSARY.md): receives and tracks customer orders
- [Billing](./src/billing/GLOSSARY.md): makes invoices and takes payments

## Relations

- **Ordering → Billing**: Ordering sends `OrderPlaced` events. Billing reads them and makes invoices.
```

Decisions for the whole system go in the root `docs/adr/`. Decisions for one context go in that context's `docs/adr/`.

Find the layout:

1. If `GLOSSARY-MAP.md` exists, read it to find the contexts.
2. If only a root `GLOSSARY.md` exists, the repo has one context.
3. If neither exists, create a root `GLOSSARY.md` when the first term is agreed.

If the repo has more than one context and the topic does not show which one, ask the user.

## Source

Matt Pocock, `domain-modeling/GLOSSARY-FORMAT.md` (github.com/mattpocock/skills at commit `0cf239c`, MIT). Rewritten in our own words.

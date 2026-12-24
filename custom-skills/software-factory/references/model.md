# Formal check of the design

Use this for a design with risky states: money, syncing, retries, a queue, a lock, or two writers of the same data. The tool TLC tries each order of events in a small model, and finds the shortest path that breaks a rule. A test tries only the orders that somebody thought of.

The check proves the design, not the code. The tests of the tickets connect the two.

If the grilling removed the risky state, record `F stage model --result skipped --evidence "<reason>"`.

## 1. Write the model

The main session writes it, or a subagent: `F agent other <name>`. If the settings have 0 checkers, a subagent must write it, because the main session checks it.

Read "TLA+ models" and "Write the spec" in `../../statechart/SKILL.md`. Then write three files in `.factory/runs/<run>/model/`, from `spec.md`:

**`rules.md`**: what must always be true, in words that the user knows. At most 8 rules. If `spec.md` does not have a rule, add it there first.

```markdown
- **OneCharge**: The user pays at most one time for one order.

## Not in the model

A refund, and two orders at the same time.
```

**`spec.tla`**: the module `spec`. Model only the risky part. Include each event that can go wrong: a lost answer, a retry, a crash, a second tab, two events in the other order.

```tla
---- MODULE spec ----
EXTENDS Naturals
CONSTANT Without
VARIABLES phase, charges
vars == <<phase, charges>>
Init == phase = "cart" /\ charges = 0
PressPay == phase = "cart" /\ phase' = "sending" /\ UNCHANGED charges
Charge == /\ phase = "sending"
          /\ phase' \in {"paid", "answer lost"}
          /\ charges' = IF charges = 1 /\ Without # "OneCharge" THEN 1 ELSE charges + 1
Retry == phase = "answer lost" /\ phase' = "sending" /\ UNCHANGED charges
Done == phase = "paid" /\ UNCHANGED vars
Next == PressPay \/ Charge \/ Retry \/ Done
Spec == Init /\ [][Next]_vars
OneCharge == charges <= 1
Small == charges < 3
====
```

**`spec.cfg`**: each rule, and a limit that keeps the model small.

```
CONSTANT Without = "none"
SPECIFICATION Spec
INVARIANT OneCharge
CONSTRAINT Small
```

`Without` is the switch that shows if a rule can break. For each rule, `Without = "<rule>"` removes the thing in the design that protects it. Here it is the key that stops a second charge. The script checks the model again for each rule, and that rule must break. If it holds, the model is too simple to say anything about it.

## 2. Check it

`F model check --by <writer>`, with `main` for the main session.

- **A rule breaks:** read the path, one step at a time. First ask if it can really happen. If yes, the design is wrong. Correct `spec.md`, then the model, and check again. If no, correct the model. **Never make a rule weaker**, and do not remove an event to make a rule hold.
- **A correction changes what the user sees or pays:** if the user decides `plan`, show the path and ask. If not, choose, and write it in `summary.md`.
- **A rule still breaks after 3 corrections:** stop, and show the user the path. They can change the goal, or accept the risk: `F stage model --result fail --answer "<words>" --evidence "<path>"`. The tickets then have no rules of the model, and the report says why.
- **The tool does not start:** do what the message says. If it cannot work on this machine, record `fail` with the message.

## 3. A second agent compares

The script cannot see if the model says the same as `spec.md`. Open a place with `F agent check <name>`, and give this brief:

```
Compare a model with its design. Do not change files. Read <spec.md>, and rules.md, spec.tla and spec.cfg in <model folder>.
For each rule: does the formula say the same as the words? Does Without remove the real protection in spec.md, and nothing else?
For each step in spec.md that touches this state: is it an action in the model? Which event that can go wrong is missing?
Is each limit large enough? One retry or one user can hide a bug.

Return: pass or fail / one line for each rule, with its name and what you saw / each missing event.
```

After a pass: `F stage model --result pass --by <name> --evidence "<one result for each rule>"`. After a fail, correct the model, and do 2 again.

## 4. During the build

Each ticket names the rules that its code must keep. If a builder finds a step that the model does not have, or the design changes, correct `spec.md` and the model. Then do 2 and 3 again. The run cannot end with a model that changed after its check.

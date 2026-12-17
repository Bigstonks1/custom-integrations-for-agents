# Design it twice

Use this file when the user wants to compare different interfaces for one module. Your first design is rarely the best (John Ousterhout). It uses the words in [`../SKILL.md`](../SKILL.md).

## 1. Describe the problem

Write this for the user before any subagent starts:

- the constraints that every new interface must meet;
- the dependencies, and the kind of each one (see [`deepening.md`](deepening.md));
- a short code sketch that makes the constraints clear. The sketch is not a proposal.

## 2. Ask how many subagents

Follow "How many subagents" in the `asking-the-user` skill, with these options in place of its own:

- **3 subagents (Recommended).** Constraints A, B and C below.
- **4 subagents.** Constraints A to D. Recommend this one first when a dependency is remote.
- **None.** You write the designs yourself, in this session.

If the user picks a number above 4, give each extra subagent a new constraint and tell the user what it is.

## 3. Start the subagents

Start the subagents at the same time, each with a fresh context. Give each one a technical brief: file paths, the coupling, the kind of each dependency, and what sits behind the seam. Put the words from `../SKILL.md` and the glossary terms (see "Use the glossary" in the `domain-modeling` skill) in the brief, so that all designs use the same names.

Give each subagent a different constraint. Each design must be very different from the others.

- **A:** Make the interface as small as possible: 1 to 3 entry points. Get the most leverage from each one.
- **B:** Make it flexible: support many uses and extensions.
- **C:** Make the most common call simple. The default case must need no options.
- **D:** Put ports and adapters at each seam that crosses to a remote dependency.

Each subagent returns:

1. the interface: types, methods, parameters, rules, call order and errors;
2. a usage example from a caller;
3. what the implementation hides behind the seam;
4. the dependency plan and the adapters;
5. the trade-offs: where the leverage is high, and where it is low.

## 4. Compare and recommend

1. Show the designs one at a time.
2. Compare them on depth, locality and the place of the seam.
3. Recommend one design, and say why. If parts of two designs work well together, recommend a mix. Give a clear opinion, not a list of options.

## Source

Matt Pocock, `codebase-design/DESIGN-IT-TWICE.md` (github.com/mattpocock/skills at commit `0cf239c`, MIT). Rewritten in our own words. The step that asks how many subagents is ours.

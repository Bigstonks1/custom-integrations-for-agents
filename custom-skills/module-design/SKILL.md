---
name: module-design
description: Rules for designing and refactoring modules and interfaces. Deep modules, seams, the deletion test, pure core with a thin shell, validation only at boundaries, low reader load, turning repeated lessons into checks, proving work on the real thing, and when to use classes, composition over inheritance, polymorphism, encapsulation and substitution. Use when designing a module, class or API, planning a refactor, reviewing architecture, or deciding where logic and validation belong.
---

# Module design

## Words

- **Module**: anything with an interface and an implementation (function, class, file, package, service).
- **Interface**: what a caller must know to use it: names, parameters, types, errors, ordering rules.
- **Depth**: how much the module does for the size of its interface. Deep = small interface, much behind it.
- **Seam**: a place where one implementation can replace another without changing callers. The interface is the seam.
- **Adapter**: a module that fits one interface onto another.
- **Leverage**: what callers get from depth. One interface to learn gives them much behavior, at every call site and in every test.
- **Locality**: what maintainers get from depth. A change, a bug or a check stays in one module and does not spread across callers.
- **Boundary**: where data enters the system (CLI, config, env vars, network, storage). A boundary is not a seam.

Use these words exactly. Do not write "component" or "service" for module, or "API" for interface.

## Rules

1. **Prefer deep modules.** Fewer methods, simpler parameters, more complexity hidden inside. A wide interface that passes through to thin code is a cost.
2. **The interface is the test surface.** Test through it. If a test needs an internal, the interface is wrong (see the `test-rules` skill).
3. **The deletion test.** Imagine deleting the module and inlining its code at every caller. If the callers get simpler, or nothing changes, the module should not exist.
4. **One adapter is a guess.** Do not add an interface or adapter for a second implementation that does not exist yet. Add the seam when the second one arrives, or when tests need it at a real boundary. Two adapters (for example, production and a test fake) make a real seam.
5. **Pure core, thin shell.** Put decisions in pure functions with no framework, I/O, clock or randomness. The shell (handlers, hooks, CLI) reads inputs, calls the core, and performs the result.
6. **Accept dependencies, do not create them.** Pass clients, clocks and stores in.
7. **Validate at boundaries only.** Parse CLI args, config, env vars, network and database data into domain types where they enter. Inside, trust the types: no repeated checks, no redundant null guards. Keep transport and framework types out of the core's interface.
8. **One owner for each global.** Env vars, `fetch`, the clock, timers, randomness, logging and storage are each reached through one module.
9. **Minimize reader load.** Inline wrappers that only forward, adapters with one implementation and pass-through methods. Shrink mutable state: return values over mutation, locals over fields, fields over module state. Derive values instead of syncing copies. Test: a new reader answers "where does X come from?" and "what can change X?" in under 30 seconds.
10. **Encode repeated lessons in structure.** When you give the same correction twice, make it a type, lint rule, test or script. Cheapest guard first: the API shape and static checks, then runtime checks, then written rules, then human review.
11. **Delete what is deprecated.** Agents and people copy existing examples. Migrate callers, then delete the old API.
12. **Prove it works on the real thing.** Run the feature, read the real value, look at the diff, click through the running app. "It compiles", file timestamps and self-reports do not count. Script the check when you can. If the project has a `verify-<app>` skill, ask the user whether to use it.

## Classes and inheritance

13. **A class must own an invariant.** Use a class when instances hold state that must stay consistent (a connection, a cache, a parser position). If it has no state, or its state is a bag of fields, use functions and a type. A class with one public method is a function.
14. **Compose; do not inherit for reuse.** Inherit only for a true "is-a" that the language or framework requires (an `Error` subclass, a framework base class). To share behavior, pass in a collaborator (rule 6) or call a shared function. Never more than one level of your own inheritance.
15. **Polymorphism is a seam, so rule 4 applies.** Replace a type switch with polymorphism only when several variants exist now. In TypeScript, prefer a discriminated union with an exhaustive switch (see the `ts-types` skill) over a class hierarchy when the set of variants is closed and known.
16. **Encapsulate behavior, not fields.** Do not add getters and setters for every field. Expose operations that keep the invariant (`account.withdraw(x)`, not `setBalance`). Make fields private and readonly by default.
17. **Subtypes keep the contract.** A subclass or implementation must accept every input the base accepts and honor every promise it makes. If it has to throw "not supported", it is not a subtype: split the interface.

## When planning a change

1. Name the modules it touches and the interface each exposes now.
2. For each new module or parameter, apply the deletion test and rule 4.
3. Say where data enters and where it is parsed.
4. Say which part is pure and how it is tested.
5. Write each step with a check you can observe.

## Going deeper

- **To deepen a group of shallow modules**, read [`references/deepening.md`](references/deepening.md). It sorts the dependencies into four kinds, and says how to test each kind and which old tests to delete.
- **To compare different interfaces for one module**, read [`references/design-it-twice.md`](references/design-it-twice.md). It asks the user how many subagents to start, then compares their designs.

## Sources

- Matt Pocock: `codebase-design` skill with `DEEPENING.md` and `DESIGN-IT-TWICE.md` (github.com/mattpocock/skills at commit `0cf239c`, MIT); course-video-manager `CODING_STANDARDS.md` ("Deep modules", "Design for testability", "Global APIs have one owner").
- John Ousterhout, *A Philosophy of Software Design* (deep modules, information hiding).
- Gamma, Helm, Johnson and Vlissides, *Design Patterns* ("favor object composition over class inheritance").
- Barbara Liskov and Jeannette Wing, "A Behavioral Notion of Subtyping" (substitution, rule 17).
- Lauren Tan: pstack `principle-boundary-discipline`, `principle-minimize-reader-load`, `principle-encode-lessons-in-structure`, `principle-prove-it-works`, `principle-migrate-callers-then-delete-legacy-apis` (github.com/cursor/plugins, MIT); talk "All Code Is Slop (Except Mine)".
- Rewritten in our own words.

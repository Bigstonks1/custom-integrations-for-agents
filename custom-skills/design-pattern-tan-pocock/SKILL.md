---
name: design-pattern-tan-pocock
description: One entry point for the Tan and Pocock engineering rules. It loads comment-rules, test-rules, root-cause, react-state, ts-types, module-design, ste-writing, domain-modeling and grilling as the task needs them, and asks whether to create or use a project verify-<app> skill. Use when the user asks for this pattern by name, or for a whole feature, refactor or review that spans code, tests, types, state, comments and docs.
---

# Design pattern: Tan and Pocock

This skill collects nine skills. Do not copy their rules here. Read the ones the task needs, then apply them together.

## 1. Load the skills

Read each skill that matches the task. Use the Skill tool by name, or read the file:

| Skill | File | Load when the task |
|---|---|---|
| `module-design` | `~/.claude/skills/module-design/SKILL.md` | adds or changes a module, API, boundary or refactor. **Always load for new features.** |
| `test-rules` | `~/.claude/skills/test-rules/SKILL.md` | adds, changes or reviews tests, or fixes a bug |
| `root-cause` | `~/.claude/skills/root-cause/SKILL.md` | fixes a bug, a failed test or a slow part, or tries again after a fix that did not work |
| `ts-types` | `~/.claude/skills/ts-types/SKILL.md` | touches `.ts` or `.tsx` files |
| `react-state` | `~/.claude/skills/react-state/SKILL.md` | touches React components, hooks, `useState`, `useReducer` or `useEffect` |
| `comment-rules` | `~/.claude/skills/comment-rules/SKILL.md` | writes or reviews comments or docstrings. **Always load when you write code.** |
| `ste-writing` | `~/.claude/skills/ste-writing/SKILL.md` | writes docs, READMEs, runbooks or commit messages |
| `domain-modeling` | `~/.claude/skills/domain-modeling/SKILL.md` | names a domain concept, meets a term with two meanings, or makes a decision that is hard to undo |
| `grilling` | `~/.claude/skills/grilling/SKILL.md` | starts from a vague plan, or has decisions that only the user can make |

If the user says "all", or names this skill for a full review, load all nine.

## 1a. Verification skill: always ask first

The first time this skill runs in a session, look for a project-scope verification skill: `.claude/skills/verify-*/SKILL.md` in the repo.

- **None found:** ask the user (with `AskUserQuestion`) whether to run `create-verification-skill` now. Say that it writes `.claude/skills/verify-<app>/` in this project, starts the app, and drives one feature. If yes, read `~/.claude/skills/create-verification-skill/SKILL.md` and follow it. If no, go on without it, and prove changes by hand in step 7.
- **Found:** ask the user whether to use the existing `verify-<app>` skill to prove changes in step 7. Name the skill and its features. If several exist, ask which one.

Never create or run a verification skill without a yes. Always create it in project scope, never in `~/.claude/skills/`. If the `features/` files look out of date, offer `/maintain-verification-skill`. If `map/` looks out of date, offer `/maintain-feature-map`. Do not run either without a yes.

## 2. Work in this order

0. **Decide** (`grilling`, `domain-modeling`): if decisions are open, grill the user first. Use the `GLOSSARY.md` terms in code, tests and docs.
1. **Design** (`module-design`): name the modules and interfaces, where data enters and is parsed, and the pure core. Apply the deletion test to each new module or parameter.
2. **Types** (`ts-types`): model states as discriminated unions. Parse at the boundary.
3. **State** (`react-state`): put UI decisions in a reducer. Events are facts. Effects are data. `useEffect` only bridges to the outside world.
4. **Tests** (`test-rules`): test through the interface. For a bug, prove the cause (`root-cause`), show a failing test, then fix the cause.
5. **Comments** (`comment-rules`): one line, behavior only, only where code cannot say it. Turn lasting rules into checks.
6. **Docs** (`ste-writing`): STE sentences and steps.
7. **Prove it** (`module-design` rule 12): run the real feature, and read the real values. If the user chose a `verify-<app>` skill in step 1a, drive the changed features with it and keep its evidence.

## 3. Conflicts

- Project instructions (CLAUDE.md, lint config, existing conventions) win over these skills. Say where they differ.
- Between the skills, take the smaller change that keeps the rule. Do not rewrite code the task does not touch. Report it instead.
- Do not add a dependency (for example an effect-reducer library or a schema library) only to follow a rule. Use what the project has, or ask.

## 4. Report

Say which skills you loaded, which rules changed the result, and what you left open.

## Sources

Matt Pocock (github.com/mattpocock/skills, course-video-manager docs, Total TypeScript) and Lauren Tan (pstack at github.com/cursor/plugins, "All Code Is Slop (Except Mine)"). Each skill lists its own sources.

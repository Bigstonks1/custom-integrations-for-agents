---
name: react-state
description: Rules for state and effects in React and React Native. A pure reducer per screen by default, useState only for presentation-only state, useEffect only to bridge to the outside world. Use when writing or reviewing React components, hooks, useState, useReducer or useEffect, or when UI logic is hard to test.
---

# React state

Every decision the UI makes lives in a pure reducer. A component renders state and turns user gestures into events. A thin runner does the I/O. Tests send events to the reducer and check what comes out, with no rendering.

## Default: one reducer per screen

- Put it in its own file (`foo-reducer.ts`) with no React import. Export `State`, `Event`, `Effect` (if any) and `initialFooState()`.
- State is a discriminated union when the screen has modes (see the `ts-types` skill). No bag of optional fields.
- Use `useReducer` when the reducer never needs I/O.
- When it needs I/O, the reducer also returns effects as data, and a hook runs them (for example `useEffectReducer`, or a project store). Pick the project's existing mechanism before adding a dependency.

## Events are facts

An event says what happened, not what state to set.

| Good | Bad |
|---|---|
| `save-clicked`, `name-edited`, `save-succeeded`, `save-failed` | `set-saving`, `set-modal-open`, `UPDATE_STATE` |

A setter event means the caller already decided the change. Only the reducer decides.

## Effects are commands, as data

- Name them with an imperative verb: `save-person`, `load-draft`.
- Put everything the runner needs on the effect object. The runner does not read props or closures for input.
- Each runner handler makes one call and dispatches the outcome as an event. It has no `if` about what to do next.
- An outcome names what it was for (an id). The reducer ignores outcomes for things the screen has left.
- If step 2 needs step 1, chain them through the outcome event.

## The reducer stays pure

- It never reads the clock, randomness, the DOM or storage. Put those values on the event.
- Derived values are selector functions of state. Do not copy them into state, and do not compute them inside a component.
- Switch on `event.type` with one `case` per member and a `never` check, so a new event type fails to compile until it is handled:

```ts
default: {
  const unhandled: never = event;
  return state;
}
```

## When `useState` is fine

Only when **all** are true:
1. The state belongs to this component's own presentation: a popover is open, a hover, a text draft submitted as one event.
2. Nothing else changes in step with it, and no rule decides its next value beyond "what the user just typed or clicked".
3. No effect writes to it.

Several `isXOpen` booleans fail rule 1: only one can be open. Make them one value, `openDialog: "rename" | "delete" | null`, in the reducer.

## `useEffect`

- A `useEffect` only bridges to the outside world: subscribe to something (a socket, a timer, a browser API) and dispatch what it hears. It never sets local state and never decides anything.
- Keep effects in custom hooks in one folder (for example `src/hooks/`), never inline in components. Treat each one like an `unsafe` block: easy to find, easy to review.
- Do not use an effect to: derive state from props (compute it), reset state when a prop changes (use a `key`), respond to a user event (do it in the handler), or navigate after a mutation (do it where the mutation finishes).
- If the project uses the React Compiler, do not add `useMemo`, `useCallback` or `memo` by hand unless a measured problem remains.

## Testing a reducer

Send a sequence of events a user or server could really produce. Assert on the final state and on the **whole** list of effects (`toEqual`), so an extra effect fails the test. Test a scenario ("a failed save can be retried"), not one `case` at a time. Once a rule moves into a reducer, delete component tests that checked the same rule by rendering. Runner handlers are glue and normally have no tests.

## Optional guard

On a project that adopts this, add a check script or lint rule that fails a file with more than a few `useState` calls, or more than one effect that sets state. Keep an allowlist for old files that may only shrink.

## Sources

- Matt Pocock: course-video-manager `docs/FRONTEND_STATE.md` and `CODING_STANDARDS.md`; X post, Oct 28 2026, on banning `useState`; Total TypeScript "Discriminated unions" and the `useReducer` tutorial.
- Lauren Tan: X post, Aug 16 2026 (`useEffect` as an `unsafe {}` block; Dune bans it outside framework hooks); talk "All Code Is Slop (Except Mine)".
- React docs, "You Might Not Need an Effect".
- Rewritten in our own words.

---
name: ts-types
description: TypeScript type rules. Discriminated unions instead of optional-field bags, exhaustive never checks, no as casts, unknown and parsing at boundaries, satisfies, branded primitives. Use when writing or reviewing .ts or .tsx files, designing types, or reviewing function signatures.
---

# TypeScript types

Make the compiler reject impossible states, mixed-up primitives and unhandled variants.

## Rules

| Rule | Do |
|---|---|
| Discriminated unions | Model variants as a union with a literal tag (`status`, `kind`, `type`). Each branch holds only the fields it always has. |
| No optional-field bags | `{ status: string; data?: T; error?: E }` lets impossible combinations compile. Use one branch per status. Use `?` only for a value that may or may not be present in the same state. |
| Narrow before reading | Switch on the tag before you read branch fields. |
| Exhaustive switches | One `case` per member, no catch-all `default` that absorbs new members. End with `const unhandled: never = x;`. |
| No `as` | A cast hides a crash. Cast only after a check that proves it, and prefer a type guard or a schema. |
| `unknown`, not `any` | External data is `unknown` until parsed. |
| Parse at the boundary | JSON, API responses, env vars, config, storage and URL params go through one parse function that returns a domain type. Inside, trust the types. No re-validation. |
| Schemas before guards | Use the project's schema library (for example zod) and infer the type, before writing a hand-made guard. |
| Honest guards | A guard named `isX` must check every claim it makes. |
| `satisfies` | Checks a value against a type without widening its literals. |
| Branded primitives | When two values share a primitive but mean different things (`UserId`, `PersonId`), brand them. Create the brand only in a checking function. |
| Build it right | Shape types so illegal values cannot exist: `[T, ...T[]]` for non-empty, `start` + `duration` instead of two dates that can cross. Strengthen only where the loose type forces `!`, a cast or a "cannot happen" throw. |
| Derive types | Use `Pick`, `Omit`, `ReturnType`, `Parameters`, `Awaited`, `typeof` or generated types before you write a parallel interface. Never edit generated types by hand. |
| Object arguments | Pass one object when a function has several parameters of the same type, so the order cannot be mixed up. |
| Optional parameters | Treat each optional parameter with suspicion. Callers forget them. Prefer a required parameter or a separate function. |
| Errors | Throw `Error` objects (or subclasses), never strings or plain objects. |
| Promises | Every promise is awaited, handled, or marked `void` on purpose. Do not pass an async function where a `void` callback is expected. |

## Example

```ts
type Load<T> =
  | { status: "loading" }
  | { status: "failed"; error: string }
  | { status: "loaded"; data: T };

function label(l: Load<string>): string {
  switch (l.status) {
    case "loading": return "…";
    case "failed": return l.error;
    case "loaded": return l.data;
    default: {
      const unhandled: never = l;
      return unhandled;
    }
  }
}
```

## Enforce it

Prefer a lint rule to a reminder: `@typescript-eslint/switch-exhaustiveness-check`, `no-floating-promises`, `no-misused-promises`, `only-throw-error`, `consistent-type-assertions` (no `as`), `no-explicit-any`.

## Sources

- Matt Pocock: Total TypeScript "Discriminated unions" and `useReducer` tutorial; course-video-manager `CODING_STANDARDS.md`.
- Lauren Tan: pstack `typescript-best-practices`, `principle-type-system-discipline`, `principle-boundary-discipline` (github.com/cursor/plugins, MIT).
- Rewritten in our own words.

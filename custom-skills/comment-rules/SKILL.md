---
name: comment-rules
description: Rules for code comments and docstrings. Use when writing, editing or reviewing comments, docstrings or test docstrings, or when asked to audit or clean up comments in a file or diff.
---

# Comment rules

A comment explains behavior that the code cannot show. Everything else goes somewhere better: a name, a type, a test, a lint rule, the commit message or a decision record.

## Write a comment only when all of these are true

1. The code cannot say it. First try a better name, a smaller function, a type or an assertion.
2. It is about behavior now: what the code does, or why it must do it this way.
3. It fits on one line. Use the project's documentation style if it has one (for example ASD-STE100).

## Never write

- History or bug stories: "fixed X", "used to", "after the outage", "v1 broke this". Put them in git.
- Narration of the next line: `# loop over users`.
- Commented-out code. Git keeps it.
- Banners and section dividers that only repeat the file structure.
- `TODO`s with no owner or ticket.
- Justifications for a workaround in our own code. Fix the design, or flag it.
- Test docstrings that tell a story. A test name or docstring says the behavior under test, in one line.

## Comments that may stay

- Licence or legal headers.
- A surprise forced by something we cannot change: a vendor, platform, protocol or library. Name it.
- Documentation of a public API contract at an entry point (exported functions, modules, HTTP handlers).
- A link to an issue, RFC or spec that explains a constraint the code cannot express.
- Formatter directives and suppressions of style-only lint rules.

A lint suppression (`eslint-disable`, `@ts-ignore`, `# noqa`, `# type: ignore`) for a rule that catches real bugs is not allowed. Fix the code. If that is out of scope, report it.

## Lasting rules go into structure

If a comment says "do not remove", "must stay in this order" or "keep in step with X", it is a rule that nothing enforces. Offer the cheapest check that enforces it: a type, a runtime assertion, a test or a lint rule. If the user approves, add the check and delete the comment. If not, keep the comment short and report the constraint as open.

## Check a change with the script

With Node 18+, run `node <this folder>/check.mjs <base branch>`. It reads only the lines that your branch adds, and new files that git does not track yet. It finds history, commented-out code, a `TODO` with no owner, and a check that is turned off. It accepts a `noqa` only if each code that it names is about style, for example `# noqa: E501`. It cannot see a comment that only repeats the code. Read the comments yourself for that.

## Auditing a file or diff

1. Use the files or diff the user names. Otherwise use the current diff against the base branch.
2. For each comment, decide: keep (name the exception from the list above), rewrite (behavior is real but the wording breaks a rule), or delete.
3. When a comment explains a surprise in our own code, delete it and name the symbol to rename, extract or retype so the surprise goes away. Do not do the refactor unless asked.
4. When a comment claims something important ("IMPORTANT", "do not change"), check the claim in the code before you judge it.
5. Change only comments during an audit. Report: files touched, deletions, rewrites, refactor flags (one line each), and constraints with no check.

## Sources

- Lauren Tan, pstack `no-comments` skill and `comment-sicko` agent (github.com/cursor/plugins, MIT); talk "All Code Is Slop (Except Mine)" (ai.engineer): ban most comments, move guidance into lint diagnostics.
- Matt Pocock, course-video-manager `CODING_STANDARDS.md`: only entry-point interface docs; decisions go in ADRs.
- Rewritten in our own words.

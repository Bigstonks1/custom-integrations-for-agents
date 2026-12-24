---
name: ste-writing
description: Write documentation in ASD-STE100 Simplified Technical English (STE, sometimes called "ASTDE-100"). Short sentences, one instruction per sentence, active voice, simple tenses, one meaning per word. Use when writing or editing READMEs, docs, runbooks, procedures, code comments or commit messages, or when the user asks for STE or ASD-STE100 style.
---

# STE writing

ASD-STE100 is a controlled English for technical text. It makes text easy to read for non-native readers and easy to translate. This skill adapts its writing rules for software docs. It does not include the official dictionary.

## Procedures (steps the reader does)

- At most **20 words** per sentence.
- **One instruction per sentence.** Use numbered steps.
- Use the **imperative**: "Run `npm test`." not "You should run `npm test`."
- Put a condition first: "If the build fails, read the log."
- Put a warning before the step it applies to, and start it with a command or the condition.

## Descriptions (how something works)

- At most **25 words** per sentence.
- One topic per paragraph, at most **six sentences** per paragraph.
- Use a vertical list for complex text, a table for comparisons.

## Grammar

- Use the **active voice**. Use the passive only when the actor is unknown or not important.
- Use simple tenses only: present, past, future ("will"), the imperative and the infinitive. No "has been running", "would have".
- Do not use "-ing" words as verbs. Use them only in technical names ("logging", "caching" as nouns).
- Do not drop words to save space: keep articles ("the", "a"), verbs and subjects.
- Do not stack nouns: at most three in a row. "the user token cache", not "the user auth token cache refresh job".
- Use "must" for a requirement and "do not" for a prohibition. Avoid "should", "may want to", "might".

## Words

- **One word, one meaning.** Choose one term for each thing and use it everywhere. Do not switch between "user", "account" and "member" for the same thing.
- Use common, short words: "use" not "utilize", "start" not "initiate", "about" not "approximately", "help" not "facilitate".
- Do not use a verb in a second meaning. "Close the file" is fine; "go close to the limit" is not. Write "near the limit".
- Do not hide the action in a noun: "configure" not "perform the configuration of".
- Technical names (commands, files, API names, product names) are allowed as they are. Put code in backticks.

## Text that sounds generated

- **State the point.** Do not write "not just X, but Y".
- Use a period or a comma, not a dash between two parts of a sentence.
- Do not add a phrase that gives no fact: "ensuring a smooth experience", "it is worth noting".
- Use plain words. Not "delve", "crucial", "pivotal", "robust" or "seamless". Say "is" or "has", not "serves as" or "boasts".
- Name the source. Not "experts believe".
- Give the number or the mechanism, not a feeling. If a sentence can stand in the docs of a different project, cut it.
- Do not use a metaphor if a literal word exists.
- List as many items as there are. Do not make a group of three for the rhythm.
- No chat phrases, no praise, and no conclusion that repeats the text.

A condition is better than "may": "If the cache is full, the request fails", not "The request may fail".

These rules are for words. If a comment must exist at all, the `comment-rules` skill decides.

## Example

Before:
> Once the server has been provisioned, you should probably go ahead and run the health check, which will be verifying that everything is working as expected before any users are onboarded.

After:
> 1. Provision the server.
> 2. Run `curl https://<host>/healthz`. The result must be `{"ok":true}`.
> 3. Add the users.

## Check before you finish

- With Node 18+, run `node <this folder>/check.mjs <file.md>`. It counts words and sentences, and finds "should", dashes, and fixed phrases that sound generated. Correct each error. A "look" line is a hint.
- Without Node, count the words in long sentences yourself. Split each sentence over the limit.
- Find "-ing" verbs, passive verbs and stacked nouns. The script cannot find all of them.
- Check that each term has one meaning across the document.
- Read each step: does it contain exactly one action?

## Sources

- ASD-STE100, Issue 9 (January 2025): asd-ste100.org. Rules summarised from the Wikipedia article "Simplified Technical English"; the official specification was not read.
- Lauren Tan: pstack `unslop` skill (github.com/cursor/plugins, MIT), for the section "Text that sounds generated".
- Rewritten in our own words.

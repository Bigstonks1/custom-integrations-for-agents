# Cause note

Write one note for each bug. Keep each field on its own line or lines, with this exact name. Remove secrets.

```markdown
# Cause: <what goes wrong, and when>

**Symptom:** <what a person or a test saw>
**Reproduce:** <the command or the steps>
**Seen:** <the lines of the output that show the failure>
**Cause:** `<file>:<line>` <the wrong decision there, and how it leads to the symptom>
**Proof:** If <this cause is true>, then <prediction>. I saw <result>.
**Ruled out:** <another possible cause>, because <what disproved it>
**Fix:** cause: <what the change does, and why the failure cannot come back>
**Same fault:** <where you searched, and what you found>
**Damage:** <what the bug already left behind, such as wrong saved data, and if the fix repairs it>
**Guards:** none
**Test:** `<test file>`
```

- **Cause:** for a cause in code that you cannot change, start with `outside:` and name the product and the version.
- **Cause** and **Test:** write each path from the project folder.
- **Ruled out:** if no other cause is possible, write `none:` and the reason.
- **Fix:** start with `cause:`, or with `workaround:`. For a workaround, say what still goes wrong and what the real fix is.
- **Damage:** if the bug left nothing behind, write `none:` and the reason.
- **Guards:** each new empty `catch`, retry, delay or time limit in the change. For each one, give its file and the correct state that it handles. An empty `catch` in a test counts too.
- **Test:** if no test can catch the bug, write `none:` and the reason.

## Check it

With Node 18+ and git:

```
node <root-cause folder>/check.mjs <note.md> [<base branch>]
```

Run it in the project. It finds an empty field, a cause at a file or line that does not exist, a test file that does not exist, a proof with no prediction, and words such as "probably". With a base branch, it also finds each guard in the change that the note does not name. It cannot see if the cause is true. A different agent must run the reproduction, and look.

# custom-integrations-for-agents

Custom Claude Code skills, kept in one place so other machines and agents can use them.

## Install on another machine

```sh
git clone https://github.com/Bigstonks1/custom-integrations-for-agents.git
cp -r custom-integrations-for-agents/custom-skills/* ~/.claude/skills/
```

To update, run `git pull` in the clone and copy the folders again.

## Skills

| Skill | Note |
|---|---|
| asking-the-user | Picker and subagent-count rules that other skills point to |
| comment-rules | |
| create-verification-skill | User-invoked only (`/create-verification-skill`) |
| design-pattern-tan-pocock | Entry point that loads the rule skills |
| diagramming | Asks once for the method: plain text, Mermaid, Excalidraw or draw.io |
| domain-modeling | Keeps `GLOSSARY.md` and ADRs |
| extract-taste | |
| feature-map | User-invoked only (`/feature-map`). Maps every feature, service and connection. Uses the `verify-<app>` skill |
| grill-me | User-invoked only (`/grill-me`). Writes no files |
| grill-with-docs | User-invoked only (`/grill-with-docs`). Grilling and domain-modeling |
| grilling | Interview in rounds until no decision is open |
| improve-codebase-architecture | User-invoked only (`/improve-codebase-architecture`) |
| in-your-own-words | User-invoked only (`/in-your-own-words`). Grilling uses it at the end |
| maintain-feature-map | User-invoked only (`/maintain-feature-map`). Updates the feature map after the code changes |
| maintain-verification-skill | User-invoked only (`/maintain-verification-skill`) |
| module-design | |
| pinpoint | User-invoked only (`/pinpoint <area>`). Zooms in on one part of the feature map |
| qa | User-invoked only (`/qa <area>`, `diff`, `full` or `retest <ticket>`). Finds bugs in the running app and writes tickets. Uses the `verify-<app>` skill and the feature map |
| react-state | |
| ste-writing | |
| test-rules | |
| ts-types | |
| ui-skills-root | |
| venue-research | |
| wait-what | User-invoked only (`/wait-what`). Grilling uses it at the end |

## Licence

MIT, see [LICENSE](LICENSE). Some skills come from other MIT projects. Those projects and their licences are in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). A folder with its own `LICENSE` file uses that licence.

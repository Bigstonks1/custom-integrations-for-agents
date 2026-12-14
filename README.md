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
| comment-rules | |
| create-verification-skill | User-invoked only (`/create-verification-skill`) |
| design-pattern-tan-pocock | Entry point that loads the rule skills |
| extract-taste | |
| maintain-verification-skill | User-invoked only (`/maintain-verification-skill`) |
| module-design | |
| react-state | |
| ste-writing | |
| test-rules | |
| ts-types | |
| ui-skills-root | |
| venue-research | |

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { reasonToAsk } from '../ask-first.mjs'

const SCRIPT = fileURLToPath(new URL('../ask-first.mjs', import.meta.url))

test('it asks before a command that the user wants to decide', () => {
  for (const c of [
    'git push --force origin main', 'git push -f', 'cd app && git push origin +main', 'git push --force-with-lease', 'git push origin --delete old',
    'git commit --no-verify -m "x"', 'git commit -nm "x"', 'git -c core.hooksPath=/dev/null commit',
    'rm docs/adr/0002-old.md', 'git rm "docs/adr/0002-old.md"', 'Remove-Item -Force docs\\adr\\0002-old.md',
    'npx ui-skills list --category forms', 'npx -y ui-skills@latest start',
  ]) assert.ok(reasonToAsk(c, false), c)
})

test('it finds the command behind a prefix, in a group, and in a substitution', () => {
  for (const c of [
    '(git push -f)', '{ git push -f; }', 'if true; then git push -f; fi', 'echo $(git push -f)', 'git push origin $(git branch --show-current) -f',
    'time git push -f', 'GIT_TRACE=1 git push -f', 'git add . & git push -f', "echo don't\ngit push -f\necho can't", 'git push origin :old',
    'HUSKY=0 git commit -m x', 'export HUSKY=0', "$env:HUSKY = '0'; git commit -m x", 'env npx ui-skills add x',
  ]) assert.ok(reasonToAsk(c, false), c)
})

test('it finds each way to lose a decision record', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ask first '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'docs', 'adr'), { recursive: true })
  mkdirSync(join(dir, 'site', 'docs'), { recursive: true })
  for (const c of [
    'cd docs/adr && rm 1.md', 'cd docs; rm -r adr', 'rm -rf docs', 'rm -rf docs/*', 'sudo rm docs/adr/1.md', 'git -C . rm docs/adr/1.md', 'git clean -fdx docs/adr',
    'mv docs/adr/1.md /tmp', 'git mv docs/adr/1.md old.md', 'find docs/adr -name "*.md" -delete', 'find docs -name "*.md" -exec rm {} \\;',
    'Get-ChildItem docs/adr | Remove-Item', 'Get-ChildItem docs\\adr | ForEach-Object { Remove-Item $_ }', 'ls docs/adr/* | xargs rm',
  ]) assert.ok(reasonToAsk(c, false, dir), c)
  assert.ok(reasonToAsk('rm 1.md', false, join(dir, 'docs', 'adr')), 'the session is in the folder')
  for (const c of [
    'rm docs/adr-old.txt', 'rm -rf site/docs', 'mv new.md docs/adr/2.md', 'git mv docs/adr/1.md docs/adr/2.md', 'git clean -n docs/adr', 'find docs/adr -name "*.md"',
    'cat docs/adr/1.md | grep x; rm notes.md', 'cd docs/adr && cd ../.. && rm notes.md', 'cd docs && rm guide.md',
  ]) assert.equal(reasonToAsk(c, false, dir), null, c)
})

test('it does not ask about normal work, or about words in a text', () => {
  for (const c of [
    'git push origin feature', 'git commit -m "do not use git push --force or --no-verify"', 'git commit --amend', 'cat docs/adr/0002-old.md',
    'rm build/out.js', 'git commit -m "fix (git push -f); then && git push -f now"', 'git push origin feature 2>&1 | tail -3', 'HUSKY=0 npm ci',
    'git push origin HEAD:refs/heads/x', 'grep -rn "npx ui-skills" .', 'npm view ui-skills version', 'npx eslint .', undefined,
  ]) assert.equal(reasonToAsk(c, false), null, c)
})

test('in full automation it asks only about steps that nobody can undo', () => {
  assert.equal(reasonToAsk('rm docs/adr/0002-old.md', true), null)
  assert.equal(reasonToAsk('npx ui-skills start', true), null)
  assert.ok(reasonToAsk('git push --force', true))
  assert.ok(reasonToAsk('git commit --no-verify', true))
})

test('only the session that runs an autonomous factory run counts, and only after the grilling', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ask first '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const cwd = join(dir, '.factory', 'worktrees', 'r1', 'run')
  const runs = join(dir, '.factory', 'runs')
  for (const d of [cwd, join(runs, 'r1')]) mkdirSync(d, { recursive: true })
  const { CLAUDE_FULL_AUTOMATION, ...env } = process.env
  const hook = (session_id, command = 'rm docs/adr/1.md', more = {}) => {
    const r = spawnSync(process.execPath, [SCRIPT], { input: JSON.stringify({ cwd, session_id, tool_input: { command } }), encoding: 'utf8', env: { ...env, ...more } })
    assert.equal(r.status, 0, r.stderr)
    return r.stdout && JSON.parse(r.stdout).hookSpecificOutput.permissionDecision
  }
  const save = (value) => writeFileSync(join(runs, 'r1', 'run.json'), JSON.stringify(value))
  const settings = (mode, grilling = 'plain') => ({ mode, stages: { grilling } })
  const grilled = { grilling: { result: 'pass' } }

  save({ settings: settings('autonomous'), stages: grilled })
  assert.equal(hook('factory'), 'ask', 'no factory command yet')
  hook('reader', 'cat ~/.claude/skills/software-factory/scripts/factory.mjs')
  assert.equal(hook('reader'), 'ask', 'reading the script is not running it')
  hook('factory', 'cd app && node "C:\\Users\\a b\\software-factory\\scripts\\factory.mjs" status')
  assert.equal(hook('factory'), '')
  assert.equal(hook('other'), 'ask', 'another session of the project')
  assert.equal(hook('factory', 'git push --force'), 'ask')
  assert.equal(existsSync(join(runs, 'sessions')), false, 'the marks of the guard stay its own')

  save({ settings: settings('autonomous'), stages: {} })
  assert.equal(hook('factory'), 'ask', 'the grilling is not done')
  save({ settings: settings('autonomous', 'off'), stages: {} })
  assert.equal(hook('factory'), '')
  save({ settings: settings('mixed'), stages: grilled })
  assert.equal(hook('factory'), 'ask')
  save({ settings: settings('autonomous'), stages: grilled, finished: { at: 'x' } })
  assert.equal(hook('factory'), 'ask')
  assert.equal(hook('other', undefined, { CLAUDE_FULL_AUTOMATION: '1' }), '')
})

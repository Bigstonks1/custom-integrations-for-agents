// The guard runs here as Claude Code runs it: one process for each tool call, with the call as JSON on stdin.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { ALONE, project } from './factory.testkit.mjs'
import { GUARD } from './guard.mjs'

// Returns "deny: reason", "ask: reason" or "" for no opinion.
function call(p, tool, input, { agent, session = 's1', cwd = p.dir } = {}) {
  const r = spawnSync(process.execPath, [GUARD, p.dir], { cwd: p.dir, encoding: 'utf8', input: JSON.stringify({ session_id: session, cwd, tool_name: tool, tool_input: input, ...(agent ? { agent_id: agent } : {}) }) })
  assert.equal(r.status, 0, r.stderr)
  if (!r.stdout.trim()) return ''
  const o = JSON.parse(r.stdout).hookSpecificOutput
  return `${o.permissionDecision}: ${o.permissionDecisionReason}`
}
const shell = (p, command, o) => call(p, 'Bash', { command }, o)
const write = (p, path, o) => call(p, 'Write', { file_path: path }, o)
const enter = (p) => assert.equal(shell(p, 'node "x/software-factory/factory.mjs" status'), '')

function building(t, settings) {
  const p = project(t, settings)
  p.plan(['a'], ['b'])
  p.ok('take', 'a', '--builder', 'bob')
  p.ok('take', 'b', '--builder', 'eve')
  enter(p)
  return p
}

test('a builder writes only in the worktree of its own ticket', (t) => {
  const p = building(t)
  const o = { agent: 'bob1' }
  assert.equal(write(p, join(p.tree('a'), 'src', 'new.js'), o), '')
  assert.match(write(p, join(p.tree('b'), 'x.js'), o), /You build ticket a/)
  assert.match(write(p, join(p.tree('run'), 'x.js'), o), /only through a ticket/)
  assert.match(write(p, join(p.dir, 'src.js'), o), /user's checkout/)
  assert.match(write(p, join(homedir(), 'elsewhere.js'), o), /outside the project/)
  assert.match(write(p, join(p.tree('a'), '.github', 'ci.yml'), o), /protected file[^]*Do not look for a way around/)
  assert.match(write(p, join(p.tree('a'), 'eslint.config.js'), o), /protected file/)
  assert.match(write(p, join(p.tree('a'), '.env'), o), /protected file/)
  assert.equal(write(p, join(p.tree('a'), '.env.example'), o), '')
  p.ok('allow', 'a', 'eslint.config.js', '--answer', 'yes')
  assert.equal(write(p, join(p.tree('a'), 'eslint.config.js'), o), '')
  assert.match(readFileSync(p.files('guard.log'), 'utf8'), /subagent, Write: You build ticket a/)
})

test('nobody edits the rules or the state of the run, and builders do not see the hidden scenarios', (t) => {
  const p = building(t)
  for (const o of [{}, { agent: 'bob1' }]) {
    assert.match(write(p, join(p.dir, '.factory', 'settings.json'), o), /deny/)
    assert.match(write(p, p.files('run.json'), o), /Only factory\.mjs/)
    assert.match(write(p, join(p.dir, '.claude', 'settings.local.json'), o), /deny/)
    assert.match(shell(p, 'echo {} > .factory/settings.json', o), /deny/)
  }
  const hidden = p.files('hidden', 'scenarios.md')
  assert.equal(write(p, hidden), '')
  assert.match(call(p, 'Read', { file_path: hidden }, { agent: 'bob1' }), /not for you/)
  assert.match(call(p, 'Grep', { pattern: 'x', path: join(p.dir, '.factory') }, { agent: 'bob1' }), /not for you/)
  assert.match(shell(p, 'cat .factory/runs/r1/hidden/scenarios.md', { agent: 'bob1' }), /not for you/)
  assert.equal(call(p, 'Read', { file_path: p.files('tickets', 'a.md') }, { agent: 'bob1' }), '')
  assert.match(shell(p, 'node factory.mjs check a --by carol --pass', { agent: 'bob1' }), /Only the main session/)
})

test('the main session does not write the code of a builder', (t) => {
  const p = building(t)
  assert.match(write(p, join(p.tree('a'), 'x.js')), /Builders write the code/)
  assert.equal(write(p, join(p.tree('run'), '.claude', 'skills', 'verify-app', 'SKILL.md')), '')
  assert.equal(write(p, p.files('spec.md')), '')
})

test('commands stop at the settings and at the end point', (t) => {
  const p = building(t)
  const tree = p.tree('a').replaceAll('\\', '/')
  const sub = { agent: 'bob1' }
  for (const c of ['npm test', `cd "${tree}" && git add . && git commit -m "fix: npm publish text, git push --force"`, 'npm ci', 'npm install', 'git log --oneline']) assert.equal(shell(p, c, sub), '', c)
  for (const c of ['npm publish', 'git push origin x', `git -C "${tree}" push`, 'gh pr create', 'bash -c "npm publish"', 'git commit --no-verify -m x', 'npm install left-pad', 'pnpm add -D vitest', 'pip install requests']) assert.match(shell(p, c, sub), /^deny/, c)
  p.ok('allow', 'a', 'package.json', '--answer', 'yes')
  assert.equal(shell(p, `cd "${tree}" && npm install left-pad`, sub), '')
  assert.match(shell(p, 'npm install left-pad', sub), /^deny/)
  for (const c of ['git push origin factory/r1', 'git merge factory/r1', 'git commit -m x']) assert.match(shell(p, c), /^deny/, c)
})

test('a pull request run pushes only the run branch, and only after the gate', (t) => {
  const p = project(t, { end: 'pull-request' })
  p.plan(['a'])
  p.deliver('a', 'a.txt')
  enter(p)
  assert.match(shell(p, 'git push -u origin factory/r1'), /Run "gate" first/)
  p.summary()
  p.ok('gate')
  assert.equal(shell(p, 'git push -u origin factory/r1'), '')
  assert.equal(shell(p, 'gh pr create --head factory/r1 --title x'), '')
  for (const c of ['git push', 'git push origin factory/r1:main', 'git push origin factory/r1-a', 'git push --force origin factory/r1', 'gh pr merge 3']) assert.match(shell(p, c), /^deny/, c)
})

test('other sessions, and a project without an active run, are not touched', (t) => {
  const p = building(t)
  assert.equal(write(p, join(p.dir, 'src.js'), { session: 'other' }), '')
  p.ok('abandon', '--answer', 'stop')
  assert.equal(write(p, join(p.dir, 'src.js')), '')
})

test('a run starts only when the installed hook really runs, and its end removes the hook', (t) => {
  const p = project(t, { start: false })
  const file = join(p.dir, '.claude', 'settings.local.json')
  const theirs = { permissions: { allow: ['Bash(ls)'] }, hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'true' }] }] } }
  mkdirSync(join(p.dir, '.claude'))
  writeFileSync(file, JSON.stringify(theirs))
  const code = p.ok('settings', 'save', p.json('s.json', { ...ALONE, guard: { ...ALONE.guard, hook: true } })).match(/--confirm (\w+)/)[1]
  const start = ['start', 'r1', '--idea', 'x', '--base', 'main', '--confirm', code]
  p.no(/it is not installed/, ...start)
  p.no(/clear yes/, 'guard', 'install')
  p.ok('guard', 'install', '--answer', 'yes')
  p.no(/it did not run/, ...start)
  const hook = JSON.parse(readFileSync(file, 'utf8')).hooks.PreToolUse[1].hooks[0]
  assert.deepEqual([hook.args, hook.onFailure], [[GUARD, hook.args[1]], 'block'])
  enter(p)
  p.ok(...start)
  p.no(/its settings say that the guard is on/, 'guard', 'remove')
  p.ok('abandon', '--answer', 'stop')
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), theirs)
  assert.equal(existsSync(p.files('run.json')), true)
})

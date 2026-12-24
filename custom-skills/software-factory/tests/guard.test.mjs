// The guard runs here as Claude Code runs it: one process for each tool call, with the call as JSON on stdin.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { ALONE, project } from './factory.testkit.mjs'
import { GUARD, shellWrites } from '../scripts/guard.mjs'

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

test('the same rule holds for a file that a shell command writes', (t) => {
  const p = building(t)
  const o = { agent: 'bob1' }
  const [a, b, home] = [p.tree('a'), p.tree('b'), p.dir].map((x) => x.replaceAll('\\', '/'))
  for (const c of [
    `cd "${a}" && sed -i 's/a/b/' src/x.js && npm test 2>&1 | tail -3`,
    `cd "${a}"; cat >> test/x.test.js <<'EOF'\nconst f = (x) => x > 2\nEOF`,
    `cat "${home}/README.md"; cd "${a}"; npm test > /dev/null`,
    'S=$(mktemp -d); cp x.js $S/; cd $S; echo a > x.js',
  ]) assert.equal(shell(p, c, o), '', c)
  for (const [c, why] of [
    [`cd "${b}" && echo x > x.js`, /You build ticket a/],
    ["sed -i 's/a/b/' check.mjs", /user's checkout/],
    [`W="${home}"; cd "$W" && rm check.mjs`, /user's checkout/],
    [`cd "${a}" && echo x > "${home}/x.js"`, /user's checkout/],
    [`cd "${a}" && mkdir .github && touch .github/ci.yml`, /protected file/],
    [`cd "${home}" && python - <<'EOF'\nopen('check.mjs','w').write('x')\nEOF`, /user's checkout/],
    [`cd "${home}" && node -e "require('fs').writeFileSync('check.mjs', '')"`, /user's checkout/],
  ]) assert.match(shell(p, c, o), why, c)
  assert.match(shell(p, 'echo x > check.mjs'), /user's checkout/)
  assert.equal(shell(p, 'git merge-tree --write-tree factory/r1 factory/r1-a'), '')
  assert.equal(write(p, join(p.dir, '.factory', 'tmp', 'proposals.json')), '')
  assert.match(write(p, join(p.dir, '.factory', 'tmp', 'x.json'), o), /deny/)
  // A checker tries a mutation in a copy, not in the ticket.
  writeFileSync(join(p.tree('a'), 'a.txt'), 'a')
  p.git(p.tree('a'), 'add', '.')
  p.git(p.tree('a'), 'commit', '-qm', 'a')
  p.ok('built', 'a')
  assert.match(shell(p, `cd "${a}" && sed -i 's/a/b/' a.txt`, { agent: 'carol1' }), /A checker only reads/)
})

test('shellWrites reads redirects, moves and folders, and leaves out what it cannot know', () => {
  const writes = (c) => shellWrites(c, process.cwd()).map((f) => f.slice(process.cwd().length + 1).replaceAll('\\', '/'))
  assert.deepEqual(writes('echo "a > b" > c.txt 2>&1; ls | tee d.txt 2>&1'), ['c.txt', 'd.txt'])
  assert.deepEqual(writes('cd src && mv a.js b.js; cd $X && rm c.js'), ['src/a.js', 'src/b.js'])
  assert.deepEqual(writes('git log --format="%h > %s" | grep "x" ; node -e "a => a"'), [])
})

test('PowerShell writes are found in any order of the parameters', () => {
  const writes = (c) => shellWrites(c, process.cwd()).map((f) => f.slice(process.cwd().length + 1).replaceAll('\\', '/'))
  for (const [c, files] of [
    ['Set-Content -Encoding utf8 -Path a.js -Value x', ['a.js']],
    ['Set-Content a.js x', ['a.js']],
    ['Set-Content -Value x a.js -Force', ['a.js']],
    ['Set-Content -Value (Get-Content b.js) -Path a.js', ['a.js']],
    ['ls | Out-File -Append -FilePath a.txt', ['a.txt']],
    ['Remove-Item -Recurse -Force a, b', ['a', 'b']],
    ['Copy-Item -Path a.js -Destination b.js', ['b.js']],
    ['Copy-Item a.js b.js', ['b.js']],
    ['Move-Item -Destination b.js -LiteralPath a.js', ['a.js', 'b.js']],
    ['Get-Content -Encoding utf8 -Path a.js', []],
  ]) assert.deepEqual(writes(c), files, c)
})

test('git cannot throw away work in the checkout of the user or in the ticket of another builder', (t) => {
  const p = building(t)
  const o = { agent: 'bob1' }
  const [a, b, home] = [p.tree('a'), p.tree('b'), p.dir].map((x) => x.replaceAll('\\', '/'))
  for (const c of ['reset --hard', 'reset --hard HEAD~1', 'checkout -- .', 'checkout .', 'checkout check.mjs', 'checkout HEAD check.mjs', 'checkout -f main', 'restore .', 'stash', 'stash pop', 'clean -fd', 'switch --discard-changes main']) {
    assert.match(shell(p, `git ${c}`), /user's checkout/, c)
    assert.match(shell(p, `git -C "${home}" ${c}`, { ...o, cwd: p.tree('a') }), /user's checkout/, c)
    assert.equal(shell(p, `cd "${a}" && git ${c}`, o), '', c)
  }
  assert.match(shell(p, `git -C "${b}" reset --hard`, o), /You build ticket a/)
  for (const c of ['git status', 'git reset --soft HEAD~1', 'git checkout main', 'git stash list', 'git clean -nd', 'git restore --staged x', 'git log -- check.mjs']) assert.equal(shell(p, c), '', c)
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

test('a researcher writes a craft brief only until the research stage ends', (t) => {
  const p = project(t, { stages: { research: 'gaps' }, subagents: { build: 1, check: 1, research: 1 } })
  enter(p)
  const file = p.files('craft', 'charts.md')
  assert.equal(write(p, file, { agent: 'r1' }), '')
  p.ok('topics', 'none', '--answer', 'none')
  p.ok('stage', 'research', '--result', 'skipped', '--evidence', 'no craft')
  assert.match(write(p, file, { agent: 'r1' }), /^deny: .*does not write the notes/)
})

test('a subagent writes the model only until its stage passes, and never its result', (t) => {
  const p = project(t, { stages: { model: true } })
  enter(p)
  const file = p.files('model', 'spec.tla')
  assert.equal(write(p, file, { agent: 'w1' }), '')
  assert.match(write(p, p.files('run.json'), { agent: 'w1' }), /^deny: .*Only factory\.mjs writes/)
  const run = JSON.parse(readFileSync(p.files('run.json'), 'utf8'))
  writeFileSync(p.files('run.json'), JSON.stringify({ ...run, stages: { model: { result: 'pass' } } }))
  assert.match(write(p, file, { agent: 'w1' }), /^deny: .*does not write the notes/)
})

test('the live view can start during a run, but its world cannot change', (t) => {
  const p = building(t)
  assert.equal(shell(p, 'node "/home/me/.claude/skills/visualize-work/work.mjs" serve'), '')
  assert.match(write(p, join(p.dir, '.visualize-work', 'world.json')), /user's checkout/)
})

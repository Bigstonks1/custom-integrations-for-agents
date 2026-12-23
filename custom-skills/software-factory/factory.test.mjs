// Run with: node --test custom-skills/software-factory/factory.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const SCRIPT = fileURLToPath(new URL('./factory.mjs', import.meta.url))
const ALONE = {
  grilling: false, abTest: false, review: false, verify: false, selfImprove: 'off',
  approvals: [], end: 'branch', subagents: { build: 2, check: 1 }, checks: ['node check.mjs'],
}

// A project whose check fails when a file named "bad" exists, or when both "left" and "right" exist.
function project(t, overrides = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'factory test '))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }))
  const git = (cwd, ...args) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    return r.stdout.trim()
  }
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'config', 'user.name', 't')
  git(dir, 'config', 'user.email', 't@example.com')
  writeFileSync(join(dir, 'check.mjs'), "import { existsSync as e } from 'node:fs'\nif (e('bad') || (e('left') && e('right'))) { console.log('broken app'); process.exit(3) }\n")
  git(dir, 'add', '.')
  git(dir, 'commit', '-qm', 'base')

  const run = (...args) => {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, encoding: 'utf8' })
    return { ok: r.status === 0, text: r.stdout + r.stderr }
  }
  const p = {
    dir, git, run,
    ok(...args) { const r = run(...args); assert.ok(r.ok, `${args.join(' ')}\n${r.text}`); return r.text },
    no(pattern, ...args) { const r = run(...args); assert.ok(!r.ok, `${args.join(' ')} was accepted\n${r.text}`); assert.match(r.text, pattern) },
    json(name, value) { writeFileSync(join(dir, name), JSON.stringify(value)); return name },
    start(settings = {}) {
      p.ok('settings', 'save', p.json('s.json', { ...ALONE, ...settings }))
      const code = p.ok('settings').match(/--confirm (\w+)/)[1]
      return p.ok('start', 'r1', '--idea', 'Notes app', '--base', 'main', '--confirm', code)
    },
    files: (...parts) => join(dir, '.factory', 'runs', 'r1', ...parts),
    tree: (name) => join(dir, '.factory', 'worktrees', 'r1', name),
    plan(...tickets) {
      for (const [id] of tickets) writeFileSync(p.files('tickets', `${id}.md`), `# ${id}\n\n- [ ] It works.\n`)
      return p.run('plan', p.json('plan.json', tickets.map(([id, ...blockedBy]) => ({ id, title: `Title ${id}`, blockedBy }))))
    },
    build(id, file, builder = 'bob') {
      p.ok('take', id, '--builder', builder)
      writeFileSync(join(p.tree(id), file), id)
      git(p.tree(id), 'add', '.')
      git(p.tree(id), 'commit', '-qm', id)
      return p.ok('built', id)
    },
    deliver(id, file) {
      p.build(id, file)
      p.ok('test', id)
      p.ok('check', id, '--by', 'carol', '--pass', '--evidence', 'criterion 1 seen')
      return p.ok('merge', id)
    },
    summary() { writeFileSync(p.files('summary.md'), 'What was built.'); return p.ok('report') },
  }
  if (overrides.start !== false) p.start(overrides)
  return p
}

test('wrong settings are refused with every problem named', (t) => {
  const p = project(t, { start: false })
  const file = p.json('s.json', { ...ALONE, review: 'yes', end: 'deploy', checks: [], subagents: { build: 0, check: 0 }, speed: 9 })
  const r = p.run('settings', 'save', file)
  assert.equal(r.ok, false)
  for (const part of [/"review" must be true or false/, /"end" must be one of/, /at least one command/, /only checker/, /"speed" is not a setting/]) assert.match(r.text, part)
  assert.equal(existsSync(join(p.dir, '.factory', 'settings.json')), false)
})

test('a run starts only with the code of the settings that the user saw', (t) => {
  const p = project(t, { start: false })
  p.ok('settings', 'save', p.json('s.json', ALONE))
  const old = p.ok('settings').match(/--confirm (\w+)/)[1]
  p.ok('settings', 'save', p.json('s.json', { ...ALONE, end: 'merged' }))
  p.no(/confirm code is wrong/, 'start', 'r1', '--idea', 'x', '--base', 'main', '--confirm', old)
})

test('the run leaves the user checkout and its branch alone', (t) => {
  const p = project(t)
  assert.equal(p.plan(['a']).ok, true)
  p.deliver('a', 'a.txt')
  assert.equal(p.git(p.dir, 'branch', '--show-current'), 'main')
  assert.equal(existsSync(join(p.dir, 'a.txt')), false)
  assert.equal(p.git(p.dir, 'show', 'factory/r1:a.txt'), 'a')
  assert.doesNotMatch(p.git(p.dir, 'status', '--porcelain'), /worktrees|runs/)
})

test('a plan with a circle, an unknown blocker or no acceptance criterion is refused', (t) => {
  const p = project(t)
  assert.match(p.plan(['a', 'c'], ['b', 'a'], ['c', 'b']).text, /a -> c -> b -> a/)
  assert.match(p.plan(['a', 'zz']).text, /"zz", which does not exist/)
  writeFileSync(p.files('tickets', 'a.md'), '# a')
  p.no(/no acceptance criterion/, 'plan', p.json('plan.json', [{ id: 'a', title: 'A', blockedBy: [] }]))
})

test('a ticket starts only when its blockers are done and a builder place is free', (t) => {
  const p = project(t)
  p.plan(['a'], ['b', 'a'], ['c'], ['d'])
  p.no(/waits for a/, 'take', 'b', '--builder', 'x')
  p.ok('take', 'a', '--builder', 'x')
  p.ok('take', 'c', '--builder', 'y')
  p.no(/places are in use/, 'take', 'd', '--builder', 'z')
})

test('after three failed tries the ticket parks, its dependents wait and the others continue', (t) => {
  const p = project(t)
  p.plan(['a'], ['b', 'a'], ['c'])
  for (const n of [1, 2, 3]) {
    p.build('a', n === 1 ? 'bad' : `more-${n}`)
    assert.match(p.ok('test', 'a'), n < 3 ? new RegExp(`try ${n} of 3 failed[^]*broken app`) : /is parked/)
  }
  p.no(/Only the user can start it again/, 'take', 'a', '--builder', 'bob')
  assert.match(p.ok('ready'), /Ready: c\n[^]*parked: b/)
  p.ok('unpark', 'a', '--answer', 'try again')
  p.ok('take', 'a', '--builder', 'bob')
})

test('a stopped builder does not cost a try, but a failed check cannot be released', (t) => {
  const p = project(t)
  p.plan(['a'])
  p.ok('take', 'a', '--builder', 'bob')
  p.ok('release', 'a', '--reason', 'the session stopped')
  assert.match(p.ok('status'), /a +todo +failed tries 0\/3/)
  p.build('a', 'a.txt')
  p.no(/Only a ticket in "building"/, 'release', 'a', '--reason', 'x')
})

test('the builder cannot check its own ticket, and a merge needs every check on the same commit', (t) => {
  const p = project(t, { review: true })
  p.plan(['a'])
  p.build('a', 'a.txt')
  p.no(/still needs: tests, accept, review/, 'merge', 'a')
  p.no(/Run the project checks first/, 'check', 'a', '--by', 'carol', '--pass', '--evidence', 'x')
  p.ok('test', 'a')
  p.no(/cannot check it/, 'check', 'a', '--by', 'Bob', '--pass', '--evidence', 'x')
  p.ok('check', 'a', '--by', 'carol', '--pass', '--evidence', 'x')
  p.no(/still needs: review/, 'merge', 'a')
  p.ok('check', 'a', '--by', 'carol', '--kind', 'review', '--pass', '--evidence', 'x')
  p.git(p.tree('a'), 'commit', '--allow-empty', '-qm', 'late change')
  p.no(/changed after "built"/, 'merge', 'a')
})

test('a builder that did not commit is told so', (t) => {
  const p = project(t)
  p.plan(['a'])
  p.ok('take', 'a', '--builder', 'bob')
  p.no(/has no new commit/, 'built', 'a')
  writeFileSync(join(p.tree('a'), 'a.txt'), 'a')
  p.no(/not committed[^]*a\.txt/, 'built', 'a')
})

test('two good tickets that break together: the second merge is undone and counts as a try', (t) => {
  const p = project(t)
  p.plan(['a'], ['b'])
  p.build('a', 'left')
  p.build('b', 'right')
  for (const id of ['a', 'b']) { p.ok('test', id); p.ok('check', id, '--by', 'carol', '--pass', '--evidence', 'x') }
  p.ok('merge', 'a')
  assert.match(p.ok('merge', 'b'), /merge is undone[^]*try 1 of 3/)
  assert.equal(existsSync(join(p.tree('run'), 'right')), false)
  assert.equal(existsSync(join(p.tree('run'), 'left')), true)
})

test('a merge conflict goes back to a builder and costs no try', (t) => {
  const p = project(t)
  p.plan(['a'], ['b'])
  p.build('a', 'same.txt')
  p.build('b', 'same.txt')
  for (const id of ['a', 'b']) { p.ok('test', id); p.ok('check', id, '--by', 'carol', '--pass', '--evidence', 'x') }
  p.ok('merge', 'a')
  assert.match(p.ok('merge', 'b'), /does not merge/)
  assert.match(p.ok('status'), /b +building +failed tries 0\/3/)
  assert.equal(p.git(p.tree('run'), 'status', '--porcelain'), '')
})

test('the approval points stop the run until the user answers', (t) => {
  const p = project(t, { approvals: ['plan', 'finish'] })
  p.plan(['a'])
  p.no(/has not approved ticket "a"/, 'take', 'a', '--builder', 'bob')
  p.ok('approve', 'plan', '--answer', 'yes')
  p.deliver('a', 'a.txt')
  p.plan(['b'])
  p.no(/has not approved ticket "b"/, 'take', 'b', '--builder', 'bob')
  p.ok('park', 'b', '--reason', 'later')
  p.summary()
  p.no(/wants to approve the end/, 'finish', '--result', 'factory/r1')
  p.ok('approve', 'finish', '--answer', 'ship it')
  p.ok('finish', '--result', 'factory/r1')
})

test('a stage that is on must have a result, and verify must match the delivered commit', (t) => {
  const p = project(t, { verify: true, subagents: { build: 1, check: 1, verify: 0 } })
  p.plan(['a'])
  p.deliver('a', 'a.txt')
  p.summary()
  p.no(/Stage verify is on, but has no result/, 'gate')
  p.ok('stage', 'verify', '--result', 'pass', '--evidence', 'drove the app')
  p.ok('gate')
  p.git(p.tree('run'), 'commit', '--allow-empty', '-qm', 'late')
  p.no(/changed after verify/, 'gate')
})

test('an incomplete run does not merge without the user, and the report names what is off', (t) => {
  const p = project(t, { end: 'merged' })
  p.plan(['a'], ['b'])
  p.deliver('a', 'a.txt')
  p.ok('park', 'b', '--reason', 'needs an API key')
  p.summary()
  p.no(/Do not merge/, 'gate')
  p.ok('approve', 'incomplete', '--answer', 'merge without b')
  p.no(/is not in main/, 'finish', '--result', 'done')
  p.git(p.dir, 'merge', '-q', 'factory/r1')
  p.ok('finish', '--result', 'main')
  const report = readFileSync(p.files('report.md'), 'utf8')
  assert.match(report, /Switched off: these did not run[^]*Code review[^]*Verify and QA/)
  assert.match(report, /\*\*b\*\*: needs an API key/)
  p.no(/no active run/, 'status')
})

test('the plan waits for the design, and the design waits for the user', (t) => {
  const p = project(t, { abTest: true, approvals: ['design'], subagents: { build: 1, check: 1, prototype: 3 } })
  assert.match(p.plan(['a']).text, /design questions is on, but has no result/)
  p.no(/wants to pick the design/, 'stage', 'abTest', '--result', 'pass', '--evidence', 'version B')
  p.ok('approve', 'design', '--answer', 'B')
  p.ok('stage', 'abTest', '--result', 'pass', '--evidence', 'version B')
  assert.equal(p.plan(['a']).ok, true)
  p.no(/is off in this run/, 'stage', 'verify', '--result', 'pass', '--evidence', 'x')
})

test('a new session sees the same state and the next step', (t) => {
  const p = project(t)
  p.plan(['a'], ['b', 'a'])
  p.ok('take', 'a', '--builder', 'bob')
  const status = p.ok('status')
  assert.match(status, /a +building[^]*b +todo[^]*after a/)
  assert.match(status, /Next: Wait for the builders of: a\. If this session did not start them: release/)
  p.no(/Run "r1" is active/, 'start', 'r2', '--idea', 'x', '--base', 'main', '--confirm', p.ok('settings').match(/--confirm (\w+)/)[1])
})

test('commands in a ticket worktree are refused with the right folder', (t) => {
  const p = project(t)
  p.plan(['a'])
  p.ok('take', 'a', '--builder', 'bob')
  mkdirSync(join(p.tree('a'), 'src'))
  const r = spawnSync(process.execPath, [SCRIPT, 'status'], { cwd: join(p.tree('a'), 'src'), encoding: 'utf8' })
  assert.match(r.stderr, /You are in a ticket worktree\. Run this command in /)
})

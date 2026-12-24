import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { project } from './factory.testkit.mjs'

test('the builder cannot check its own ticket, and a merge needs every check on the same commit', (t) => {
  const p = project(t, { stages: { review: true } })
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

test('a session that stopped in a merge: a failed check then really undoes the merge', (t) => {
  const p = project(t)
  p.plan(['a'], ['b'])
  p.build('a', 'left')
  p.build('b', 'right')
  for (const id of ['a', 'b']) { p.ok('test', id); p.ok('check', id, '--by', 'carol', '--pass', '--evidence', 'x') }
  p.ok('merge', 'a')
  p.git(p.tree('run'), 'merge', '-q', '--no-ff', '-m', 'Merge b', p.git(p.tree('b'), 'rev-parse', 'HEAD'))
  assert.match(p.ok('merge', 'b'), /merge is undone[^]*try 1 of 3/)
  assert.equal(existsSync(join(p.tree('run'), 'right')), false)
  assert.equal(existsSync(join(p.tree('run'), 'left')), true)
})

test('a merge below later commits is not called undone', (t) => {
  const p = project(t)
  p.plan(['a'], ['b'])
  p.build('a', 'left')
  p.build('b', 'right')
  for (const id of ['a', 'b']) { p.ok('test', id); p.ok('check', id, '--by', 'carol', '--pass', '--evidence', 'x') }
  p.ok('merge', 'a')
  p.git(p.tree('run'), 'merge', '-q', '--no-ff', '-m', 'Merge b', p.git(p.tree('b'), 'rev-parse', 'HEAD'))
  p.git(p.tree('run'), 'commit', '-q', '--allow-empty', '-m', 'later')
  p.no(/NOTHING is undone/, 'merge', 'b')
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

test('a change in the checkout of the user is found, and the report names it', (t) => {
  const p = project(t)
  p.plan(['a'])
  assert.doesNotMatch(p.build('a', 'a.txt'), /check\.mjs/)
  writeFileSync(join(p.dir, 'check.mjs'), '// changed by a hidden command\n')
  p.ok('test', 'a')
  p.ok('check', 'a', '--by', 'carol', '--pass', '--evidence', 'x')
  assert.match(p.ok('merge', 'a'), /WARNING: the user's checkout changed[^]*check\.mjs/)
  p.summary()
  assert.match(readFileSync(p.files('report.md'), 'utf8'), /Your checkout changed during the run:\*\*[^\n]*check\.mjs/)
})

test('a ticket that touches what the settings protect stops until the user allows it', (t) => {
  const p = project(t)
  writeFileSync(join(p.dir, 'old.test.js'), "test('x', () => {})\n")
  p.git(p.dir, 'add', 'old.test.js')
  p.git(p.dir, 'commit', '-qm', 'a test')
  p.ok('abandon', '--answer', 'start on the new commit')
  const code = p.ok('settings').match(/--confirm (\w+)/)[1]
  p.ok('start', 'r2', '--idea', 'x', '--base', 'main', '--confirm', code)
  const files = (...x) => join(p.dir, '.factory', 'runs', 'r2', ...x), tree = join(p.dir, '.factory', 'worktrees', 'r2', 'a')
  writeFileSync(files('tickets', 'a.md'), '- [ ] It works.\n')
  p.ok('plan', p.json('plan.json', [{ id: 'a', title: 'A', kind: 'feature', blockedBy: [] }]))
  p.ok('take', 'a', '--builder', 'bob')
  mkdirSync(join(tree, '.github'))
  writeFileSync(join(tree, '.github', 'ci.yml'), 'on: push')
  writeFileSync(join(tree, 'new.test.js'), "test.skip('later', () => {})\n")
  writeFileSync(join(tree, 'package.json'), '{ "dependencies": { "left-pad": "1.0.0" } }')
  p.git(tree, 'rm', '-q', 'old.test.js')
  p.git(tree, 'add', '.')
  p.git(tree, 'commit', '-qm', 'a')
  const r = p.run('built', 'a')
  for (const part of [/ci\.yml is a protected file/, /old\.test\.js is a test, and it is deleted/, /turns a check off: test\.skip/, /adds a dependency: left-pad/]) assert.match(r.text, part)
  p.no(/narrow glob/, 'allow', 'a', '**', '--answer', 'yes')
  p.no(/rules of the run/, 'allow', 'a', '.claude/**', '--answer', 'yes')
  for (const f of ['.github/ci.yml', 'old.test.js', 'new.test.js', 'package.json']) p.ok('allow', 'a', f, '--answer', 'yes, for this ticket')
  p.ok('built', 'a')
  writeFileSync(files('summary.md'), 'x')
  p.ok('report')
  assert.match(readFileSync(files('report.md'), 'utf8'), /You allowed `package\.json` in a: "yes, for this ticket"/)
})

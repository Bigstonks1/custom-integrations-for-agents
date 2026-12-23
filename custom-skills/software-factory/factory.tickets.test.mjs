import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { ALONE, project, SCRIPT } from './factory.testkit.mjs'

test('wrong settings are refused with every problem named', (t) => {
  const p = project(t, { start: false })
  const file = p.json('s.json', { ...ALONE, stages: { ...ALONE.stages, review: 'yes', abTest: true }, limits: { triesPerTicket: 0, maxTickets: 5 }, guard: { ...ALONE.guard, newDependencies: 'maybe' }, end: 'deploy', checks: [], subagents: { build: 0, check: 0 }, speed: 9 })
  const r = p.run('settings', 'save', file)
  assert.equal(r.ok, false)
  for (const part of [/"stages\.review" must be true or false/, /must have "design"/, /"limits\.triesPerTicket"/, /"guard\.newDependencies"/, /"end" must be one of/, /at least one command/, /only checker/, /"speed" is not a setting/]) assert.match(r.text, part)
  assert.equal(existsSync(join(p.dir, '.factory', 'settings.json')), false)
})

test('a run starts only with the code of the settings that the user saw', (t) => {
  const p = project(t, { start: false })
  p.ok('settings', 'save', p.json('s.json', ALONE))
  const old = p.ok('settings').match(/--confirm (\w+)/)[1]
  p.ok('settings', 'save', p.json('s.json', { ...ALONE, end: 'merged' }))
  p.no(/confirm code is wrong/, 'start', 'r1', '--idea', 'x', '--base', 'main', '--confirm', old)
})

test('a ticket id cannot look like the name of a second build', (t) => {
  const p = project(t)
  p.no(/do not use "--" in an id/, 'plan', p.json('plan.json', [{ id: 'a--2', title: 'A', kind: 'feature', blockedBy: [] }]))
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
  p.no(/no acceptance criterion/, 'plan', p.json('plan.json', [{ id: 'a', title: 'A', kind: 'feature', blockedBy: [] }]))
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

test('the limits come from the settings', (t) => {
  const p = project(t, { limits: { triesPerTicket: 1, maxTickets: 2, maxAgents: 9 } })
  assert.match(p.plan(['a'], ['b'], ['c']).text, /limit is 2 tickets/)
  p.plan(['a'])
  p.build('a', 'bad')
  assert.match(p.ok('test', 'a'), /try 1 of 1 failed. The ticket is parked/)
})

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { ALONE, project } from './factory.testkit.mjs'

const YES = ['--answer', 'yes']
const guard = (choice) => ({ newDependencies: choice, workarounds: choice })
const report = (p) => { p.summary(); return readFileSync(p.files('report.md'), 'utf8') }

function builtAndChecked(p, id) {
  p.build(id, `${id}.txt`)
  p.ok('test', id)
  p.ok('check', id, '--by', 'carol', '--pass', '--evidence', 'seen')
}

test('a run that the user wants to watch needs a world before it starts', (t) => {
  const p = project(t, { start: false })
  p.no(/"watch" must be true or false/, 'settings', 'save', p.json('s.json', { ...ALONE, watch: 'yes' }))
  p.ok('settings', 'save', p.json('s.json', { ...ALONE, watch: true }))
  const shown = p.ok('settings')
  assert.match(shown, /Watch the agents live in the browser: on/)
  const start = ['start', 'r1', '--idea', 'x', '--base', 'main', '--confirm', shown.match(/--confirm (\w+)/)[1]]
  p.no(/no world yet/, ...start)
  mkdirSync(join(p.dir, '.visualize-work'))
  writeFileSync(join(p.dir, '.visualize-work', 'world.json'), '{}')
  const viewer = p.ok(...start).match(/give them the address: node "(.*work\.mjs)" serve/)[1]
  p.plan(['a'])
  assert.match(spawnSync(process.execPath, [viewer, 'facts'], { cwd: p.dir, encoding: 'utf8' }).stdout, /Factory run: r1, 1 tickets/)
})

test('a mode refuses the settings that go against it', (t) => {
  const p = project(t, { start: false })
  const save = (changes) => ['settings', 'save', p.json('s.json', { ...ALONE, ...changes })]
  p.no(/"mode" must be one of/, ...save({ mode: undefined }))
  p.no(/newDependencies" cannot be "ask"[^]*selfImprove" cannot be "ask"[^]*only for the mode "mixed"[^]*only the user judges/, ...save({ mode: 'autonomous', approvals: ['plan'], controlBuilds: true, stages: { ...ALONE.stages, selfImprove: 'ask' } }))
  p.no(/workarounds" cannot be "allow"[^]*selfImprove" cannot be "edit"/, ...save({ mode: 'manual', approvals: undefined, guard: { ...ALONE.guard, workarounds: 'allow' }, stages: { ...ALONE.stages, selfImprove: 'edit' } }))
  p.no(/"approvals" must be a list from/, ...save({ approvals: ['lunch'] }))
})

test('an autonomous run waits for no answer, and the report says what the factory chose', (t) => {
  const p = project(t, { mode: 'autonomous', approvals: undefined, guard: guard('block'), stages: { research: 'gaps', abTest: true }, subagents: { build: 1, check: 1, research: 1, prototype: 1 } })
  assert.match(p.ok('status'), /You decide: nothing after the setup/)
  p.no(/--evidence <why/, 'topics', 'none')
  p.ok('topics', 'none', '--evidence', 'no screen')
  p.ok('stage', 'research', '--result', 'skipped', '--evidence', 'no craft')
  p.ok('stage', 'abTest', '--result', 'pass', '--evidence', 'version B has the best scores')
  p.plan(['a'])
  p.deliver('a', 'a.txt')
  assert.match(report(p), /Mode: \*\*autonomous[^]*chose the crafts\. none: no screen[^]*chose the design\. version B/)
  p.ok('finish', '--result', 'factory/r1')
})

test('a manual run stops at each point', (t) => {
  const p = project(t, { mode: 'manual', approvals: undefined, stages: { verify: true }, subagents: { build: 1, check: 1, verify: 0 } })
  assert.match(p.ok('status'), /The factory decides alone: nothing/)
  assert.match(p.plan(['a']).text, /wants to see the hidden scenarios/)
  p.ok('approve', 'scenarios', ...YES)
  assert.equal(p.plan(['a']).ok, true)
  p.no(/has not approved ticket/, 'take', 'a', '--builder', 'bob')
  p.ok('approve', 'plan', ...YES)
  p.ok('take', 'a', '--builder', 'bob')
  assert.match(p.ok('fail', 'a', '--reason', 'no idea'), /ask how to continue/)
  p.no(/about each new try[^]*no idea/, 'take', 'a', '--builder', 'ben')
  assert.match(p.ok('status'), /Next: Tell the user why a failed/)
  p.ok('approve', 'retry', 'a', '--answer', 'try a smaller step')
  builtAndChecked(p, 'a')
})

test('the user approves the merge of one commit, or asks for a change', (t) => {
  const p = project(t, { approvals: ['merge'] })
  p.plan(['a'], ['b'])
  p.build('a', 'a.txt')
  p.no(/still needs: tests/, 'approve', 'merge', 'a', ...YES)
  p.ok('test', 'a')
  p.ok('check', 'a', '--by', 'carol', '--pass', '--evidence', 'seen')
  p.no(/approves each ticket/, 'merge', 'a')
  assert.match(p.ok('status'), /Next: Show the user the result of a\.[^]*Start: b/)
  assert.match(p.ok('revise', 'a', '--answer', 'make it blue'), /back to bob[^]*not a failed try/)
  writeFileSync(join(p.tree('a'), 'blue.txt'), 'blue')
  p.git(p.tree('a'), 'add', '.')
  p.git(p.tree('a'), 'commit', '-qm', 'blue')
  p.ok('built', 'a')
  p.ok('test', 'a')
  p.ok('check', 'a', '--by', 'carol', '--pass', '--evidence', 'seen')
  p.ok('approve', 'merge', 'a', ...YES)
  p.ok('merge', 'a')
  p.no(/is "done"/, 'revise', 'a', '--answer', 'now red')
  assert.match(p.ok('status'), /a +done +failed tries 0/)
})

test('the user can make the rest of a run autonomous', (t) => {
  const p = project(t, { approvals: ['plan', 'merge'] })
  p.plan(['a'])
  p.no(/has not approved ticket/, 'take', 'a', '--builder', 'bob')
  p.ok('settings', 'save', p.json('s.json', { ...ALONE, mode: 'autonomous', approvals: undefined, guard: { ...ALONE.guard, ...guard('block') } }))
  p.ok('settings', 'apply', '--confirm', p.ok('settings').match(/--confirm (\w+)/)[1])
  p.deliver('a', 'a.txt')
})

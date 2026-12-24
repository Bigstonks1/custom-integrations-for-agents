import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { ALONE, project } from './factory.testkit.mjs'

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

test('after a failed verify, the next step is a fix ticket and a new verify, for at most 3 rounds', (t) => {
  const p = project(t, { stages: { verify: true }, subagents: { build: 1, check: 1, verify: 0 } })
  p.plan(['a'], ['b'])
  p.deliver('a', 'a.txt')
  p.ok('park', 'b', '--reason', 'later')
  const fail = ['stage', 'verify', '--result', 'fail', '--method', 'hand', '--evidence', 'the note is lost']
  assert.match(p.ok(...fail), /verify failed\. Write a ticket of the kind "fix"/)
  p.git(p.tree('run'), 'commit', '-q', '--allow-empty', '-m', 'x')
  assert.match(p.ok('status'), /changed after verify failed\. Do this stage again/)
  assert.match(p.ok(...fail), /Write a ticket of the kind "fix"/)
  assert.match(p.ok(...fail), /Next: Write summary\.md/)
  p.summary()
  assert.match(p.ok('gate'), /But verify failed: tell the user first/)
})

test('a feature with no test is named to the checker and in the report', (t) => {
  const p = project(t)
  p.plan(['a'], ['b'])
  assert.match(p.build('a', 'a.txt'), /adds or changes no test/)
  assert.doesNotMatch(p.build('b', 'b.test.mjs', 'eve'), /adds or changes no test/)
  p.summary()
  assert.match(readFileSync(p.files('report.md'), 'utf8'), /## Tickets with no new test\n\n- \*\*a\*\*: not checked\n\n/)
})

test('a stage that is on must have a result, and verify must match the delivered commit', (t) => {
  const p = project(t, { stages: { verify: true }, subagents: { build: 1, check: 1, verify: 0 } })
  p.plan(['a'])
  p.deliver('a', 'a.txt')
  p.summary()
  p.no(/Stage verify is on, but has no result/, 'gate')
  p.no(/--method skill/, 'stage', 'verify', '--result', 'pass', '--evidence', 'x')
  const verify = ['stage', 'verify', '--result', 'pass', '--method', 'hand', '--evidence', 'drove the app']
  writeFileSync(p.files('hidden', 'scenarios.md'), 'An easier story.')
  p.no(/Do not change a scenario/, ...verify)
  p.ok('approve', 'scenarios', '--answer', 'the old story was wrong')
  p.ok(...verify)
  p.summary()
  assert.match(readFileSync(p.files('report.md'), 'utf8'), /by hand/)
  p.ok('gate')
  writeFileSync(join(p.tree('run'), 'NOTES.md'), 'a note')
  p.git(p.tree('run'), 'add', '.')
  p.git(p.tree('run'), 'commit', '-qm', 'note')
  p.ok('gate')
  writeFileSync(join(p.tree('run'), 'late.js'), 'x')
  p.git(p.tree('run'), 'add', '.')
  p.git(p.tree('run'), 'commit', '-qm', 'late')
  p.no(/changed after verify[^]*without a ticket and its checks: late\.js/, 'gate')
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

test('the test check lists old tests with a proof, and the run does not fail or delete a test for it', (t) => {
  const p = project(t, { stages: { testCheck: true } })
  const stage = (result) => ['stage', 'testCheck', '--result', result, '--evidence', 'looked at 2 tests']
  const save = (text) => writeFileSync(p.files('tests.md'), text)
  const top = '**Looked at:** 2 tests\n**Not looked at:** none\n\n'
  p.plan(['a'])
  save(`${top}No test to remove.\n`)
  p.no(/No ticket is done/, ...stage('pass'))
  assert.match(p.deliver('a', 'a.txt'), /Do these stages, in this order: testCheck/)
  p.summary()
  p.no(/Stage testCheck is on, but has no result/, 'gate')
  p.no(/cannot fail this run/, ...stage('fail'))
  save(top)
  p.no(/No test to remove/, ...stage('pass'))
  save(`${top}### 1. \`a.test.js\`: \`adds the tax\`\n**Kind:** ugly\n**Do:** wait\n`)
  p.no(/"\*\*Kind:\*\*" with one of: tautology[^]*needs "\*\*Proof:\*\*"[^]*needs "\*\*Do:\*\* delete"/, ...stage('pass'))
  save(`${top}### 1. \`a.test.js\`: \`adds the tax\`\n**Kind:** tautology\n**Proof:** The tax is 0 in the copy. The test still passes.\n**Do:** correct: no other test protects the tax\n`)
  p.ok(...stage('pass'))
  p.summary()
  assert.match(readFileSync(p.files('report.md'), 'utf8'), /## Old tests near the change[^]*deleted none[^]*### 1\. `a\.test\.js`[^]*The tax is 0/)
  p.ok('gate')
})

test('settings from before the test check still work, and the report says that it is off', (t) => {
  const p = project(t)
  p.no(/is off in this run/, 'stage', 'testCheck', '--result', 'pass', '--evidence', 'x')
  p.summary()
  assert.match(readFileSync(p.files('report.md'), 'utf8'), /Switched off[^]*Check of the old tests near the change/)
  p.no(/"stages\.testCheck" must be true or false/, 'settings', 'save', p.json('bad.json', { ...ALONE, stages: { ...ALONE.stages, testCheck: 'yes' } }))
})

test('without a run, a command says what to do', (t) => {
  const p = project(t, { start: false })
  p.no(/^REFUSED: There is no active run/, 'plan', p.json('plan.json', []))
})

test('the plan waits for the design, and the design waits for the user', (t) => {
  const p = project(t, { stages: { abTest: true }, approvals: ['design'], subagents: { build: 1, check: 1, prototype: 3 } })
  assert.match(p.plan(['a']).text, /design questions is on, but has no result/)
  p.no(/user picks the design/, 'stage', 'abTest', '--result', 'pass', '--evidence', 'version B')
  p.ok('approve', 'design', '--answer', 'B')
  p.ok('stage', 'abTest', '--result', 'pass', '--evidence', 'version B')
  assert.equal(p.plan(['a']).ok, true)
  p.no(/is off in this run/, 'stage', 'verify', '--result', 'pass', '--evidence', 'x')
})

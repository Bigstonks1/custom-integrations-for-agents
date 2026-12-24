import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { hidingSigns, noteProblems, placeProblems, qaProblems } from '../../root-cause/check.mjs'
import { project } from './factory.testkit.mjs'

const NOTE = {
  Symptom: 'The total is wrong.', Reproduce: '`node check.mjs`', Seen: '`expected 3, got 1`', Cause: '`sum.mjs:1` returns the first number only.',
  Proof: 'If the sum stops early, then sum(1, 2) gives 1. I saw 1.', 'Ruled out': 'Wrong input, because a log shows 1 and 2.',
  Fix: 'cause: the sum adds both numbers.', 'Same fault': 'Searched for "return a". No other place.', Damage: 'none: nothing is saved.', Guards: 'none', Test: '`tests/sum.test.mjs`',
}
const note = (changes = {}) => `# Cause: wrong total\n\n${Object.entries({ ...NOTE, ...changes }).filter(([, v]) => v !== null).map(([k, v]) => `**${k}:** ${v}`).join('\n')}\n`
const signs = (path, ...lines) => hidingSigns(lines.map((text, i) => ({ path, line: i + 1, text }))).map((s) => `${s.line} ${s.what}`)

const BROKEN = 'export const sum = (a, b) => a\n'
const FIXED = 'export const sum = (a, b) => a + b\n'
const CATCHES = "import { sum } from '../sum.mjs'\nif (sum(1, 2) !== 3) { console.log('expected 3, got', sum(1, 2)); process.exit(1) }\n"
const MISSES = "import { sum } from '../sum.mjs'\nif (sum(1, 0) !== 1) process.exit(1)\n"

// A project with a bug, one "fix" ticket for it, and checks that run each test file.
function buggy(t, settings = {}) {
  const p = project(t, { start: false })
  writeFileSync(join(p.dir, 'sum.mjs'), BROKEN)
  mkdirSync(join(p.dir, 'tests'))
  writeFileSync(join(p.dir, 'tests', 'old.test.mjs'), '')
  writeFileSync(join(p.dir, 'check.mjs'), "import { readdirSync } from 'node:fs'\nfor (const f of readdirSync('tests')) await import(`./tests/${f}`)\n")
  p.git(p.dir, 'add', '.')
  p.git(p.dir, 'commit', '-qm', 'app')
  p.start(settings)
  writeFileSync(p.files('tickets', 'a.md'), '# a\n\n- [ ] It works.\n')
  p.ok('plan', p.json('plan.json', [{ id: 'a', title: 'The total is correct', kind: 'fix', blockedBy: [] }]))
  p.write = (files) => {
    for (const [file, text] of Object.entries(files)) writeFileSync(join(p.tree('a'), file), text)
    p.git(p.tree('a'), 'add', '.')
    p.git(p.tree('a'), 'commit', '-qm', 'Correct the total')
  }
  p.note = (changes, n = 1) => writeFileSync(p.files('evidence', `cause-a-try${n}.md`), note(changes))
  assert.match(p.ok('take', 'a', '--builder', 'bob'), /Cause note, before the fix: .*cause-a-try1\.md/)
  return p
}

test('a complete note passes, and a guess, a gap or a missing place does not', () => {
  assert.deepEqual(noteProblems(note()), [])
  const bad = (changes) => noteProblems(note(changes)).join('\n')
  assert.match(bad({ Cause: '`sum.mjs:1` is probably wrong.' }), /"probably", so the cause is not proven/)
  assert.match(bad({ Cause: 'The sum is wrong.' }), /names no place/)
  assert.match(bad({ Proof: null }), /"\*\*Proof:\*\*" is missing/)
  assert.match(bad({ Seen: '<the lines of the output>' }), /text of the template/)
  assert.match(bad({ 'Ruled out': 'none' }), /Write "none:" and the reason/)
  assert.match(bad({ Fix: 'It adds both.' }), /must start with "cause:" or "workaround:"/)
  assert.match(bad({ Cause: 'outside: Safari 17 returns null.' }), /so the fix is a "workaround:"/)
  assert.deepEqual(noteProblems(note({ Cause: 'outside: Safari 17 returns null.', Fix: 'workaround: ask again.' })), [])
})

test('a note must name a line and a test that exist, and a proof must be a prediction', () => {
  assert.match(noteProblems(note({ Proof: 'It works now.' })).join(), /has no prediction/)
  assert.match(noteProblems(note({ Cause: '`sum.mjs:1` I believe it, but this is unproven.' })).join(), /not proven/)
  const bad = (changes) => placeProblems(note(changes), (f) => (f === 'sum.mjs' ? 3 : null), (f) => f === 'tests/sum.test.mjs').join('\n')
  assert.equal(bad({}), '')
  assert.equal(bad({ Test: 'none: no test can see it.', Cause: 'outside: Safari 17.' }), '')
  assert.equal(bad({ Cause: '`sum.mjs:1:5` returns early.' }), '')
  assert.match(bad({ Cause: '`nothing.mjs:9` is wrong.' }), /does not exist/)
  assert.match(bad({ Cause: '`sum.mjs:9999` is wrong.' }), /line 9999 of sum\.mjs, which has 3 lines/)
  assert.match(bad({ Test: '`tests/none.test.mjs`' }), /names no file that exists/)
})

test('the note script reads the project, also for a line that the fix deleted, and sees new files', (t) => {
  const p = project(t, { start: false })
  writeFileSync(join(p.dir, 'check.mjs'), '')
  writeFileSync(join(p.dir, 'x.test.mjs'), 'await sleep(5)\n')
  writeFileSync(join(p.dir, 'note.md'), note({ Cause: '`check.mjs:2` stops early.', Test: '`x.test.mjs`' }))
  const run = () => spawnSync(process.execPath, [fileURLToPath(new URL('../../root-cause/check.mjs', import.meta.url)), 'note.md', 'main'], { cwd: p.dir, encoding: 'utf8' })
  assert.equal(run().stdout.trim(), 'x.test.mjs:1 adds a delay. Remove it, or name the file in "Guards" with the correct state that it handles')
  writeFileSync(join(p.dir, 'x.test.mjs'), 'run()\n')
  assert.equal(run().status, 0)
})

test('changes that can hide a symptom are found, and normal code is not', () => {
  assert.deepEqual(signs('a.js', 'try { run() } catch (e) {', '}', 'load().catch(() => {})', 'await sleep(500)', 'const maxRetries = 3', 'timeout: 9000,'), ['1 an empty catch', '3 an empty catch', '4 a delay', '5 a retry', '6 a time limit'])
  assert.deepEqual(signs('a.py', 'try:', '    run()', 'except Exception:', '    pass'), ['3 an empty except'])
  assert.deepEqual(signs('ci.sh', 'npm test || true'), ['1 a failed command that counts as passed'])
  assert.deepEqual(signs('a.js', 'try { run() } catch (e) { report(e) }', 'const sleepy = asleep', 'if (a || trueValue) go()'), [])
  assert.deepEqual(signs('notes.md', 'sleep(1)'), [])
})

test('a qa report says for each ticket if its cause is proven', () => {
  const report = (...rows) => `# QA\n\n## Causes\n| Ticket | Status | Cause | Proof |\n|---|---|---|---|\n${rows.join('\n')}\n\n## Not tested\nNone.\n`
  assert.deepEqual(qaProblems(report('| 1 | proven | `a.js:4` drops the error | A log shows the error at line 4 |', '| 2 | not proven | | Read the source of the cart |')), [])
  assert.equal(qaProblems(report('| 1 | proven | the cart | It is probably the cart |', '| 2 | not proven | | |', '| 3 | likely | | x |')).length, 4)
  assert.deepEqual(qaProblems('# QA\n\n## Causes\nNo ticket.\n\n## Not tested\nNone.\n'), [])
  assert.equal(qaProblems('# QA\n\n## Causes\n\n## Not tested\nNone.\n').length, 1)
})

test('a fix needs a note, a test that fails on the old code, and a cause check by another agent', (t) => {
  const p = buggy(t)
  p.write({ 'sum.mjs': FIXED, 'tests/sum.test.mjs': CATCHES })
  p.no(/needs a cause note, because it is a bug/, 'built', 'a')
  p.note({ Cause: '`other.mjs:1` is wrong.', Test: '`tests/none.test.mjs`' })
  p.no(/names other\.mjs, which is not in the project[^]*"Test" must name a test file/, 'built', 'a')
  assert.match(p.ok('status'), /a +building +failed tries 0/)
  p.note()
  p.ok('built', 'a')
  assert.match(p.ok('test', 'a'), /The new tests fail on the old code/)
  assert.match(readFileSync(p.files('logs', 'a-try1-old-code.log'), 'utf8'), /expected 3, got 1/)
  assert.equal(existsSync(p.tree('a-before')), false)
  p.ok('check', 'a', '--by', 'carol', '--pass', '--evidence', 'seen')
  p.no(/still needs: cause/, 'merge', 'a')
  p.no(/cannot check it/, 'check', 'a', '--by', 'bob', '--kind', 'cause', '--pass', '--evidence', 'x')
  p.ok('check', 'a', '--by', 'carol', '--kind', 'cause', '--pass', '--evidence', 'ran the reproduction')
  p.ok('merge', 'a')
  p.summary()
  assert.match(readFileSync(p.files('report.md'), 'utf8'), /## Causes\n\n- \*\*a\*\*: `sum\.mjs:1`/)
})

test('a test that also passes on the old code costs a try, and the next try needs its own note', (t) => {
  const p = buggy(t)
  p.write({ 'sum.mjs': FIXED, 'tests/sum.test.mjs': MISSES })
  p.note()
  p.ok('built', 'a')
  assert.match(p.ok('test', 'a'), /try 1 of 3 failed/)
  assert.match(p.ok('take', 'a', '--builder', 'bob'), /also pass on the old code[^]*cause-a-try2\.md/)
  p.write({ 'tests/sum.test.mjs': CATCHES })
  p.no(/needs a cause note, because its last try failed/, 'built', 'a')
  p.note({}, 2)
  p.ok('built', 'a')
  assert.match(p.ok('test', 'a'), /fail on the old code/)
})

test('a workaround and a hidden guard stop until they are in the open', (t) => {
  const p = buggy(t)
  p.write({ 'sum.mjs': `${FIXED}try { sum() } catch {}\n`, 'tests/sum.test.mjs': CATCHES })
  p.note({ Fix: 'workaround: it skips the bad row. The real fix is in the importer.' })
  p.no(/sum\.mjs:2 adds an empty catch/, 'built', 'a')
  p.note({ Fix: 'workaround: it skips the bad row. The real fix is in the importer.', Guards: '`sum.mjs`: a call with no input is correct.' })
  p.no(/is a workaround[^]*allow a workaround/, 'built', 'a')
  p.ok('allow', 'a', 'workaround', '--answer', 'fine for now')
  assert.match(p.ok('built', 'a'), /Tell the checker[^]*an empty catch/)
  p.summary()
  assert.match(readFileSync(p.files('report.md'), 'utf8'), /WORKAROUND, the cause stays[^]*You allowed `workaround` in a: "fine for now"/)
})

test('a feature needs a cause note only after a failed try, and "block" stops each workaround', (t) => {
  const p = project(t, { guard: { workarounds: 'block' } })
  p.plan(['a'])
  p.build('a', 'bad')
  p.ok('test', 'a')
  p.ok('take', 'a', '--builder', 'bob')
  p.git(p.tree('a'), 'rm', '-q', 'bad')
  p.git(p.tree('a'), 'commit', '-qm', 'Remove the bad file')
  p.no(/its last try failed: "node check\.mjs" ended with 3/, 'built', 'a')
  const text = { Cause: '`check.mjs:2` finds the file "bad".', Fix: 'workaround: no file.' }
  writeFileSync(p.files('evidence', 'cause-a-try2.md'), note(text))
  p.no(/The settings do not allow one/, 'built', 'a')
  writeFileSync(p.files('evidence', 'cause-a-try2.md'), note({ ...text, Fix: 'cause: the file is gone.' }))
  p.ok('built', 'a')
})

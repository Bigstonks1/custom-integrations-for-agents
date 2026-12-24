import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { commentProblems } from '../../comment-rules/check.mjs'
import { steProblems } from '../../ste-writing/check.mjs'
import { project } from './factory.testkit.mjs'
import { samePr } from '../scripts/writing.mjs'

const words = (n) => `${Array(n).fill('word').join(' ')}.`
const ste = (text) => steProblems(text).errors.map((e) => e.what).join('\n')
const comments = (path, ...lines) => commentProblems([`+++ b/${path}`, `@@ -0,0 +1,${lines.length} @@`, ...lines.map((l) => `+${l}`)].join('\n')).errors.map((e) => e.what)
const PR = '# Add search to the notes list\n\n## What changed\nA user finds a note.\n\n## Why\nThe list is long.\n\n## How to try it\nRun `npm start`.\n\n## Proof\nAll tests pass.\n\n## Risks\nNone.\n'

function commit(p, id, file, text, message) {
  writeFileSync(join(p.tree(id), file), text)
  p.git(p.tree(id), 'add', '.')
  p.git(p.tree(id), 'commit', '-q', '-m', message)
}

test('STE limits: 25 words in a sentence, 20 in a step, 6 sentences in a paragraph', () => {
  assert.equal(ste(words(25)), '')
  assert.match(ste(words(26)), /26 words/)
  assert.equal(ste(`1. ${words(20)}`), '')
  assert.match(ste(`1. ${words(21)}`), /limit is 20/)
  assert.equal(ste(Array(6).fill('It works.').join(' ')), '')
  assert.match(ste(Array(7).fill('It works.').join(' ')), /7 sentences/)
  assert.match(ste('You should run it.'), /"should"/)
})

test('STE does not check code, quotes, links or front matter', () => {
  assert.equal(ste(`---\ndescription: You should ${words(40)}\n---\n\`\`\`\nyou should ${words(40)}\n\`\`\`\nThe user said "you should ${words(40)}" about \`should\`.`), '')
})

test('comments with history, dead code or an ownerless TODO are found, and other text is not', () => {
  assert.equal(comments('a.js', '// TODO: later', '// const x = 1', 'run() // fixed a bug in the parser', '// @ts-ignore').length, 4)
  assert.equal(comments('a.py', '# TODO later', 'x = 1  # used to be 2').length, 2)
  assert.deepEqual(comments('a.js', '// TODO(#12): later', "const u = 'http://x/#TODO' ", "const s = '// const x = 1'", '// Safari returns null here, so the caller must check.', ' * run(1);', '// return early when the list is empty'), [])
  assert.deepEqual(comments('notes.txt', '// TODO: later'), [])
})

test('a noqa is accepted only when each code is about style', () => {
  const found = (line) => comments('a.py', line).length
  for (const ok of ['x = 1  # noqa: E501', 'import a  # noqa: I001, E501']) assert.equal(found(ok), 0, ok)
  for (const bad of ['x = 1  # noqa', 'x = 1  # noqa: F401', 'x = 1  # noqa: E501, F821', 'x = 1  # noqa E501', 'x == None  # noqa: E711']) assert.equal(found(bad), 1, bad)
})

test('a plan with text that breaks STE is refused, or only counted with "warn"', (t) => {
  const p = project(t, { writing: 'block' })
  writeFileSync(p.files('spec.md'), 'The app should find notes.')
  assert.match(p.plan(['a']).text, /writing rules stop this[^]*spec\.md:1: "should"/)
  assert.match(p.ok('status'), /Tickets:\n {2}none/)
  const q = project(t, { writing: 'warn' })
  writeFileSync(q.files('spec.md'), 'The app should find notes.')
  assert.match(q.plan(['a']).text, /WARNING[^]*spec\.md:1/)
  q.deliver('a', 'a.txt')
  q.summary()
  assert.match(readFileSync(q.files('report.md'), 'utf8'), /## Writing rules[^]*\*\*warn\*\*[^]*spec\.md:1/)
})

test('a commit message, comment or README line that breaks a rule stops the ticket without a failed try', (t) => {
  const p = project(t, { writing: 'block' })
  p.plan(['a'])
  p.ok('take', 'a', '--builder', 'bob')
  commit(p, 'a', 'a.js', '// TODO: later\n', 'wip')
  commit(p, 'a', 'README.md', '# Notes\n\nYou should run it.\n', 'Describe how to start the app')
  p.no(/"wip" does not say what changed[^]*a\.js:1: a TODO[^]*README\.md:3: "should"/, 'built', 'a')
  assert.match(p.ok('status'), /a +building +failed tries 0/)
  p.git(p.tree('a'), 'reset', '-q', '--soft', 'factory/r1')
  writeFileSync(join(p.tree('a'), 'README.md'), '# Notes\n\nRun it.\n')
  commit(p, 'a', 'a.js', 'run()\n', 'Add the notes list\n\nCo-Authored-By: A B <a@example.com>')
  const own = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/writing.mjs', import.meta.url)), 'factory/r1'], { cwd: p.tree('a'), encoding: 'utf8' })
  assert.equal(own.status, 0, own.stdout + own.stderr)
  p.ok('built', 'a')
})

test('a pull request needs its sections, names each ticket that is not done, and keeps its text', (t) => {
  const p = project(t, { writing: 'block', end: 'pull-request' })
  p.git(p.dir, 'remote', 'add', 'origin', 'https://example.invalid/x.git')
  p.plan(['a'], ['b'])
  p.ok('take', 'a', '--builder', 'bob')
  commit(p, 'a', 'a.txt', 'a', 'Add the notes list')
  p.ok('built', 'a')
  p.ok('test', 'a')
  p.ok('check', 'a', '--by', 'carol', '--pass', '--evidence', 'seen')
  p.ok('merge', 'a')
  p.ok('park', 'b', '--reason', 'needs a key')
  p.summary()
  p.no(/Write .*pr\.md/, 'gate')
  writeFileSync(p.files('pr.md'), PR.replace('## Proof', '## Notes'))
  p.no(/no section "proof"[^]*ticket b, which is not done/, 'gate')
  writeFileSync(p.files('pr.md'), PR.replace('None.', 'Ticket b is not done.'))
  assert.match(p.ok('gate'), /DRAFT[^]*pr\.md as the title/)
})

test('the template of the project replaces the default sections', (t) => {
  const p = project(t, { start: false })
  mkdirSync(join(p.dir, '.github'))
  writeFileSync(join(p.dir, '.github', 'PULL_REQUEST_TEMPLATE.md'), '<!-- ## Hidden -->\n## Summary\n\n## Test plan\n')
  p.git(p.dir, 'remote', 'add', 'origin', 'https://example.invalid/x.git')
  p.git(p.dir, 'add', '.')
  p.git(p.dir, 'commit', '-qm', 'template')
  p.start({ writing: 'warn', end: 'pull-request' })
  p.plan(['a'])
  p.deliver('a', 'a.txt')
  p.summary()
  p.ok('settings', 'save', p.json('s.json', { ...JSON.parse(readFileSync(join(p.dir, '.factory', 'settings.json'), 'utf8')), writing: 'block' }))
  p.ok('settings', 'apply', '--confirm', p.ok('settings').match(/--confirm (\w+)/)[1])
  writeFileSync(p.files('pr.md'), PR)
  p.no(/no section "summary"[^]*no section "test plan"/, 'gate')
})

test('with "warn", the gate lets a poor pull request text through, and the final report names it', (t) => {
  const p = project(t, { writing: 'warn', end: 'pull-request' })
  p.git(p.dir, 'remote', 'add', 'origin', 'https://example.invalid/x.git')
  p.plan(['a'])
  p.deliver('a', 'a.txt')
  p.summary()
  writeFileSync(p.files('pr.md'), '# Add search to the notes list\n\nAll done.\n')
  assert.match(p.ok('gate'), /may be delivered[^]*WARNING[^]*no section/)
  assert.match(readFileSync(p.files('run.json'), 'utf8'), /no section/)
})

test('a live pull request must have the checked text, and a bot can add to it', () => {
  const body = PR.split('\n').slice(1).join('\r\n')
  assert.equal(samePr({ title: 'Add search to the notes list', body: `${body}\n\nAdded by a bot` }, PR), true)
  assert.equal(samePr({ title: 'Add search', body }, PR), false)
  assert.equal(samePr({ title: 'Add search to the notes list', body: 'All done' }, PR), false)
})

test('grilling with docs is done only when correct terms are committed on the run branch', (t) => {
  const p = project(t, { writing: 'block', stages: { grilling: 'docs' } })
  const done = ['stage', 'grilling', '--result', 'pass', '--evidence', 'spec.md']
  p.no(/Write .*spec\.md/, ...done)
  writeFileSync(p.files('spec.md'), 'The app finds notes.')
  p.no(/no GLOSSARY\.md/, ...done)
  writeFileSync(join(p.tree('run'), 'GLOSSARY.md'), '# Glossary\n\nA note should have text.\n')
  p.no(/Commit the glossary/, ...done)
  p.git(p.tree('run'), 'add', '.')
  p.git(p.tree('run'), 'commit', '-qm', 'Add the glossary')
  p.no(/GLOSSARY\.md:3: "should"/, ...done)
  writeFileSync(join(p.tree('run'), 'GLOSSARY.md'), '# Glossary\n\nA note has text.\n')
  p.git(p.tree('run'), 'commit', '-qam', 'Correct the glossary')
  p.ok(...done)
})

test('the plan shows a map of the tickets, and the report needs a map of what was built', (t) => {
  const p = project(t, { diagrams: 'text' })
  assert.match(p.plan(['a'], ['b', 'a'], ['c', 'a']).text, /Round 1\n {2}\[a\][^]*Round 2 \(can run at the same time\)\n {2}\[b\] Title b\n {6}<--needs-- \[a\]/)
  writeFileSync(p.files('summary.md'), 'What was built.')
  p.no(/map\.md/, 'report')
  writeFileSync(p.files('map.md'), 'The map.')
  p.ok('report')
  assert.match(readFileSync(p.files('report.md'), 'utf8'), /## Map of what was built[^]*The map\.[^]*## Map of the tickets/)
  const q = project(t, { diagrams: 'mermaid' })
  assert.match(q.plan(['a'], ['b', 'a']).text, /```mermaid\nflowchart LR[^]*t1 -->\|blocks\| t2/)
})

test('text that sounds generated is an error, and normal text with the same signs is not', () => {
  const wrong = ['The list \u2014 a new one \u2014 is fast.', 'It works\u2014fast.', 'It is worth noting that it works.', 'It is not just a list, but a tool.', 'This step is crucial.', 'The page serves as a guide.', 'Let me know if it fails.']
  for (const text of wrong) assert.notEqual(ste(text), '', text)
  const correct = ['Use 3\u20135 items.', 'Run `a \u2014 b`.', 'He said "it is crucial".', 'The well-known list - see below.', 'It does not only read. It also writes.', '| \u2014 | none |']
  for (const text of correct) assert.equal(ste(text), '', text)
  assert.match(steProblems('It saves the file, ensuring speed.').hints[0].what, /can add no fact/)
})

test('the comment script finds history, reads new files, and does not blame a branch for old lines', (t) => {
  const found = (text) => commentProblems(`+++ b/a.js\n@@ -0,0 +1,1 @@\n+// ${text}`).errors.length
  for (const text of ["Fixed in #41 after Dana's review: we used to replace the object here", 'it used to sort', 'v1 broke this', 'changed from a map to a list']) assert.equal(found(text), 1, text)
  for (const text of ['The key is used to replace the row', 'A fixed width', 'Used to sort the rows']) assert.equal(found(text), 0, text)
  const p = project(t, { start: false })
  const run = () => spawnSync(process.execPath, [fileURLToPath(new URL('../../comment-rules/check.mjs', import.meta.url)), 'main'], { cwd: p.dir, encoding: 'utf8' })
  const save = (file, text, message) => { writeFileSync(join(p.dir, file), text); p.git(p.dir, 'add', '.'); p.git(p.dir, 'commit', '-qm', message) }
  save('old.js', '// TODO: old\n', 'old')
  p.git(p.dir, 'checkout', '-qb', 'mine')
  save('mine.js', 'run()\n', 'mine')
  p.git(p.dir, 'checkout', '-q', 'main')
  save('old.js', 'run()\n', 'clean')
  p.git(p.dir, 'checkout', '-q', 'mine')
  assert.equal(run().status, 0, run().stdout)
  writeFileSync(join(p.dir, 'new file.js'), 'run()\n// TODO: new\n')
  assert.match(run().stdout, /^new file\.js:2: a TODO/)
})

test('each check script explains itself, and a pass is not silent', (t) => {
  const p = project(t, { start: false })
  const run = (script, ...args) => spawnSync(process.execPath, [fileURLToPath(new URL(script, import.meta.url)), ...args], { cwd: p.dir, encoding: 'utf8' })
  for (const script of ['../../comment-rules/check.mjs', '../../craft-research/check.mjs', '../../root-cause/check.mjs', '../../ste-writing/check.mjs', '../scripts/writing.mjs']) {
    const help = run(script, '--help')
    assert.equal(help.status, 2, script)
    assert.match(help.stderr, /^Use: node /, script)
  }
  assert.match(run('../../comment-rules/check.mjs', 'main').stdout, /No comment rule is broken/)
})

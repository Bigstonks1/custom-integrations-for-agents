// Run with: node --test custom-skills/ab-test/scorecard.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const SCRIPT = fileURLToPath(new URL('./scorecard.mjs', import.meta.url))
const D = 'ab-test/list'
const CRITERIA = [{ id: 'speed', what: 'Few steps to add a note', weight: 3 }, { id: 'clear', what: 'A new user finds search' }, { id: 'fit', what: 'Uses the parts that the app has' }]
const scores = (speed, clear, fit) => ({ speed: { score: speed, evidence: 's' }, clear: { score: clear, evidence: 'c' }, fit: { score: fit, evidence: 'f | x' } })

function setup(t, until = 'versions') {
  const dir = mkdtempSync(join(tmpdir(), 'ab test '))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }))
  const w = {
    dir,
    run: (...args) => { const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, encoding: 'utf8' }); return { ok: r.status === 0, text: r.stdout + r.stderr } },
    ok(...args) { const r = w.run(...args); assert.ok(r.ok, `${args.join(' ')}\n${r.text}`); return r.text },
    no(pattern, ...args) { const r = w.run(...args); assert.ok(!r.ok, `${args.join(' ')} was accepted\n${r.text}`); assert.match(r.text, pattern) },
    json(name, value) { writeFileSync(join(dir, name), JSON.stringify(value)); return name },
    direct: () => w.ok('direction', D, '--reference', 'https://example.com', '--direction', 'dense', '--by', 'user'),
    version(id, structure = `layout ${id}`) {
      mkdirSync(join(dir, D, id), { recursive: true })
      writeFileSync(join(dir, D, id, 'my page.html'), '<p>x</p>')
      return w.run('version', D, id, '--name', `Name ${id}`, '--structure', structure, '--open', `${id}/my page.html`)
    },
    score: (id, ...n) => w.ok('score', D, id, w.json('score.json', scores(...n)), '--by', 'judge'),
  }
  w.ok('new', D, '--kind', 'ui', '--question', 'How does the list look?</script>')
  if (until === 'new') return w
  w.direct()
  w.ok('criteria', D, w.json('c.json', CRITERIA))
  if (until === 'criteria') return w
  assert.ok(w.version('A').ok && w.version('B').ok)
  return w
}

test('versions wait for the direction and the criteria, and then the criteria are fixed', (t) => {
  const w = setup(t, 'new')
  w.no(/not picked a direction/, 'criteria', D, w.json('c.json', CRITERIA))
  w.no(/An agent does not pick/, 'direction', D, '--reference', 'x', '--direction', 'y', '--by', 'agent')
  w.direct()
  assert.match(w.version('A').text, /Fix the criteria before a version exists/)
  w.ok('criteria', D, 'c.json')
  assert.ok(w.version('A').ok)
  w.no(/cannot change after a version exists/, 'criteria', D, 'c.json')
})

test('a version with the same structure as another is refused', (t) => {
  const w = setup(t, 'criteria')
  assert.ok(w.version('A', 'Sidebar, then editor').ok)
  assert.match(w.version('B', 'sidebar then editor!').text, /same structure/)
  assert.ok(w.version('B', 'One full-width search box').ok)
})

test('each score needs every criterion with evidence', (t) => {
  const w = setup(t)
  w.no(/"evidence" to "fit"/, 'score', D, 'A', w.json('s.json', { ...scores(3, 3, 3), fit: { score: 3 } }), '--by', 'judge')
  w.no(/not criteria of this test: beauty/, 'score', D, 'A', w.json('s.json', { ...scores(3, 3, 3), beauty: { score: 5, evidence: 'x' } }), '--by', 'judge')
  w.score('A', 3, 3, 3)
  w.no(/Score these versions first: B/, 'table', D)
  w.no(/Score these versions first: B/, 'pick', D, '--base', 'A', '--by', 'user', '--answer', 'A')
})

test('the weights decide the recommendation, and an equal total is not hidden', (t) => {
  const w = setup(t)
  w.score('A', 2, 5, 5)
  w.score('B', 5, 2, 3)
  assert.match(w.ok('table', D), /\| 3: f \\\| x \|[^]*\*\*4\*\* \| \*\*3\.2\*\*[^]*Recommended: B/)
  w.score('A', 5, 2, 3)
  assert.match(w.ok('table', D), /have the same total/)
})

test('the user picks a mix, and a build needs the pick', (t) => {
  const w = setup(t)
  w.score('A', 3, 3, 3)
  w.score('B', 4, 4, 4)
  w.no(/no picked version/, 'build', D, '--versions', 'B', '--by', 'user')
  w.no(/is from the base/, 'pick', D, '--base', 'A', '--mix', 'A: header', '--by', 'user', '--answer', 'x')
  w.ok('pick', D, '--base', 'A', '--mix', 'B: the search box', '--by', 'user', '--answer', 'A with the search of B')
  w.no(/must have the picked version A/, 'build', D, '--versions', 'B', '--by', 'user')
  w.ok('build', D, '--versions', 'A', '--by', 'user')
  assert.match(w.ok('status', D), /Pick \(user\): A \+ the search box of B[^]*Build A properly/)
})

test('the page lists each version, and text from the test cannot break it', (t) => {
  const w = setup(t)
  w.ok('page', D)
  const html = readFileSync(join(w.dir, D, 'index.html'), 'utf8')
  assert.match(html, /"src":"A\/my%20page\.html"/)
  assert.equal(html.match(/<\/script>/g).length, 1)
  assert.equal(readFileSync(join(w.dir, D, '.gitignore'), 'utf8'), '*\n')
})

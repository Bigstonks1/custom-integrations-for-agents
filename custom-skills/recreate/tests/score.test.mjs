import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { colourScore, faceLike, gridOf, layoutScore, motionScore, typeScore, weakPlaces } from '../score.mjs'

const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'score.mjs')
const line = (x, y, w, h) => ({ lines: [[x, y, w, h]] })
const words = (size, weight, chars = 100) => ({ size, weight, line: 1.2, spacing: 0, upper: false, chars, sample: 'x' })

test('one extra gap does not make all rows below it wrong', () => {
  const rows = [0, 200, 400, 600, 800].map((y, i) => line(100 + i * 100, y, 400, 40))
  const a = gridOf({ width: 1440, height: 1000, media: [], text: rows })
  const b = gridOf({ width: 1440, height: 1080, media: [], text: rows.map((t, i) => (i ? line(t.lines[0][0], t.lines[0][1] + 80, 400, 40) : t)) })
  assert.ok(layoutScore(a, b).score > 0.95)
})

test('a missing picture lowers the layout, and its place is named', () => {
  const map = { width: 1440, height: 1200, text: [line(0, 0, 1440, 40)], media: [{ x: 0, y: 400, w: 1440, h: 400 }] }
  const grid = gridOf(map)
  const { score, rows } = layoutScore(grid, gridOf({ ...map, media: [] }))
  assert.ok(score < 0.8)
  assert.deepEqual(weakPlaces(rows, grid).map(({ from, to, has }) => [from, to, has]), [[400, 800, 'a picture']])
})

test('type: the same styles give 1, and a wrong headline is the worst difference', () => {
  const a = [words(96, 500, 20), words(16, 400, 800)]
  assert.equal(typeScore(a, a).score, 1)
  const { score, worst } = typeScore(a, [words(48, 700, 20), words(16, 400, 800)])
  assert.ok(score < 0.85)
  assert.equal(worst[0].s.size, 96)
})

test('type: a font with other letters lowers the score, and a near one lowers it less', () => {
  const page = (face) => [{ ...words(16, 400, 800), stack: face, face }]
  const [source, near, other] = ['99990000', '99900000', '00009999']
  assert.equal(faceLike(source, source), 1)
  const score = (face) => typeScore(page(source), page(face)).score
  assert.ok(score(near) > score(other) && score(other) <= 0.75, `near ${score(near)}, other ${score(other)}`)
  assert.equal(typeScore(page(source), page(other)).worst.length, 1)
})

test('colour: a missing accent is named', () => {
  const a = [{ share: 0.9, c: [255, 255, 255] }, { share: 0.1, c: [255, 0, 0] }]
  assert.equal(colourScore(a, a).score, 1)
  assert.deepEqual(colourScore(a, [{ share: 1, c: [255, 255, 255] }]).missing, [{ c: [255, 0, 0], share: 0.1 }])
})

test('motion: the same moves give 1, and a build with none gives little', () => {
  const m = { moves: [{ phase: 'load', what: 'h1', props: ['opacity'], duration: 600, easing: 'ease-out', count: 1 }], hover: { found: [{ changes: [{ prop: 'color' }] }] } }
  assert.equal(motionScore(m, m).score, 1)
  const none = motionScore(m, { moves: [], hover: null })
  assert.deepEqual([none.score, none.missing.length, none.hover], [0, 1, ['color']])
})

const PAGE = (size, accent, extra = '') => `<!doctype html><title>P</title><style>body{margin:0;font:18px/1.5 sans-serif;color:#111;background:#fff}h1{font-size:${size}px;line-height:1;margin:80px 60px;font-weight:600}p{margin:40px 60px;width:560px}.band{height:300px;background:${accent}}${extra}</style><h1>A large headline</h1><p>${'Some body text here. '.repeat(20)}</p><div class="band"></div><p>${'More words below it. '.repeat(20)}</p><div style="height:500px"></div>`
const dir = mkdtempSync(join(tmpdir(), 'score-test-'))
writeFileSync(join(dir, 'a.html'), PAGE(96, '#2040ff'))
writeFileSync(join(dir, 'b.html'), PAGE(48, '#ff8000', '.band{height:80px}'))
writeFileSync(join(dir, 'c.html'), '<!doctype html><style>body{margin:0;background:#0a0a0a;color:#8f8;font:700 13px/1 monospace}div{columns:4;padding:10px}</style><div>' + 'console output line '.repeat(300) + '</div>')
// Its last part is dark until it is fully in view
writeFileSync(join(dir, 'late.html'), '<!doctype html><style>body{margin:0}div{height:2500px}footer{height:1000px;background:#000}</style><div></div><footer><p>Words at the end</p></footer><script>addEventListener("scroll", () => { document.querySelector("footer").style.background = scrollY + innerHeight >= 3480 ? "#ff0000" : "#000" })</script>')
writeFileSync(join(dir, 'red.html'), '<!doctype html><style>body{margin:0}footer{height:1000px;background:#f00}</style><footer><p>Words at the end</p></footer>')
writeFileSync(join(dir, 'font.html'), PAGE(96, '#2040ff', 'body{font-family:monospace}'))
const from = (source, build, out, ...flags) => new Promise((done) => {
  const child = spawn(process.execPath, [script, pathToFileURL(join(dir, source)).href, join(dir, build), join(dir, out), ...flags])
  let stderr = ''
  child.stdout.resume()
  child.stderr.on('data', (d) => (stderr += d))
  child.on('close', (status) => done({ status, stderr, ...(status ? {} : JSON.parse(readFileSync(join(dir, out, 'score.json'), 'utf8'))) }))
})
const run = (build, out, ...flags) => from('a.html', build, out, ...flags)
const started = { font: run('font.html', 'font', '--sizes', '1440'), same: run('a.html', 'same', '--same-content'), near: run('b.html', 'near', '--sizes', '1440'), far: run('c.html', 'far', '--sizes', '1440'), part: run('b.html', 'part', '--sizes', '1440', '--source-part', '.none'), late: from('late.html', 'red.html', 'late', '--sizes', '1440', '--source-part', 'footer', '--build-part', 'footer') }

test('a page gets 100 against itself, less against a changed copy, and little against a different page', async (t) => {
  const [same, near, far] = await Promise.all([started.same, started.near, started.far])
  if (/No Chrome, Chromium/.test(same.stderr)) return t.skip('no Chromium on this machine')
  assert.equal(same.status, 0, same.stderr)
  assert.deepEqual([same.score, same.differences], [100, []])
  assert.ok(near.score < 90 && near.score > far.score + 15, `near ${near.score}, far ${far.score}`)
  assert.ok(far.score < 40, `far ${far.score}`)
  assert.ok(near.differences.some((d) => /96px, weight 600/.test(d)), near.differences.join('\n'))
  assert.ok(near.differences.some((d) => /colour ≈#[12].[34].f. covers \d+%/.test(d)), near.differences.join('\n'))
})

test('a build in a different font is not a match, and the font is named', async (t) => {
  const r = await started.font
  if (/No Chrome, Chromium/.test(r.stderr)) return t.skip('no Chromium on this machine')
  assert.equal(r.status, 0, r.stderr)
  assert.ok(r.parts.type < 80, `type ${r.parts.type}`)
  assert.ok(r.differences.some((d) => /sans-serif in the source, monospace in the build/.test(d)), r.differences.join('\n'))
})

test('a part is measured as it looks when it is in view', async (t) => {
  const r = await started.late
  if (/No Chrome, Chromium/.test(r.stderr)) return t.skip('no Chromium on this machine')
  assert.equal(r.status, 0, r.stderr)
  assert.ok(r.parts.colour > 95, r.differences.join('\n'))
})

test('a part that is not on the page stops the score', async (t) => {
  const r = await started.part
  if (/No Chrome, Chromium/.test(r.stderr)) return t.skip('no Chromium on this machine')
  assert.equal(r.status, 1)
  assert.match(r.stderr, /Nothing on .* fits \.none/)
})

test.after(() => rmSync(dir, { recursive: true, force: true }))

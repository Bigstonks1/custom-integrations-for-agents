import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { evaluate, go, sleep, withPage } from '../measure.mjs'
import { curveName, groupMoves, movesFrom, pickFrames, pictureMoves } from '../motion.mjs'

const measure = join(dirname(fileURLToPath(import.meta.url)), '..', 'measure.mjs')
const curve = (f) => Array.from({ length: 41 }, (_, i) => [i / 40, f(i / 40)])

test('curveName names the common easing shapes', () => {
  assert.equal(curveName(curve((t) => t)), 'about linear')
  assert.equal(curveName(curve((t) => 1 - (1 - t) ** 2)), 'ease-out')
  assert.equal(curveName(curve((t) => 1 - (1 - t) ** 5)), 'strong ease-out')
  assert.equal(curveName(curve((t) => t ** 3)), 'ease-in')
  assert.equal(curveName(curve((t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2))), 'ease-in-out')
  assert.equal(curveName(curve((t) => t + 0.5 * Math.sin(Math.PI * t))), 'overshoots, then settles')
})

test('movesFrom splits two moves with a pause between them', () => {
  const rows = [...Array(11).keys()].map((i) => [i * 50, `translateX(${i * 10}px)`, 'load'])
  const later = rows.map(([t, , p], i) => [t + 2000, `translateX(${100 - i * 10}px)`, p])
  const moves = movesFrom({ what: 'div', prop: 'transform', rows: [...rows, ...later] })
  assert.deepEqual(moves.map((m) => [m.at, m.duration, m.easing]), [[0, 500, 'about linear'], [2000, 500, 'about linear']])
})

test('groupMoves joins the same move on many elements and finds the stagger', () => {
  const one = (at, prop) => ({ phase: 'load', at, what: 'li.row', kind: 'transition', props: [prop], change: prop, duration: 400, delay: 0, loop: false, easing: 'ease', timeline: '' })
  const [row, ...rest] = groupMoves([0, 80, 160, 240].flatMap((at) => [one(at, 'opacity'), one(at, 'transform')]))
  assert.equal(rest.length, 0)
  assert.deepEqual([row.count, row.stagger, row.props], [4, 80, ['opacity', 'transform']])
})

test('pickFrames keeps the first and last frame of a phase, and few of a quiet stretch', () => {
  const frames = Array.from({ length: 100 }, () => ({ phase: 'load' }))
  const change = frames.map((_, i) => (i >= 80 ? 10 : 0))
  const picked = pickFrames(frames, change)
  assert.equal(picked[0], 0)
  assert.equal(picked.at(-1), 99)
  assert.ok(picked.filter((i) => i < 80).length <= 2)
})

test('pictureMoves finds where and when a part of the picture moved', () => {
  const frames = Array.from({ length: 31 }, (_, i) => ({ t: i / 30, phase: 'still' }))
  const parts = frames.map((_, i) => (i >= 10 && i <= 25 ? [9, 10] : []))
  const [m, ...rest] = pictureMoves(frames, parts)
  assert.equal(rest.length, 0)
  assert.deepEqual(m.box, [1 / 8, 1 / 5, 3 / 8, 2 / 5])
  assert.ok(Math.abs(m.start - 0.3) < 0.05 && Math.abs(m.end - 0.83) < 0.02)
})

// A page with timings we know: a dark intro, a CSS entrance, a script-driven move, a wheel-only scroller, a hover
const PAGE = `<!doctype html><title>Known motion</title><style>
body{margin:0;height:100vh;overflow:hidden;background:#fff;font:20px sans-serif}
#intro{position:fixed;inset:0;background:#080808;z-index:9}
.row{width:300px;height:60px;margin:20px;background:#36c;animation:rise 700ms cubic-bezier(.16,1,.3,1) 3000ms both}
.row:nth-child(2){animation-delay:3100ms}.row:nth-child(3){animation-delay:3200ms}.row:nth-child(4){animation-delay:3300ms}
@keyframes rise{from{transform:translateY(80px);opacity:0}to{transform:none;opacity:1}}
.js{width:80px;height:80px;background:#c33}
.strip{position:fixed;right:0;top:0;width:400px;height:400px;background:linear-gradient(#0a0,#00a)}
button{position:fixed;left:40px;bottom:40px;padding:20px;background:#eee;border:0;transition:background-color 180ms ease-out}
button:hover{background:#fc0}</style>
<div id="intro"></div><main><div class="row"></div><div class="row"></div><div class="row"></div><div class="row"></div></main>
<div class="js"></div><div class="strip"></div><button>Go</button>
<script>
setTimeout(() => document.getElementById('intro').remove(), 2800)
const run = (el, ms, f) => { const t = performance.now(); (function s(n) { const p = Math.min(1, Math.max(0, (n - t) / ms)); el.style.transform = f(p); if (p < 1) requestAnimationFrame(s) })(t) }
setTimeout(() => run(document.querySelector('.js'), 1000, (p) => 'translateX(' + 300 * (1 - (1 - p) ** 2) + 'px)'), 3000)
let y = 0
addEventListener('wheel', (e) => { y = Math.min(900, y + e.deltaY); document.querySelector('.strip').style.transform = 'translateY(' + y + 'px)' })
</script>`

// A long inner box, a menu, a button that sends data, a link away, and a canvas that moves by itself in one corner
const LONG = `<!doctype html><title>Long</title><style>body{margin:0;height:100vh;overflow:hidden;font:20px sans-serif}
#box{height:100vh;overflow-y:auto}section{height:900px}canvas{position:fixed;right:0;top:0;z-index:2}
#menu{display:none;position:fixed;left:200px;top:100px;width:300px;height:200px;background:#fc0;z-index:3}</style>
<canvas width="720" height="360" style="width:50vw;height:40vh"></canvas>
<div id="box"><section style="background:#def"><button class="m" aria-expanded="false">Menu</button><button class="s" aria-expanded="false">Send order</button><a class="l" href="https://example.com/" aria-haspopup="true">Away</a></section>
${Array.from({ length: 11 }, (_, i) => `<section style="background:hsl(${i * 30} 70% 60%)">${i}</section>`).join('')}</div><div id="menu">Items</div>
<script>
window.clicks = []
document.querySelector('.s').onclick = () => clicks.push('send')
document.querySelector('.m').onclick = (e) => { clicks.push('menu'); const open = e.target.getAttribute('aria-expanded') !== 'true'; e.target.setAttribute('aria-expanded', open); document.getElementById('menu').style.display = open ? 'block' : 'none' }
const x = document.querySelector('canvas').getContext('2d')
;(function draw(t) { x.fillStyle = '#fff'; x.fillRect(0, 0, 720, 360); x.fillStyle = '#c00'; x.fillRect(200 + 150 * Math.sin(t / 200), 100, 160, 160); requestAnimationFrame(draw) })(0)
</script>`

// Waits behind a button that comes late. A form's button, a link away and a paid start must stay untouched
const gate = (label) => `<!doctype html><title>Gate</title><style>body{margin:0;height:100vh;overflow:hidden;font:20px sans-serif}section{height:900px}#g{position:fixed;inset:0;background:#123;z-index:2}</style>
<div id="g"><form><button>Enter your code</button></form><a href="https://example.com/">Enter shop</a><button class="b">Start free trial</button><p id="late"></p></div>
${Array.from({ length: 5 }, (_, i) => `<section style="background:hsl(${i * 60} 70% 60%)">${i}</section>`).join('')}
<script>
window.clicks = []
document.querySelector('.b').onclick = () => { document.title = 'WRONG' }
setTimeout(() => { const b = document.createElement('button'); b.textContent = '${label}'; b.onclick = () => { document.getElementById('g').remove(); document.body.style.overflow = 'auto' }; document.getElementById('late').append(b) }, 3000)
</script>`

const dir = mkdtempSync(join(tmpdir(), 'motion-test-'))
writeFileSync(join(dir, 'page.html'), PAGE)
writeFileSync(join(dir, 'long.html'), LONG)
writeFileSync(join(dir, 'gate.html'), gate('Enter'))
writeFileSync(join(dir, 'shut.html'), gate('Knock'))
const address = (name) => pathToFileURL(join(dir, name)).href
// Three browsers at a time: more of them make the measured times wrong
let free = 3
const queue = []
const turn = () => (free > 0 ? (free--, Promise.resolve()) : new Promise((go) => queue.push(go)))
const done = () => (queue.length ? queue.shift()() : free++)
const run = async (cmd, page = 'page.html', out = cmd, ...flags) => { await turn(); return new Promise((end) => {
  const child = spawn(process.execPath, [measure, cmd, address(page), join(dir, out), ...flags])
  const r = { stdout: '', stderr: '' }
  child.stdout.on('data', (d) => (r.stdout += d))
  child.stderr.on('data', (d) => (r.stderr += d))
  child.on('close', (status) => { done(); end({ ...r, status }) })
}) }
const started = { motion: run('motion'), site: run('site'), long: run('motion', 'long.html', 'long'), phone: run('motion', 'long.html', 'phone', '--phone'), gate: run('motion', 'gate.html', 'gate'), shut: run('motion', 'shut.html', 'shut') }
const noBrowser = (r) => /No Chrome, Chromium/.test(r.stderr)

test('motion measures a page with known timings', async (t) => {
  const r = await started.motion
  if (noBrowser(r)) return t.skip('no Chromium on this machine')
  assert.equal(r.status, 0, r.stderr)
  const m = JSON.parse(readFileSync(join(dir, 'motion', 'motion.json'), 'utf8'))
  assert.ok(m.wait.ms > 3500 && m.wait.how === 'settled', `waited ${m.wait.ms} ms, ${m.wait.how}`)
  const row = m.moves.find((v) => v.what === 'div.row')
  assert.deepEqual([row.duration, row.easing, row.count, row.kind], [700, 'cubic-bezier(0.16, 1, 0.3, 1)', 4, 'keyframes rise'])
  assert.ok(Math.abs(row.stagger - 100) <= 5, `stagger ${row.stagger}`)
  const js = m.moves.find((v) => v.what === 'div.js' && v.phase === 'load')
  assert.ok(Math.abs(js.duration - 1000) < 80, `script move ${js.duration} ms`)
  assert.equal(js.easing, 'ease-out')
  const hover = m.hover.found.find((h) => h.label === 'Go')
  assert.deepEqual(hover.changes.map((c) => [c.prop, c.to, c.transition]), [['backgroundColor', 'rgb(255, 204, 0)', '0.18s ease-out']])
  for (const f of ['sheet.jpg', 'recording.webm', 'motion.md', m.frames[0].file]) assert.ok(existsSync(join(dir, 'motion', f)), f)
})

test('site waits for the intro to end, and points to motion for a one-screen page', async (t) => {
  const r = await started.site
  if (noBrowser(r)) return t.skip('no Chromium on this machine')
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /one screen tall.*measure\.mjs motion/)
  const color = spawnSync(process.execPath, [measure, 'pick', join(dir, 'site', 'desktop-1.png'), '700,700'], { encoding: 'utf8' })
  assert.match(color.stdout, /#ffffff/)
})

test('motion sees all of a long inner box, opens a menu, sends nothing, and finds canvas movement', async (t) => {
  const r = await started.long
  if (noBrowser(r)) return t.skip('no Chromium on this machine')
  assert.equal(r.status, 0, r.stderr)
  const m = JSON.parse(readFileSync(join(dir, 'long', 'motion.json'), 'utf8'))
  assert.match(m.scroll, /an inner box scrolled 9900 of 9900px/)
  assert.deepEqual(m.opened.map((o) => [o.label, o.shown.biggest]), [['Menu', 'div#menu 300×200']])
  const still = m.drawnMoves.find((v) => v.phase === 'still')
  assert.ok(still.box[0] >= 0.5 && still.box[3] <= 0.4, JSON.stringify(still))
})

test('motion clicks the button that a page waits behind, and says so', async (t) => {
  const r = await started.gate
  if (noBrowser(r)) return t.skip('no Chromium on this machine')
  assert.equal(r.status, 0, r.stderr)
  const m = JSON.parse(readFileSync(join(dir, 'gate', 'motion.json'), 'utf8'))
  assert.match(m.scroll, /scrolled 3600 of 3600px .*after a click on "Enter"$/)
})

test('motion stops early on a page that it cannot open, and says so', async (t) => {
  const r = await started.shut
  if (noBrowser(r)) return t.skip('no Chromium on this machine')
  assert.equal(r.status, 0, r.stderr)
  const m = JSON.parse(readFileSync(join(dir, 'shut', 'motion.json'), 'utf8'))
  assert.match(m.scroll, /the page never scrolled/)
  assert.doesNotMatch(m.scroll, /after a click/)
})

test('motion --phone swipes to the end, and has no hover', async (t) => {
  const r = await started.phone
  if (noBrowser(r)) return t.skip('no Chromium on this machine')
  assert.equal(r.status, 0, r.stderr)
  const m = JSON.parse(readFileSync(join(dir, 'phone', 'motion.json'), 'utf8'))
  const [, at, end] = m.scroll.match(/scrolled (\d+) of (\d+)px in \d+ swipes$/)
  assert.equal(at, end)
  assert.equal(m.hover, null)
})

test('the recording plays and can be searched', async (t) => {
  const r = await started.motion
  if (noBrowser(r)) return t.skip('no Chromium on this machine')
  const file = join(dir, 'motion', 'recording.webm')
  writeFileSync(join(dir, 'play.html'), '<video src="motion/recording.webm" muted></video>')
  const v = await withPage(async (send, events) => {
    await go(send, events, address('play.html'))
    await sleep(500)
    return evaluate(send, `(async () => { const v = document.querySelector('video'); v.currentTime = 5; await new Promise((r) => { v.onseeked = r; setTimeout(r, 3000) }); return { d: v.duration, t: v.currentTime, w: v.videoWidth, ready: v.readyState, error: v.error?.message ?? null } })()`)
  })
  assert.equal(v.error, null)
  assert.ok(existsSync(file) && v.d > 6 && v.d < 60 && v.t === 5 && v.w === 960 && v.ready >= 2, JSON.stringify(v))
})

test.after(() => rmSync(dir, { recursive: true, force: true }))

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isZoom, kindOf, scaffold } from '../scene.mjs'

const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'scene.mjs')

// Announces itself as Three.js does, from a private scope. Its picture is one colour that follows the scroll
const PAGE = `<!doctype html><title>Known scene</title><style>body{margin:0;height:300vh;background:#102030}canvas{position:fixed;inset:0;width:100vw;height:100vh}</style><canvas width="300" height="200"></canvas>
<script>(() => {
class Vec { constructor(...v) { this.set(...v) } set(x, y, z, w) { Object.assign(this, { x, y, z, w }); return this } toArray() { return this.w === undefined ? [this.x, this.y, this.z] : [this.x, this.y, this.z, this.w] } }
class Color { constructor(h) { this.h = h } getHexString() { return this.h } }
class Obj { constructor(type, o) { Object.assign(this, { type, isObject3D: true, visible: true, children: [], position: new Vec(0, 0, 0), quaternion: new Vec(0, 0, 0, 1), scale: new Vec(1, 1, 1) }, o) } add(c) { c.parent = this; this.children.push(c); return this } traverse(f) { f(this); this.children.forEach((c) => c.traverse(f)) } }
const say = (name, detail) => window.__THREE_DEVTOOLS__?.dispatchEvent(new CustomEvent(name, { detail }))
say('register', { revision: '182' })
const scene = new Obj('Scene', { isScene: true, background: null, fog: null }); say('observe', scene)
const material = { uuid: 'a', type: 'MeshStandardMaterial', color: new Color('ff0000'), metalness: 1, roughness: 0.3, opacity: 1 }
const own = { type: 'BufferGeometry', attributes: { position: { array: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), count: 3, itemSize: 3 } }, boundingBox: { min: new Vec(0, 0, 0), max: new Vec(1, 1, 0) } }
const box = new Obj('Mesh', { isMesh: true, name: 'Box', material, geometry: { type: 'BoxGeometry', parameters: { width: 1, height: 2, depth: 3 }, attributes: { position: { count: 24 } }, boundingBox: null, computeBoundingBox() {} } })
const tri = new Obj('Mesh', { isMesh: true, name: 'Tri', material, geometry: own })
const lamp = new Obj('DirectionalLight', { isLight: true, color: new Color('ffffff'), intensity: 2 })
scene.add(box).add(tri).add(lamp)
const camera = new Obj('PerspectiveCamera', { isCamera: true, isPerspectiveCamera: true, fov: 40, near: 0.1, far: 100, zoom: 1, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 5, 1] }, updateMatrixWorld() { this.matrixWorld.elements[14] = 5 + scrollY / 100 } })
const gl = document.querySelector('canvas').getContext('webgl')
const renderer = { toneMapping: 4, toneMappingExposure: 1, shadowMap: { enabled: false }, getPixelRatio: () => 1, getClearAlpha: () => 0, getClearColor: () => new Color('000000'), render() { gl.clearColor(1, scrollY / 2000, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT) } }
say('observe', renderer)
;(function draw(t) { tri.position.x = t / 1000; material.metalness = scrollY > 900 ? 0.5 : 1; renderer.render(scene, camera); requestAnimationFrame(draw) })(0)
})()</script>`

const dir = mkdtempSync(join(tmpdir(), 'scene-test-'))
writeFileSync(join(dir, 'page.html'), PAGE)
writeFileSync(join(dir, 'blue.html'), '<!doctype html><title>Other</title><style>body{margin:0;height:300vh}canvas{position:fixed;inset:0;width:100vw;height:100vh;background:#00f}</style><canvas></canvas><script>document.querySelector("canvas").getContext("2d")</script>')
// The same scene in a page that does not scroll, with a wheel that zooms and an opaque dark canvas
const ZOOM = PAGE.replace('height:300vh', 'height:100vh').replace('5 + scrollY / 100', 'window.z ??= 5').replace('getClearAlpha: () => 0', 'getClearAlpha: () => 1').replace("getClearColor: () => new Color('000000')", "getClearColor: (c) => { c.h = '0a0b0c'; return c }").replace('(() => {', 'addEventListener("wheel", (e) => { window.z *= e.deltaY > 0 ? 1.4 : 0.7 });(() => {')
writeFileSync(join(dir, 'zoom.html'), ZOOM)
const at = (name) => pathToFileURL(join(dir, name)).href
const run = (...args) => new Promise((done) => {
  const child = spawn(process.execPath, [script, ...args])
  const r = { stdout: '', stderr: '' }
  child.stdout.on('data', (d) => (r.stdout += d))
  child.stderr.on('data', (d) => (r.stderr += d))
  child.on('close', (status) => done({ ...r, status }))
})
const started = {
  read: run('read', at('page.html'), join(dir, 'read'), '--stops', '3'),
  own: run('read', at('page.html'), join(dir, 'own'), '--stops', '1', '--originals'),
  zoom: run('read', at('zoom.html'), join(dir, 'zoom'), '--stops', '3'),
  zoomSame: run('compare', at('zoom.html'), join(dir, 'zoom.html'), join(dir, 'zoom-same'), '--stops', '3'),
  same: run('compare', at('page.html'), join(dir, 'page.html'), join(dir, 'same'), '--stops', '2'),
  other: run('compare', at('page.html'), join(dir, 'blue.html'), join(dir, 'other'), '--stops', '2'),
}
const noBrowser = (r) => /No Chrome, Chromium/.test(r.stderr)

test('read finds a private scene, its camera path, its motion and its look along the scroll', async (t) => {
  const r = await started.read
  if (noBrowser(r)) return t.skip('no Chromium on this machine')
  assert.equal(r.status, 0, r.stderr)
  const s = JSON.parse(readFileSync(join(dir, 'read', 'scene.json'), 'utf8'))
  assert.deepEqual([s.kind.level, s.revision, s.nodes.length, s.camera.fov], ['readable', '182', 4, 40])
  assert.deepEqual(s.stops.map((p) => p.camera.position[2]), [5, 14, 23])
  assert.deepEqual(s.motion.camera, { byItself: false, onPointer: false, onScroll: true })
  assert.deepEqual(s.motion.byItself.map((m) => m.id), [2])
  assert.ok(Math.abs(s.motion.byItself[0].perSecond[0] - 1) < 0.15, `speed ${s.motion.byItself[0].perSecond[0]}`)
  assert.deepEqual(s.stops.map((p) => p.mats[0].metalness), [1, 1, 0.5])
  assert.equal(s.stops[0].behind, 'rgb(16, 32, 48)')
  assert.ok(!existsSync(join(dir, 'read', 'shapes.json')), 'shapes are copied only with --originals')
})

test('only --originals saves the shapes, and the build then uses and marks them', async (t) => {
  const r = await started.own
  if (noBrowser(r)) return t.skip('no Chromium on this machine')
  assert.equal(r.status, 0, r.stderr)
  const shapes = JSON.parse(readFileSync(join(dir, 'own', 'shapes.json'), 'utf8'))
  assert.deepEqual(Object.keys(shapes), ['2'])
  const s = JSON.parse(readFileSync(join(dir, 'own', 'scene.json'), 'utf8'))
  assert.match(scaffold(s, shapes).html, /private study only/)
  const plain = scaffold(s)
  assert.doesNotMatch(plain.html, /private study only/)
  assert.match(plain.html, /new THREE\.BoxGeometry\(1, 2, 3\)/)
  assert.ok(plain.missing.some((m) => /^Tri 2: a shape with 3 points/.test(m)))
})

test('a wheel that only zooms is not a camera path, and the clear colour reaches the build', async (t) => {
  const [r, same] = await Promise.all([started.zoom, started.zoomSame])
  if (noBrowser(r)) return t.skip('no Chromium on this machine')
  assert.equal(r.status, 0, r.stderr)
  const s = JSON.parse(readFileSync(join(dir, 'zoom', 'scene.json'), 'utf8'))
  assert.deepEqual([s.zoom, s.stops.length, s.motion.camera.onScroll], [true, 1, false])
  assert.match(r.stdout, /the wheel only zooms/)
  assert.deepEqual(s.clear, { color: '#0a0b0c', alpha: 1 })
  assert.match(scaffold(s).html, /setClearColor\('#0a0b0c', 1\)/)
  assert.equal(JSON.parse(readFileSync(join(dir, 'zoom-same', 'scene-score.json'), 'utf8')).rows.length, 1)
})

test('a move forward, to the side or with a turn is a path and not a zoom', () => {
  const from = { position: [0, 0, 5], ahead: [0, 0, -1], fov: 40 }
  assert.equal(isZoom(from, { ...from, position: [0, 0, 9] }), true)
  for (const to of [{ position: [0, 0, 2] }, { position: [2, 0, 9] }, { position: [0, 0, 9], ahead: [0, 1, 0] }, {}]) assert.equal(isZoom(from, { ...from, ...to }), false)
})

test('compare gives a page 100 against itself, and little against another picture', async (t) => {
  const [same, other] = await Promise.all([started.same, started.other])
  if (noBrowser(same)) return t.skip('no Chromium on this machine')
  assert.equal(same.status, 0, same.stderr)
  assert.equal(JSON.parse(readFileSync(join(dir, 'same', 'scene-score.json'), 'utf8')).score, 100)
  const low = JSON.parse(readFileSync(join(dir, 'other', 'scene-score.json'), 'utf8')).rows
  assert.ok(low.every((v) => v.color === 0), JSON.stringify(low))
})

test('scaffold does not write over a file, and refuses a scene that could not be read', async () => {
  writeFileSync(join(dir, 'taken.html'), 'mine')
  writeFileSync(join(dir, 'flat.json'), JSON.stringify({ nodes: [{ id: 0, parent: null, type: 'Scene', position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1] }], materials: [], scenes: [], stops: [], motion: { byItself: [] }, renderer: {}, camera: {}, kind: {} }))
  const r = await run('scaffold', join(dir, 'flat.json'), join(dir, 'taken.html'))
  assert.equal(r.status, 1)
  assert.match(r.stderr, /exists already/)
  assert.equal(readFileSync(join(dir, 'taken.html'), 'utf8'), 'mine')
  assert.throws(() => scaffold({ kind: { level: 'pixels only' } }), /pixels only/)
})

test('kindOf says how much can be read', () => {
  const s = { canvases: [], shaders: [], worker: false }
  assert.equal(kindOf(s).level, 'no 3D')
  assert.equal(kindOf({ ...s, canvases: [{ kind: 'webgl2' }], shaders: ['x'] }).level, 'shaders only')
  assert.equal(kindOf({ ...s, canvases: [{ kind: 'webgpu' }] }).level, 'pixels only')
  assert.equal(kindOf({ ...s, worker: true }).level, 'pixels only')
})

test.after(() => rmSync(dir, { recursive: true, force: true }))

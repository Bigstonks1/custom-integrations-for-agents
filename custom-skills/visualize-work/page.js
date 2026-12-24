import { ACTIVITIES, blockedCells, contrast, drawOrder, route, spots, stationFor } from './layout.mjs'

const $ = (id) => document.getElementById(id)
const canvas = $('world')
const ctx = canvas.getContext('2d')
const still = matchMedia('(prefers-reduced-motion: reduce)')
const TILE = 34
const HIGH = 30
const SPEED = 3.4
const SHIRTS = ['#2f6fb0', '#b8472f', '#4c8a4a', '#7a55a8', '#c98a1b', '#1f8a8a', '#b04a82', '#6b6f3a', '#4a5a78', '#8a5a3a']
const SKINS = ['#f1c9a5', '#c98f63', '#8d5a3b', '#e3b08a']

let world = null, worldText = '', blocked = null, order = []
let snapshot = { agents: [], now: Date.now() }
let chosen = null // { agent } or { station }
let camera = { x: 0, y: 0, zoom: 1, own: false }
let hits = []
let clockGap = 0
const workers = new Map()

const el = (tag, text, props = {}) => { const e = Object.assign(document.createElement(tag), props); if (text != null) e.textContent = text; return e }
const ago = (at) => { const s = Math.max(0, Math.round((Date.now() + clockGap - at) / 1000)); return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h` }
const clock = (at) => new Date(at).toTimeString().slice(0, 5)
const shades = new Map()
function shade(hex, by) {
  const k = hex + by
  if (!shades.has(k)) shades.set(k, `rgb(${[1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16); return Math.round(by > 0 ? c + (255 - c) * by : c * (1 + by)) }).join()})`)
  return shades.get(k)
}
const iso = (x, y, z = 0) => [(x - y) * TILE, (x + y) * TILE / 2 - z * HIGH]
const screen = (x, y, z = 0) => { const [a, b] = iso(x, y, z); return [a * camera.zoom + camera.x, b * camera.zoom + camera.y] }

function face(points, colour) {
  ctx.beginPath()
  for (const p of points) ctx.lineTo(...iso(...p))
  ctx.closePath()
  ctx.fillStyle = ctx.strokeStyle = colour
  ctx.lineWidth = 1
  ctx.lineJoin = 'round'
  ctx.fill()
  ctx.stroke()
}
function box(x, y, z, w, d, h, c) {
  face([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]], shade(c, -0.14))
  face([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]], shade(c, -0.3))
  face([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], shade(c, 0.12))
}

function setWorld(next) {
  world = next
  document.title = world.title
  for (const c of ['sky', 'ink', 'paper', 'accent']) document.documentElement.style.setProperty(`--${c}`, world.style[c])
  $('title').textContent = world.title
  $('about').textContent = world.about ?? ''
  blocked = blockedCells(world)
  order = new Map(world.stations.map((s) => [s.id, drawOrder(s.blocks.map(([x, y, z, w, d, h, c]) => ({ x, y, z, w, d, h, c })))]))
  workers.clear()
  if (!camera.own) fit()
}

function fit() {
  const [w, d] = world.size
  const { width, height } = canvas.getBoundingClientRect()
  const wide = (w + d) * TILE, high = (w + d) * TILE / 2 + 2.6 * HIGH
  camera.zoom = Math.max(0.35, Math.min((width - 40) / wide, (height - 60) / high, 2.2))
  camera.x = width / 2 - ((w - d) * TILE / 2) * camera.zoom
  camera.y = (height - high * camera.zoom) / 2 + 2.6 * HIGH * camera.zoom
  camera.own = false
}

// Gives each agent a free cell at its station, and a path to it.
function place() {
  const shown = snapshot.agents.filter((a) => !a.gone)
  const ids = new Set(shown.map((a) => a.id))
  for (const [id, w] of workers) if (!ids.has(id) && !w.leaving) { w.leaving = true; walk(w, world.door) }
  const taken = new Set([...workers.values()].filter((w) => !w.leaving && w.cell).map((w) => w.cell.join()))
  shown.forEach((a) => {
    let w = workers.get(a.id)
    if (!w) {
      const n = [...a.id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7)
      const used = new Set([...workers.values()].map((o) => o.shirt))
      const shirt = SHIRTS.find((_, i) => !used.has(SHIRTS[(n + i) % SHIRTS.length]) ) ? SHIRTS[(n + SHIRTS.findIndex((_, i) => !used.has(SHIRTS[(n + i) % SHIRTS.length]))) % SHIRTS.length] : SHIRTS[n % SHIRTS.length]
      workers.set(a.id, w = { shirt, skin: SKINS[n % SKINS.length], x: world.door[0], y: world.door[1], path: [], station: null, cell: null, step: n % 7 })
    }
    w.agent = a
    w.leaving = false
    const target = stationFor(world, a, w.station)
    if (target === w.station && w.cell) return
    if (w.cell) taken.delete(w.cell.join())
    const all = spots(world, world.stations.find((s) => s.id === target), blocked).filter((c) => route(world, world.door, c, blocked))
    const cell = all.find((c) => !taken.has(c.join())) ?? all[w.step % all.length]
    taken.add(cell.join())
    Object.assign(w, { station: target, cell })
    walk(w, cell)
  })
}
function walk(w, to) {
  const from = [Math.round(w.x), Math.round(w.y)]
  w.path = route(world, blocked.has(from.join()) ? world.door : from, to, blocked) ?? [to]
  if (still.matches) { [w.x, w.y] = to; w.path = [] }
}
function move(seconds) {
  for (const [id, w] of workers) {
    let left = SPEED * seconds * (w.path.length > 14 ? 1.8 : 1)
    while (left > 0 && w.path.length) {
      const [x, y] = w.path[0]
      const far = Math.hypot(x - w.x, y - w.y)
      if (far <= left) { [w.x, w.y] = [x, y]; w.path.shift(); left -= far } else { w.x += (x - w.x) / far * left; w.y += (y - w.y) / far * left; left = 0 }
    }
    if (w.leaving && !w.path.length) workers.delete(id)
  }
}

function drawFloor(t) {
  const [w, d] = world.size
  face([[0, d, 0], [w, d, 0], [w, d, -0.35], [0, d, -0.35]], shade(world.style.floor, -0.22))
  face([[w, 0, 0], [w, d, 0], [w, d, -0.35], [w, 0, -0.35]], shade(world.style.floor, -0.34))
  face([[0, 0, 0], [w, 0, 0], [w, d, 0], [0, d, 0]], world.style.floor)
  for (let x = 0; x < w; x++) for (let y = 0; y < d; y++) if ((x + y) % 2) face([[x, y, 0], [x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0]], world.style.line)
  const [dx, dy] = world.door
  face([[dx + 0.1, dy + 0.1, 0], [dx + 0.9, dy + 0.1, 0], [dx + 0.9, dy + 0.9, 0], [dx + 0.1, dy + 0.9, 0]], shade(world.style.floor, -0.35))
  for (const belt of world.belts ?? []) {
    const [a, b] = belt.map((id) => world.stations.find((s) => s.id === id))
    const middle = (s) => [s.at[0] + s.size[0] / 2, s.at[1] + s.size[1] / 2]
    const [from, to] = [middle(a), middle(b)]
    const points = [from, [to[0], from[1]], to]
    ctx.lineJoin = 'round'
    for (const [colour, width, dash] of [[shade(world.style.floor, -0.45), 15, []], [shade(world.style.floor, 0.35), 2.5, [7, 9]]]) {
      ctx.beginPath()
      for (const p of points) ctx.lineTo(...iso(...p))
      ctx.strokeStyle = colour
      ctx.lineWidth = width
      ctx.setLineDash(dash)
      ctx.lineDashOffset = still.matches ? 0 : -t / 45
      ctx.stroke()
    }
    ctx.setLineDash([])
  }
}

function drawStation(s, busy, t) {
  const [x, y] = s.at
  ctx.beginPath()
  for (const b of order.get(s.id)) if (b.z === 0) {
    const [l, t, r, f] = [x + b.x, y + b.y, x + b.x + b.w + Math.min(0.35, b.h * 0.4), y + b.y + b.d + Math.min(0.15, b.h * 0.2)]
    ;[[l, t], [r, t], [r, f], [l, f]].forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](...iso(...p)))
    ctx.closePath()
  }
  ctx.globalAlpha = 0.18
  ctx.fillStyle = '#000'
  ctx.fill()
  ctx.globalAlpha = 1
  for (const b of order.get(s.id)) box(x + b.x, y + b.y, b.z, b.w, b.d, b.h, b.c)
  if (!busy || !s.busy || s.busy === 'none') return
  const top = Math.max(...s.blocks.map((b) => b[2] + b[5]))
  const [cx, cy] = iso(x + s.size[0] / 2, y + s.size[1] / 2, top)
  const time = still.matches ? 600 : t
  if (s.busy === 'steam') for (let i = 0; i < 6; i++) {
    const p = (time / 2200 + i / 6) % 1
    ctx.globalAlpha = 0.55 * (1 - p)
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(cx + (i % 3 - 1) * 15 + Math.sin(p * 6 + i) * 4, cy - p * 38, 4 + p * 8, 0, 7)
    ctx.fill()
  } else if (s.busy === 'sparks') for (let i = 0; i < 9; i++) {
    const p = (time / 520 + i / 9) % 1
    const angle = i * 2.4
    ctx.globalAlpha = 1 - p
    ctx.fillStyle = i % 2 ? '#fff3b0' : '#ffb02e'
    ctx.fillRect(cx + Math.cos(angle) * p * 28, cy + 34 - Math.abs(Math.sin(angle)) * p * 30 + p * p * 26, 3, 3)
  } else {
    ctx.globalAlpha = still.matches || time % 1000 < 550 ? 1 : 0.2
    ctx.fillStyle = world.style.accent
    ctx.beginPath()
    ctx.arc(cx, cy - 7, 5, 0, 7)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

function drawWorker(w, t) {
  const moving = w.path.length > 0
  const swing = moving && !still.matches ? Math.sin(t / 75 + w.step) * 0.09 : 0
  const active = !moving && !still.matches && ['working', 'slow'].includes(w.agent.state) && w.agent.activity !== 'think'
  const reach = active ? Math.abs(Math.sin(t / 170 + w.step)) * 0.14 : 0
  const jump = w.agent.state === 'waiting' && !moving && !still.matches ? Math.abs(Math.sin(t / 230)) * 0.22 : 0
  const x = w.x + 0.3, y = w.y + 0.34, z = jump
  ctx.globalAlpha = 0.2
  ctx.fillStyle = '#000'
  ctx.beginPath()
  const [sx, sy] = iso(w.x + 0.5, w.y + 0.5)
  ctx.ellipse(sx, sy, 13, 6.5, 0, 0, 7)
  ctx.fill()
  ctx.globalAlpha = w.agent.state === 'done' ? 0.6 : 1
  if (chosen?.agent === w.agent.id) {
    ctx.strokeStyle = world.style.accent
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.ellipse(sx, sy, 18, 9, 0, 0, 7)
    ctx.stroke()
  }
  const trousers = shade2(w.shirt)
  box(x + 0.02, y + 0.05 + swing, z, 0.15, 0.17, 0.32, trousers)
  box(x + 0.22, y + 0.05 - swing, z, 0.15, 0.17, 0.32, trousers)
  box(x - 0.08, y + 0.06, z + 0.4 + reach, 0.08, 0.16, 0.34, shade2(w.shirt))
  box(x, y, z + 0.32, 0.4, 0.28, 0.5, w.shirt)
  box(x + 0.4, y + 0.06, z + 0.4 + reach, 0.08, 0.16, 0.34, w.shirt)
  box(x + 0.05, y, z + 0.82, 0.3, 0.28, 0.3, w.skin)
  const hat = world.worker?.hat ?? 'none', colour = world.worker?.hatColour ?? '#444444'
  if (hat === 'none') box(x + 0.03, y - 0.02, z + 1.08, 0.34, 0.3, 0.1, '#4a3222')
  if (hat === 'cap') { box(x + 0.03, y - 0.02, z + 1.08, 0.34, 0.3, 0.12, colour); box(x + 0.05, y + 0.28, z + 1.08, 0.3, 0.12, 0.04, colour) }
  if (hat === 'helmet') { box(x - 0.01, y - 0.04, z + 1.06, 0.42, 0.38, 0.06, colour); box(x + 0.04, y, z + 1.12, 0.32, 0.28, 0.13, colour) }
  if (hat === 'chef') { box(x + 0.05, y, z + 1.1, 0.3, 0.28, 0.16, colour); box(x + 0.01, y - 0.03, z + 1.26, 0.38, 0.34, 0.2, colour) }
  ctx.globalAlpha = 1
}
const dark = new Map()
const shade2 = (hex) => { if (!dark.has(hex)) dark.set(hex, `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.62).toString(16).padStart(2, '0')).join('')}`); return dark.get(hex) }

const fitText = (text, most) => { let s = text; if (ctx.measureText(s).width <= most) return s; while (s && ctx.measureText(`${s}…`).width > most) s = s.slice(0, -1); return `${s.trim()}…` }
function pill(x, y, lines, { colour, back, dot, strong }) {
  const font = (i) => `${i === 0 ? 600 : 400} 12.5px "Segoe UI", system-ui, sans-serif`
  const shown = lines.map((l, i) => { ctx.font = font(i); const text = fitText(l, 190); return { text, width: ctx.measureText(text).width } })
  const width = Math.max(...shown.map((l) => l.width)) + 16 + (dot ? 13 : 0), height = shown.length * 16 + 7
  const left = x - width / 2, top = y - height
  ctx.fillStyle = back
  ctx.beginPath()
  ctx.roundRect(left, top, width, height, 5)
  ctx.fill()
  if (strong) { ctx.beginPath(); ctx.moveTo(x - 6, y - 0.5); ctx.lineTo(x + 6, y - 0.5); ctx.lineTo(x, y + 6); ctx.fill() }
  if (dot) { ctx.fillStyle = dot; ctx.fillRect(left + 8, top + 7, 9, 9) }
  ctx.fillStyle = colour
  shown.forEach((l, i) => { ctx.font = font(i); ctx.fillText(l.text, left + 8 + (dot ? 13 : 0), top + 16 + i * 16) })
  return { left, top, right: left + width, bottom: top + height }
}

function drawLabels(busy) {
  const { ink, paper, accent } = world.style
  const signs = []
  if (camera.zoom > 0.5) for (const s of world.stations) {
    const top = Math.max(...s.blocks.map((b) => b[2] + b[5]))
    const [x, y] = screen(s.at[0] + s.size[0] / 2, s.at[1] + s.size[1] / 2, top)
    ctx.font = '600 12.5px "Segoe UI", system-ui, sans-serif'
    const width = ctx.measureText(s.label).width
    ctx.globalAlpha = busy.has(s.id) || chosen?.station === s.id ? 1 : 0.72
    ctx.lineWidth = 4
    ctx.lineJoin = 'round'
    const readable = contrast(ink, world.style.sky) > contrast(paper, world.style.sky)
    ctx.strokeStyle = readable ? paper : ink
    ctx.strokeText(s.label, x - width / 2, y - 14)
    ctx.fillStyle = readable ? ink : paper
    ctx.fillText(s.label, x - width / 2, y - 14)
    ctx.globalAlpha = 1
    hits.push({ station: s.id, left: x - width / 2 - 6, right: x + width / 2 + 6, top: y - 32, bottom: y - 6 })
    signs.push({ left: x - width / 2, right: x + width / 2, top: y - 26, bottom: y - 10 })
  }
  const body = (w) => { const [x, y] = screen(w.x + 0.5, w.y + 0.5); return { who: w, left: x - 9 * camera.zoom, right: x + 9 * camera.zoom, top: y - 1.45 * HIGH * camera.zoom, bottom: y - 4 } }
  const placed = [...signs, ...[...workers.values()].map(body)]
  const list = [...workers.values()].filter((w) => !w.leaving).sort((a, b) => (b.agent.state === 'waiting') - (a.agent.state === 'waiting') || (b.x + b.y) - (a.x + a.y))
  const tags = []
  for (const w of list) {
    const a = w.agent, waits = a.state === 'waiting'
    const [x, y] = screen(w.x + 0.5, w.y + 0.5, 1.75)
    if ((list.length > 9 || camera.zoom < 0.6) && !waits && chosen?.agent !== a.id) continue
    const lines = [a.name, ...(waits || chosen?.agent === a.id || list.length <= 6 ? [waits ? a.detail : a.detail || 'Thinks'] : [])]
    const style = waits ? { colour: paper, back: accent, strong: true } : { colour: ink, back: paper, dot: w.shirt, strong: true }
    let up = 0
    const height = lines.length * 16 + 7
    ctx.font = '600 12.5px "Segoe UI", system-ui, sans-serif'
    const half = Math.max(...lines.map((l) => Math.min(190, ctx.measureText(l).width))) / 2 + 15
    const cross = () => placed.find((p) => p.who !== w && x - half < p.right && x + half > p.left && y - up - height < p.bottom + 3 && y - up > p.top - 3)
    for (let n = 0, p; n < 12 && (p = cross()); n++) up = y - p.top + 5
    if (up) { ctx.strokeStyle = ink; ctx.globalAlpha = 0.45; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x, y - up); ctx.stroke(); ctx.globalAlpha = 1 }
    placed.push({ left: x - half, right: x + half, top: y - up - height, bottom: y - up })
    tags.push(() => hits.unshift({ agent: a.id, ...pill(x, y - up, lines, style) }))
  }
  for (const tag of tags) tag()
}

function draw(t) {
  const { width, height } = canvas.getBoundingClientRect()
  const dpr = devicePixelRatio || 1
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    if (!camera.own) fit()
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  ctx.save()
  ctx.translate(camera.x, camera.y)
  ctx.scale(camera.zoom, camera.zoom)
  drawFloor(t)
  const busy = new Set([...workers.values()].filter((w) => !w.leaving && !w.path.length && (w.agent.state !== 'idle' && w.agent.state !== 'done')).map((w) => w.station))
  hits = []
  const things = [
    ...world.stations.map((s) => ({ x: s.at[0], y: s.at[1], z: 0, w: s.size[0], d: s.size[1], h: 6, station: s })),
    ...[...workers.values()].map((w) => ({ x: w.x + 0.2, y: w.y + 0.2, z: 0, w: 0.6, d: 0.6, h: 2, worker: w })),
  ]
  for (const thing of drawOrder(things)) {
    if (thing.station) drawStation(thing.station, busy.has(thing.station.id), t)
    else drawWorker(thing.worker, t)
  }
  ctx.restore()
  drawLabels(busy)
  for (const w of workers.values()) { const [x, y] = screen(w.x + 0.5, w.y + 0.5, 0.6); const r = 16 * camera.zoom; hits.unshift({ agent: w.agent.id, left: x - r, right: x + r, top: y - 1.6 * r, bottom: y + 1.4 * r }) }
  for (const s of world.stations) {
    const [x, y] = screen(s.at[0] + s.size[0] / 2, s.at[1] + s.size[1] / 2, 0.5)
    const r = (s.size[0] + s.size[1]) * TILE * 0.4 * camera.zoom
    hits.push({ station: s.id, left: x - r, right: x + r, top: y - r * 0.8, bottom: y + r * 0.5 })
  }
}

let before = performance.now()
function frame(t) {
  if (world) { move(Math.min(0.1, (t - before) / 1000)); draw(t) }
  before = t
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

const STATES = { working: 'works', slow: 'no result yet', waiting: 'waits for you', idle: 'finished its turn', done: 'finished' }
const doing = (a) => a.state === 'slow' ? `${a.detail}. No result for ${ago(a.since)}: slow, or it waits for your permission` : a.detail || 'Thinks'

// Changes a button and does not replace it, so that the keyboard focus stays.
function panel() {
  const shown = snapshot.agents
  const count = (s) => shown.filter((a) => a.state === s).length
  const busy = count('working') + count('slow')
  $('count').textContent = shown.length ? [`${busy} at work`, count('waiting') && `${count('waiting')} waiting for you`, count('idle') && `${count('idle')} ready for new work`, count('done') && `${count('done')} finished`].filter(Boolean).join(', ') : 'No agent works here now. Start one in this project, and it comes in through the door.'
  const depth = (a) => { let n = 0; for (let p = a.parent; p && n < 4; p = shown.find((o) => o.id === p)?.parent) n++; return n }
  const tree = (parent) => shown.filter((a) => (shown.some((o) => o.id === a.parent) ? a.parent : null) === parent).sort((a, b) => (b.state === 'waiting') - (a.state === 'waiting') || (a.state === 'done') - (b.state === 'done')).flatMap((a) => [a, ...tree(a.id)])
  const list = $('agents')
  const rows = tree(null)
  const old = new Map([...list.children].map((li) => [li.dataset.id, li]))
  rows.forEach((a, i) => {
    let li = old.get(a.id)
    if (!li) {
      li = el('li')
      li.dataset.id = a.id
      const b = el('button', null, { className: 'agent' })
      b.append(el('i'), el('b'), el('time'), el('span', null, { className: 'what' }))
      b.onclick = () => choose(chosen?.agent === a.id ? null : { agent: a.id })
      li.append(b)
    }
    old.delete(a.id)
    li.className = `${a.state}${depth(a) ? ' sub' : ''}`
    const b = li.firstChild
    b.setAttribute('aria-pressed', chosen?.agent === a.id)
    b.children[0].style.background = workers.get(a.id)?.shirt ?? 'var(--rule)'
    b.children[1].textContent = a.name
    b.children[2].textContent = ago(a.since)
    b.children[3].textContent = a.state === 'waiting' ? `Waits for you: ${a.detail}` : doing(a)
    if (list.children[i] !== li) list.insertBefore(li, list.children[i] ?? null)
  })
  for (const li of old.values()) li.remove()

  const board = $('tickets')
  board.replaceChildren()
  if (snapshot.factory) {
    const ul = el('ul')
    for (const t of snapshot.factory.tickets) { const li = el('li'); li.append(el('span', t.title), el('span', t.state === 'building' && t.builder ? `building: ${t.builder}` : t.state, { className: 'soft' })); ul.append(li) }
    board.append(el('h2', `Tickets of ${snapshot.factory.run}`), ul)
  }
  detail()
}

function detail() {
  const box = $('detail')
  box.replaceChildren()
  if (chosen?.agent) {
    const a = snapshot.agents.find((x) => x.id === chosen.agent)
    if (!a) return
    const files = Object.entries(a.files)
    box.append(el('h2', a.name), el('p', `${a.role}, ${STATES[a.state]}. ${a.calls} calls since ${clock(a.started)}${a.errors ? `, ${a.errors} with an error` : ''}.`, { className: 'soft' }))
    if (a.state === 'slow') box.append(el('p', doing(a), { className: 'fail' }))
    const changed = files.filter(([, how]) => how === 'edit').map(([f]) => f)
    if (changed.length) { const ul = el('ul'); ul.append(...changed.slice(-12).map((f) => el('p', f))); box.append(el('h2', `Changed files (${changed.length})`), ul) }
    const ul = el('ul')
    for (const r of a.recent) { const li = el('li'); li.append(el('time', clock(r.at)), el('span', r.failed ? `${r.detail} (error)` : r.detail, { className: r.failed ? 'fail' : '' })); ul.append(li) }
    box.append(el('h2', 'Latest actions'), ul)
  } else if (chosen?.station) {
    const s = world.stations.find((x) => x.id === chosen.station)
    if (!s) return
    const here = [...workers.values()].filter((w) => w.station === s.id && !w.leaving)
    box.append(el('h2', s.label), el('p', s.means), el('p', here.length ? `Here now: ${here.map((w) => w.agent.name).join(', ')}` : 'Nobody is here now.', { className: 'soft' }))
    const past = snapshot.agents.flatMap((a) => a.recent.filter((r) => s.does?.includes(r.activity) && !s.code?.length).map((r) => ({ ...r, who: a.name }))).sort((a, b) => b.at - a.at).slice(0, 12)
    if (past.length) { const ul = el('ul'); for (const r of past) { const li = el('li'); li.append(el('time', clock(r.at)), el('span', `${r.who}: ${r.detail}`)); ul.append(li) } box.append(el('h2', 'Latest actions here'), ul) }
  }
}
function choose(next) { chosen = next; panel() }

let said = ''
const events = new EventSource(`/events${location.search.includes('demo') ? '?demo' : ''}`)
events.onmessage = (e) => {
  const next = JSON.parse(e.data)
  clockGap = next.now - Date.now()
  snapshot = next
  const text = JSON.stringify(next.world)
  if (next.world && text !== worldText) { worldText = text; setWorld(next.world) }
  const notes = [next.demo && ['These agents are invented. They show how the world looks.', ''], ...next.problems.map((p) => [p, 'bad'])].filter(Boolean)
  $('banner').replaceChildren(...notes.map(([t, c]) => el('p', t, { className: c })))
  if (!world) return
  place()
  panel()
  const waits = next.agents.filter((a) => a.state === 'waiting').map((a) => a.name).join(', ')
  if (waits !== said) $('say').textContent = (said = waits) ? `Waits for you: ${waits}` : ''
  document.title = waits ? `(!) ${world.title}` : world.title
}
events.onerror = () => { $('banner').replaceChildren(el('p', 'The server does not answer. What you see is old.', { className: 'bad' })) }

const zoom = (by, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) => {
  const next = Math.max(0.35, Math.min(4, camera.zoom * by))
  camera.x = x - (x - camera.x) * next / camera.zoom
  camera.y = y - (y - camera.y) * next / camera.zoom
  Object.assign(camera, { zoom: next, own: true })
}
const hitAt = (x, y) => hits.find((h) => x >= h.left && x <= h.right && y >= h.top && y <= h.bottom)
const pointers = new Map()
let travelled = 0
canvas.onpointerdown = (e) => { pointers.set(e.pointerId, e); travelled = 0; canvas.setPointerCapture(e.pointerId) }
canvas.onpointermove = (e) => {
  const old = pointers.get(e.pointerId)
  if (!old) return canvas.classList.toggle('over', Boolean(hitAt(e.offsetX, e.offsetY)))
  const other = [...pointers.values()].find((p) => p.pointerId !== e.pointerId)
  if (other) zoom(Math.hypot(e.offsetX - other.offsetX, e.offsetY - other.offsetY) / (Math.hypot(old.offsetX - other.offsetX, old.offsetY - other.offsetY) || 1), (e.offsetX + other.offsetX) / 2, (e.offsetY + other.offsetY) / 2)
  else { camera.x += e.offsetX - old.offsetX; camera.y += e.offsetY - old.offsetY }
  travelled += Math.hypot(e.offsetX - old.offsetX, e.offsetY - old.offsetY)
  if (travelled > 5) { camera.own = true; canvas.classList.add('drag') }
  pointers.set(e.pointerId, e)
}
canvas.onpointerup = canvas.onpointercancel = (e) => {
  pointers.delete(e.pointerId)
  canvas.classList.remove('drag')
  if (e.type === 'pointerup' && travelled <= 5) { const h = hitAt(e.offsetX, e.offsetY); choose(h ? (h.agent ? { agent: h.agent } : { station: h.station }) : null) }
}
canvas.onwheel = (e) => { e.preventDefault(); zoom(Math.exp(-e.deltaY / 700), e.offsetX, e.offsetY) }
canvas.onkeydown = (e) => {
  const by = { ArrowLeft: [50, 0], ArrowRight: [-50, 0], ArrowUp: [0, 50], ArrowDown: [0, -50] }[e.key]
  if (by) { camera.x += by[0]; camera.y += by[1]; camera.own = true } else if (e.key === '+' || e.key === '=') zoom(1.2)
  else if (e.key === '-') zoom(1 / 1.2)
  else if (e.key === 'Escape') choose(null)
  else return
  e.preventDefault()
}
$('fit').onclick = fit
$('in').onclick = () => zoom(1.25)
$('out').onclick = () => zoom(0.8)
Object.assign(window, { visualizeWork: { workers, activities: ACTIVITIES } })

// The rules of a world: which place an agent goes to, where it stands, how it walks, and what is wrong with a world file.
// The page and the server both use this file, so it uses nothing from Node and nothing from the browser.

export const ACTIVITIES = {
  read: 'reads or searches the code',
  edit: 'changes files',
  test: 'runs tests, linters or a build',
  run: 'runs another command',
  web: 'searches or opens the web',
  plan: 'plans, or loads a skill',
  delegate: 'starts or messages another agent',
  ship: 'commits, pushes or opens a pull request',
  tool: 'uses another tool',
  wait: 'waits for its own agents or a timer',
  ask: 'waits for you',
  rest: 'finished its turn',
  think: 'thinks, or writes text',
}
export const HATS = ['none', 'cap', 'chef', 'helmet']
export const EFFECTS = ['none', 'steam', 'sparks', 'blink']
const COLOURS = ['sky', 'floor', 'line', 'ink', 'paper', 'accent']

const inFolder = (file, folder) => folder === '.' ? !file.includes('/') : file === folder || file.startsWith(`${folder.replace(/\/$/, '')}/`)

// The first station that fits wins. An agent that thinks stays where it is, unless a station has "think".
export function stationFor(world, { activity, file }, current = null) {
  const fits = (s) => (!s.does?.length || s.does.includes(activity)) && (!s.code?.length || (file && s.code.some((c) => inFolder(file, c))))
  if (activity === 'think') return world.stations.find((s) => s.does?.includes('think') && fits(s))?.id ?? current ?? stationFor(world, { activity: 'rest' })
  return world.stations.find(fits)?.id ?? current
}

const key = (x, y) => `${x},${y}`
export function blockedCells(world) {
  const cells = new Set()
  for (const { at: [x, y], size: [w, d] } of world.stations) for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) cells.add(key(x + i, y + j))
  return cells
}

// Free cells where a worker can stand: in front of the station first, then at its right side, because both sides are visible.
export function spots(world, station, blocked = blockedCells(world)) {
  const { at: [x, y], size: [w, d] } = station
  const free = ([a, b]) => a >= 0 && b >= 0 && a < world.size[0] && b < world.size[1] && !blocked.has(key(a, b))
  const row = (n) => Array.from({ length: w }, (_, i) => [x + i, y + d + n])
  const side = Array.from({ length: d }, (_, j) => [x + w, y + j])
  return [...row(0), ...side, ...row(1)].filter(free)
}

export function route(world, from, to, blocked = blockedCells(world)) {
  const goal = key(...to)
  const before = new Map([[key(...from), null]])
  const queue = [from]
  while (queue.length && !before.has(goal)) {
    const [x, y] = queue.shift()
    for (const next of [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]]) {
      const [a, b] = next
      if (a < 0 || b < 0 || a >= world.size[0] || b >= world.size[1] || blocked.has(key(a, b)) || before.has(key(a, b))) continue
      before.set(key(a, b), [x, y])
      queue.push(next)
    }
  }
  if (!before.has(goal)) return null
  const path = []
  for (let c = to; c; c = before.get(key(...c))) path.unshift(c)
  return path
}

// Back to front for boxes { x, y, z, w, d, h } that do not overlap.
export function drawOrder(boxes) {
  const behind = (a, b) => a.x + a.w <= b.x + 1e-6 || a.y + a.d <= b.y + 1e-6 || a.z + a.h <= b.z + 1e-6
  const left = boxes.map((_, i) => i)
  const out = []
  while (left.length) {
    let pick = left.findIndex((i) => left.every((j) => i === j || !behind(boxes[j], boxes[i]) || behind(boxes[i], boxes[j])))
    if (pick < 0) pick = 0
    out.push(boxes[left.splice(pick, 1)[0]])
  }
  return out
}

const HEX = /^#[0-9a-f]{6}$/i
const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

export function worldProblems(world) {
  const out = []
  const int = (n) => Number.isInteger(n)
  const pair = (v) => Array.isArray(v) && v.length === 2 && v.every(int)
  if (!world || typeof world !== 'object') return ['The world is not a JSON object.']
  if (!world.title) out.push('"title" is missing.')
  for (const c of COLOURS) if (!HEX.test(world.style?.[c] ?? '')) out.push(`style.${c} must be a colour such as "#aabbcc".`)
  if (!out.length && contrast(world.style.ink, world.style.paper) < 4.5) out.push('style.ink on style.paper is hard to read. The contrast must be 4.5 or more.')
  if (!HATS.includes(world.worker?.hat ?? 'none')) out.push(`worker.hat must be one of: ${HATS.join(', ')}.`)
  if (world.worker?.hatColour && !HEX.test(world.worker.hatColour)) out.push('worker.hatColour must be a colour such as "#aabbcc".')
  if (!['project', 'all'].includes(world.show?.agents ?? 'project')) out.push('show.agents must be "project" or "all".')
  if (!['work', 'tools'].includes(world.show?.detail ?? 'work')) out.push('show.detail must be "work" or "tools".')
  if (!pair(world.size) || Math.min(...world.size) < 4 || Math.max(...world.size) > 40) return [...out, '"size" must be two whole numbers from 4 to 40.']
  if (!Array.isArray(world.stations) || !world.stations.length) return [...out, '"stations" is empty.']

  const ids = new Set()
  const cells = new Map()
  let shapes = true
  for (const s of world.stations) {
    const name = `Station "${s?.id}"`
    if (!s?.id || ids.has(s.id)) { out.push(`${name}: each station needs its own "id".`); shapes = false; continue }
    ids.add(s.id)
    if (!s.label) out.push(`${name}: "label" is missing.`)
    if (!s.means) out.push(`${name}: "means" is missing. It tells the user what the place stands for.`)
    for (const a of s.does ?? []) if (!ACTIVITIES[a]) out.push(`${name}: "${a}" is not an activity. Use: ${Object.keys(ACTIVITIES).join(', ')}.`)
    if (!EFFECTS.includes(s.busy ?? 'none')) out.push(`${name}: "busy" must be one of: ${EFFECTS.join(', ')}.`)
    if (!pair(s.at) || !pair(s.size) || Math.min(...s.size) < 1) { out.push(`${name}: "at" and "size" must be two whole numbers.`); shapes = false; continue }
    const [x, y] = s.at, [w, d] = s.size
    if (x < 0 || y < 0 || x + w > world.size[0] || y + d > world.size[1]) { out.push(`${name} is not inside the floor.`); shapes = false }
    for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
      const other = cells.get(key(x + i, y + j))
      if (other && other !== s.id) { out.push(`${name} stands on "${other}".`); shapes = false; i = w; break }
      cells.set(key(x + i, y + j), s.id)
    }
    if (!s.blocks?.length) out.push(`${name}: "blocks" is empty, so nobody can see it.`)
    for (const [i, b] of (s.blocks ?? []).entries()) {
      const good = Array.isArray(b) && b.length === 7 && b.slice(0, 6).every((n) => Number.isFinite(n) && n >= 0) && HEX.test(b[6])
      if (!good) out.push(`${name}: block ${i + 1} must be [x, y, z, width, depth, height, "#aabbcc"].`)
      else if (b[0] + b[3] > w + 1e-6 || b[1] + b[4] > d + 1e-6) out.push(`${name}: block ${i + 1} is wider than the station.`)
      else if (b[2] + b[5] > 6) out.push(`${name}: block ${i + 1} is higher than 6, and hides what is behind it.`)
    }
  }
  for (const b of world.belts ?? []) for (const id of b) if (!ids.has(id)) out.push(`belts: there is no station "${id}".`)
  if (!pair(world.door)) return [...out, '"door" must be two whole numbers.']
  if (!shapes) return out

  if (world.door[0] >= world.size[0] || world.door[1] >= world.size[1] || Math.min(...world.door) < 0 || cells.has(key(...world.door))) return [...out, 'The door must be on a free cell of the floor.']
  const blocked = blockedCells(world)
  for (const s of world.stations) if (!spots(world, s, blocked).some((c) => route(world, world.door, c, blocked))) out.push(`Station "${s.id}": no worker can get there. Leave a free cell in front of it (larger y) or at its right (larger x).`)
  for (const a of Object.keys(ACTIVITIES)) if (a !== 'think' && !stationFor(world, { activity: a, file: null })) out.push(`No station takes "${a}" (${ACTIVITIES[a]}) when no file is known. Add it to a station that has no "code".`)
  return out
}

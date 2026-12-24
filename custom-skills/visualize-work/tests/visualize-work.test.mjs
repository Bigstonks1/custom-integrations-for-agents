import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { ACTIVITIES, drawOrder, route, spots, stationFor, worldProblems } from '../layout.mjs'
import { Agent, createDemo, createReader, inside, shellActivity, toolActivity } from '../reader.mjs'
import { folders } from '../work.mjs'
import { WORLDS } from '../worlds.mjs'

const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'work.mjs')
const temp = (t) => {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), 'visualize work ')))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))
  return dir
}
const START = Date.parse('2026-12-01T10:00:00Z')
const at = (s) => new Date(START + s * 1000).toISOString()
const use = (s, id, name, input, cwd) => ({ type: 'assistant', timestamp: at(s), cwd, message: { stop_reason: 'tool_use', content: [{ type: 'tool_use', id, name, input }] } })
const result = (s, id, is_error = false) => ({ type: 'user', timestamp: at(s), message: { content: [{ type: 'tool_result', tool_use_id: id, is_error }] } })
const end = (s) => ({ type: 'assistant', timestamp: at(s), message: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Done.' }] } })
const lines = (...records) => records.map((r) => `${JSON.stringify(r)}\n`).join('')

// A project with one open session, and a clock that the test moves.
function machine(t, options = {}) {
  const dir = temp(t)
  const root = join(dir, 'app'), claude = join(dir, 'claude')
  const folder = join(claude, 'projects', root.replace(/[^a-zA-Z0-9]/g, '-'))
  for (const d of [join(root, 'src'), join(folder, 's1', 'subagents'), join(claude, 'sessions')]) mkdirSync(d, { recursive: true })
  writeFileSync(join(root, 'src', 'a.js'), '')
  const open = (status) => writeFileSync(join(claude, 'sessions', '1.json'), JSON.stringify({ pid: process.pid, sessionId: 's1', cwd: root, status }))
  open('busy')
  const time = { now: START + 60_000 }
  const poll = createReader({ root, claude, clock: () => time.now, ...options })
  return { root, claude, folder, open, time, main: join(folder, 's1.jsonl'), sub: (id) => join(folder, 's1', 'subagents', `agent-${id}`), look: (seconds = 2) => { time.now += seconds * 1000; return poll().agents } }
}

test('each start world is correct, also for a project with no folders or with many', () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ name: `packages/p${i}`, files: 30 - i }))
  for (const [name, { make }] of Object.entries(WORLDS)) for (const f of [[], many]) assert.deepEqual(worldProblems(make(f)), [], name)
})

test('a world with a fault gets a message that names it', () => {
  const broken = (change) => { const w = WORLDS.restaurant.make([]); change(w); return worldProblems(w).join('\n') }
  assert.match(broken((w) => { w.stations = w.stations.filter((s) => s.id !== 'guest') }), /No station takes "ask"/)
  assert.match(broken((w) => { w.stations[1].at = [2, 1] }), /"prep" stands on "pantry"/)
  assert.match(broken((w) => { w.stations[0].at = [16, 1] }), /not inside the floor/)
  assert.match(broken((w) => { w.style.ink = '#fff0f0' }), /hard to read/)
  assert.match(broken((w) => { w.stations[0].blocks[0][3] = 9 }), /wider than the station/)
  assert.match(broken((w) => { w.door = [1, 1] }), /door must be on a free cell/)
  assert.match(broken((w) => { w.belts.push(['stove', 'moon']) }), /no station "moon"/)
  assert.match(broken((w) => { w.stations[0].does = ['reads'] }), /"reads" is not an activity/)
  const wall = { id: 'wall', label: 'Wall', means: 'x', does: ['read'], blocks: [[0, 0, 0, 1, 1, 1, '#000000']] }
  assert.match(broken((w) => { w.stations.push({ ...wall, at: [0, 7], size: [17, 1] }) }), /no worker can get there/)
  assert.deepEqual(worldProblems(null), ['The world is not a JSON object.'])
})

test('an agent goes to the folder where it works, and stays there while it thinks', () => {
  const town = WORLDS.town.make([{ name: 'src', files: 5 }, { name: 'src-old', files: 2 }])
  assert.equal(stationFor(town, { activity: 'edit', file: 'src/a.js' }), 'code-src')
  assert.equal(stationFor(town, { activity: 'read', file: 'src-old/a.js' }), 'code-src-old')
  assert.equal(stationFor(town, { activity: 'read', file: 'other/a.js' }), 'crossroads')
  assert.equal(stationFor(town, { activity: 'test', file: 'src/a.js' }), 'inspector')
  assert.equal(stationFor(town, { activity: 'think', file: null }, 'code-src'), 'code-src')
})

test('workers walk around the stations, and boxes are drawn from back to front', () => {
  const world = WORLDS.restaurant.make([])
  const path = route(world, world.door, spots(world, world.stations[0])[0])
  const solid = (x, y) => world.stations.some((s) => x >= s.at[0] && x < s.at[0] + s.size[0] && y >= s.at[1] && y < s.at[1] + s.size[1])
  assert.ok(path.length > 10 && path.every(([x, y]) => !solid(x, y)))
  assert.ok(path.slice(1).every(([x, y], i) => Math.abs(x - path[i][0]) + Math.abs(y - path[i][1]) === 1))
  const [back, front, above] = [{ x: 0, y: 0, z: 0, w: 1, d: 1, h: 1 }, { x: 0, y: 1, z: 0, w: 1, d: 1, h: 1 }, { x: 0, y: 0, z: 1, w: 1, d: 1, h: 1 }]
  const order = drawOrder([above, front, back])
  assert.equal(order[0], back)
})

test('a shell command counts as what it does', () => {
  const cases = { 'cd app && npm test': 'test', 'git -C x status': 'run', 'git status && git commit -m "x"': 'ship', 'cat a.js 2>/dev/null | head': 'read', "sed -i 's/a/b/' a.js": 'edit', 'echo hi > a.txt': 'edit', "cat > a.js <<'E'\nnpm test\nE": 'edit', 'grep -n "git push" a.sh': 'read', 'curl https://x.dev': 'web', 'node server.js': 'run', 'FOO=1 npx vitest run': 'test', 'node --test a.mjs': 'test', 'ls >&2': 'read' }
  for (const [command, activity] of Object.entries(cases)) assert.equal(shellActivity(command), activity, command)
  assert.deepEqual(['Read', 'Write', 'Agent', 'AskUserQuestion', 'mcp__db__query', 'mcp__playwright__browser_click'].map((n) => toolActivity(n)), ['read', 'edit', 'delegate', 'ask', 'tool', 'web'])
})

test('a command line with a secret does not reach the page', () => {
  const agent = new Agent({ id: 'a' }, [tmpdir()])
  agent.add(use(0, '1', 'Bash', { command: 'API_KEY=hunter2 deploy --token hunter3 now' }))
  agent.add(use(1, '2', 'WebFetch', { url: 'https://x.dev/a?key=hunter4' }))
  assert.doesNotMatch(JSON.stringify(agent.view(START, 'work')), /hunter/)
})

test('a session goes from work to a question to the end of its turn', (t) => {
  const m = machine(t)
  writeFileSync(m.main, lines({ type: 'ai-title', aiTitle: 'Fix the login' }, use(58, '1', 'Edit', { file_path: join(m.root, 'src', 'a.js') }, m.root)))
  const [a] = m.look()
  assert.deepEqual([a.name, a.state, a.activity, a.file, a.files], ['Fix the login', 'working', 'edit', 'src/a.js', { 'src/a.js': 'edit' }])
  appendFileSync(m.main, lines(result(63, '1', true), use(64, '2', 'AskUserQuestion', { questions: [{ question: 'Which one?' }] })))
  const [b] = m.look()
  assert.deepEqual([b.state, b.activity, b.detail, b.errors, b.recent[1].failed], ['waiting', 'ask', 'Which one?', 1, true])
  appendFileSync(m.main, lines(result(66, '2'), end(67)))
  m.open('idle')
  assert.deepEqual([m.look()[0].state, m.look()[0].activity], ['idle', 'rest'])
})

test('a record that is half written is read when the rest arrives', (t) => {
  const m = machine(t)
  const text = lines(use(58, '1', 'Read', { file_path: join(m.root, 'src', 'a.js') }, m.root), { type: 'ai-title', aiTitle: 'Größe' })
  const bytes = Buffer.from(text), cut = bytes.indexOf('ö') + 1
  writeFileSync(m.main, bytes.subarray(0, cut))
  assert.equal(m.look()[0].activity, 'read')
  appendFileSync(m.main, bytes.subarray(cut))
  assert.equal(m.look()[0].name, 'Größe')
})

test('subagents have their task as a name, know their parent, and leave after they finish', (t) => {
  const m = machine(t)
  writeFileSync(m.main, lines(use(50, '1', 'Agent', { description: 'Find the bug' }, m.root)))
  writeFileSync(`${m.sub('b')}.jsonl`, lines(use(55, '2', 'Grep', { pattern: 'x' }, m.root)))
  const meta = (extra) => writeFileSync(`${m.sub('b')}.meta.json`, JSON.stringify({ agentType: 'Explore', description: 'Find the bug', ...extra }))
  meta()
  const sub = m.look()[1]
  assert.deepEqual([sub.name, sub.role, sub.parent, sub.state], ['Find the bug', 'Explore', 's1', 'working'])
  meta({ finished: true })
  assert.deepEqual([m.look()[1].state, m.look()[1].gone], ['done', false])
  assert.equal(m.look(60)[1].gone, true)
})

test('a call with no result for a long time is shown as slow, but not a call that waits for agents', (t) => {
  const m = machine(t)
  writeFileSync(m.main, lines(use(58, '1', 'Bash', { command: 'deploy', description: 'Deploy' }, m.root)))
  assert.equal(m.look()[0].state, 'working')
  assert.equal(m.look(120)[0].state, 'slow')
  appendFileSync(m.main, lines(result(200, '1'), use(201, '2', 'Yield', {})))
  assert.equal(m.look(200)[0].state, 'working')
})

test('agents of a different project are not shown, unless the user wants all', (t) => {
  for (const [agents, count] of [['project', 0], ['all', 1]]) {
    const m = machine(t, { agents })
    // The folder name of app-two starts with the folder name of app.
    const other = join(`${m.folder}-two`)
    mkdirSync(other)
    writeFileSync(join(m.claude, 'sessions', '1.json'), JSON.stringify({ pid: process.pid, sessionId: 's9', cwd: `${m.root}-two`, status: 'busy' }))
    writeFileSync(join(other, 's9.jsonl'), lines(use(58, '1', 'Read', { file_path: 'x' }, `${m.root}-two`)))
    assert.equal(m.look().length, count, agents)
  }
})

test('with the detail "tools", no file, task or command leaves the reader', (t) => {
  const m = machine(t, { detail: 'tools' })
  writeFileSync(m.main, lines({ type: 'ai-title', aiTitle: 'Private title' }, use(58, '1', 'Edit', { file_path: join(m.root, 'src', 'a.js') }, m.root)))
  const text = JSON.stringify(m.look())
  assert.match(text, /"detail":"Edit"/)
  assert.doesNotMatch(text, /Private|a\.js/)
})

test('a file in a worktree inside the project belongs to its own folder', () => {
  const root = join(tmpdir(), 'app'), tree = join(root, '.factory', 'worktrees', 'r1', '01-search')
  assert.equal(inside([root, tree], join(tree, 'src', 'a.js')), 'src/a.js')
  assert.equal(inside([root, tree], join(root, 'src', 'a.js')), 'src/a.js')
  assert.equal(inside([root, tree], join(tmpdir(), 'other', 'a.js')), null)
})

test('the tickets of an active factory run are read', (t) => {
  const m = machine(t)
  const run = join(m.root, '.factory', 'runs', 'r1')
  mkdirSync(run, { recursive: true })
  writeFileSync(join(run, 'run.json'), JSON.stringify({ id: 'r1', finished: null, tickets: [{ id: '01', title: 'Search', state: 'building', builder: 'Bo' }] }))
  const { factory } = createReader({ root: m.root, claude: m.claude })()
  assert.deepEqual(factory, { run: 'r1', tickets: [{ id: '01', title: 'Search', state: 'building', builder: 'Bo', blockedBy: [] }] })
})

test('the demo uses only activities that a world knows', () => {
  let now = START
  const demo = createDemo({ files: ['src/a.js'], clock: () => now })
  for (let i = 0; i < 40; i++) { now += 5000; for (const a of demo().agents) assert.ok(ACTIVITIES[a.activity], a.activity) }
})

test('a folder that holds nearly all files is opened', () => {
  const files = ['README.md', ...['api', 'ui', 'db'].flatMap((d) => Array.from({ length: 9 }, (_, i) => `src/${d}/${i}.js`))]
  assert.deepEqual(folders(files).map((f) => f.name), ['src/api', 'src/ui', 'src/db', '.'])
})

test('the commands write a world, and do not replace a changed one', (t) => {
  const project = temp(t)
  const run = (...args) => spawnSync(process.execPath, [script, ...args, '--project', project], { encoding: 'utf8' })
  assert.equal(run('check').status, 1)
  assert.equal(run('new', 'restaurant').status, 0)
  assert.equal(run('check').status, 0)
  const again = run('new', 'town')
  assert.equal(again.status, 1)
  assert.match(again.stderr, /--force/)
  assert.equal(JSON.parse(readFileSync(join(project, '.visualize-work', 'world.json'), 'utf8')).title, 'The Kitchen')
})

test('the server shows a corrected world at once, only reads, and refuses other hosts', async (t) => {
  const project = temp(t)
  const file = join(project, '.visualize-work', 'world.json')
  spawnSync(process.execPath, [script, 'new', 'restaurant', '--project', project])
  const port = 21000 + (process.pid % 20000)
  const server = spawn(process.execPath, [script, 'listen', '--project', project, '--port', String(port)], { env: { ...process.env, CLAUDE_CONFIG_DIR: join(project, 'none') } })
  const closed = new Promise((r) => server.on('close', r))
  t.after(async () => { server.kill(); await closed })
  const ask = (path, options = {}) => new Promise((done) => {
    const r = request({ host: '127.0.0.1', port, path, ...options }, (res) => { let body = ''; res.on('data', (c) => (body += c)).on('end', () => done({ status: res.statusCode, body })) })
    r.on('error', () => done(null)).end()
  })
  for (let i = 0; i < 100 && !(await ask('/root')); i++) await new Promise((r) => setTimeout(r, 50))
  assert.match((await ask('/')).body, /page\.js/)
  assert.equal((await ask('/', { headers: { host: 'evil.example' } })).status, 403)
  assert.equal((await ask('/stop', { method: 'POST' })).status, 405)
  assert.equal((await ask('/..%2fwork.mjs')).status, 404)

  const seen = []
  const stream = request({ host: '127.0.0.1', port, path: '/events' }, (res) => { let text = ''; res.on('data', (c) => { text += c; const parts = text.split('\n\n'); text = parts.pop(); seen.push(...parts.map((p) => JSON.parse(p.slice(6)))) }) })
  stream.on('error', () => {}).end()
  t.after(() => stream.destroy())
  const until = async (fits) => { for (let i = 0; i < 100; i++) { const hit = seen.find(fits); if (hit) return hit; await new Promise((r) => setTimeout(r, 50)) } assert.fail('The page did not get it.') }
  await until((s) => s.world.title === 'The Kitchen' && !s.demo)
  const world = JSON.parse(readFileSync(file, 'utf8'))
  writeFileSync(file, '{')
  assert.equal((await until((s) => s.problems.length)).world.title, 'The Kitchen')
  writeFileSync(file, JSON.stringify({ ...world, title: 'Night shift' }))
  await until((s) => s.world.title === 'Night shift' && !s.problems.length)
  await ask('/stop', { method: 'POST', headers: { 'x-visualize-work': '1' } })
  await closed
  assert.ok(existsSync(file))
})

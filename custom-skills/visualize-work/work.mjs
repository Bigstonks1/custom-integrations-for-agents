#!/usr/bin/env node
// Shows the agents of a project as workers in a small world, while they work. Node 18+, no packages.
//
//   facts                 what the project has: folders, open sessions, worktrees, a factory run
//   new <world> [--force] write a start world to .visualize-work/world.json: restaurant, assembly-line, town
//   check                 what is wrong with world.json
//   status                the agents as text, without a page
//   serve                 print the address of the page, and start its server if it does not run
//   stop                  stop that server
//
// Add --project <folder> for a different project. The server reads, and never controls an agent. Only this machine can open it.
// It stops itself when no page was open for 30 minutes.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { ACTIVITIES, stationFor, worldProblems } from './layout.mjs'
import { createDemo, createReader, worktrees } from './reader.mjs'
import { WORLDS } from './worlds.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const { values: o, positionals: [command, name] } = parseArgs({ allowPositionals: true, options: { project: { type: 'string' }, force: { type: 'boolean' }, port: { type: 'string' } } })
const given = resolve(o.project ?? '.')
const git = (...args) => { const r = spawnSync('git', args, { cwd: given, encoding: 'utf8', windowsHide: true, maxBuffer: 1e8 }); return r.status === 0 ? r.stdout.trim() : null }
const root = resolve(git('rev-parse', '--show-toplevel') ?? given)
const claude = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
const worldFile = join(root, '.visualize-work', 'world.json')
const PORTS = Array.from({ length: 20 }, (_, i) => 4870 + i)

const projectFiles = () => (git('-C', root, 'ls-files', '--cached', '--others', '--exclude-standard') ?? '').split('\n').filter((f) => f && !f.startsWith('.visualize-work/'))

// The folders that hold most files. One that holds nearly everything is opened, because one house for the whole code shows nothing.
export function folders(files) {
  const count = (prefix) => {
    const n = new Map()
    for (const f of files) if (f.startsWith(prefix)) {
      const rest = f.slice(prefix.length)
      const top = rest.includes('/') ? prefix + rest.split('/')[0] : prefix.slice(0, -1) || '.'
      n.set(top, (n.get(top) ?? 0) + 1)
    }
    return n
  }
  let all = count('')
  for (let i = 0; i < 3; i++) {
    const [top, n] = [...all].sort((a, b) => b[1] - a[1])[0] ?? []
    const inner = top && top !== '.' ? count(`${top}/`) : new Map()
    if (!n || n < files.length * 0.6 || inner.size < 2) break
    all.delete(top)
    all = new Map([...all, ...inner])
  }
  return [...all].map(([name, files]) => ({ name, files })).sort((a, b) => b.files - a.files)
}

function readWorld() {
  if (!existsSync(worldFile)) return { problems: [`There is no ${worldFile}. Run: new <${Object.keys(WORLDS).join('|')}>`] }
  try {
    const world = JSON.parse(readFileSync(worldFile, 'utf8').replace(/^\uFEFF/, ''))
    return { world, problems: worldProblems(world) }
  } catch (e) { return { problems: [`world.json is not JSON: ${e.message}`] } }
}
const reader = (world) => createReader({ root, claude, agents: world?.show?.agents, detail: world?.show?.detail })

const ask = (port, path, method = 'GET') => new Promise((done) => {
  const r = request({ host: '127.0.0.1', port, path, method, timeout: 700, headers: method === 'POST' ? { 'x-visualize-work': '1' } : {} }, (res) => {
    let body = ''
    res.on('data', (c) => (body += c)).on('end', () => { try { done(JSON.parse(body)) } catch { done({}) } })
  })
  r.on('error', () => done(null)).on('timeout', () => { r.destroy(); done({}) }).end()
})
const running = async () => (await Promise.all(PORTS.map(async (port) => ({ port, answer: await ask(port, '/root') }))))

const commands = {
  facts() {
    const files = projectFiles()
    const top = folders(files)
    const { agents, factory } = createReader({ root, claude })()
    console.log([`Project: ${root}`, `Files: ${files.length}`, 'Folders with the most files:', ...top.slice(0, 12).map((f) => `  ${f.name}  ${f.files}`),
      `Worktrees: ${worktrees(root).length - 1} more`, `Agents now: ${agents.filter((a) => !a.gone).length}`, `Factory run: ${factory ? `${factory.run}, ${factory.tickets.length} tickets` : 'none'}`,
      `World: ${existsSync(worldFile) ? worldFile : 'none'}`].join('\n'))
  },
  new() {
    const kind = WORLDS[name]
    if (!kind) return fail(`Name a start world: ${Object.keys(WORLDS).join(', ')}.`)
    if (existsSync(worldFile) && !o.force) return fail(`${worldFile} exists. Change it, or add --force to replace it.`)
    mkdirSync(dirname(worldFile), { recursive: true })
    const text = JSON.stringify(kind.make(folders(projectFiles())), null, 2).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (_, inner) => `[${inner.replace(/\s*\n\s*/g, ' ')}]`)
    writeFileSync(worldFile, `${text}\n`)
    console.log(`Written: ${worldFile}`)
  },
  check() {
    const { world, problems } = readWorld()
    if (problems.length) return fail(problems.join('\n'))
    console.log(`The world is correct. Where each activity happens, when no file is known:\n${Object.entries(ACTIVITIES).map(([a, text]) => `  ${a.padEnd(9)} ${(a === 'think' && !world.stations.some((s) => s.does?.includes('think')) ? '(stays where it is)' : world.stations.find((s) => s.id === stationFor(world, { activity: a })).label).padEnd(20)} ${text}`).join('\n')}`)
  },
  status() {
    const { agents } = reader(readWorld().world)()
    const shown = agents.filter((a) => !a.gone)
    console.log(shown.length ? shown.map((a) => `${a.parent ? '  ' : ''}${a.name} [${a.role}] ${a.state}: ${a.detail || 'thinks'}`).join('\n') : 'No agent works in this project now.')
  },
  async serve() {
    const { problems } = readWorld()
    if (problems.length) return fail(problems.join('\n'))
    const all = await running()
    const ours = all.find((p) => p.answer?.root === root)
    if (ours) return console.log(`http://localhost:${ours.port}/   (invented agents: http://localhost:${ours.port}/?demo)`)
    for (const { port } of all.filter((p) => p.answer === null)) {
      spawn(process.execPath, [fileURLToPath(import.meta.url), 'listen', '--project', root, '--port', String(port)], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 100))
        if ((await ask(port, '/root'))?.root === root) return console.log(`http://localhost:${port}/   (invented agents: http://localhost:${port}/?demo)`)
      }
    }
    fail(`No server could start on the ports ${PORTS[0]} to ${PORTS.at(-1)}.`)
  },
  async stop() {
    const ours = (await running()).find((p) => p.answer?.root === root)
    if (!ours) return console.log('No server runs for this project.')
    await ask(ours.port, '/stop', 'POST')
    console.log('The server stopped.')
  },
  listen() {
    const port = Number(o.port)
    const local = new Set([`localhost:${port}`, `127.0.0.1:${port}`])
    const pages = new Map([['/', ['page.html', 'text/html; charset=utf-8']], ['/page.js', ['page.js', 'text/javascript']], ['/layout.mjs', ['layout.mjs', 'text/javascript']]])
    const clients = new Set()
    let version = null, current = readWorld(), live = reader(current.world), shown = current.world
    const demo = createDemo({ files: projectFiles().slice(0, 400) })
    let lastOpen = Date.now()

    const refresh = () => {
      let at = null
      try { at = statSync(worldFile).mtimeMs } catch {}
      if (at === version) return
      version = at
      current = readWorld()
      if (!current.problems.length) { shown = current.world; live = reader(shown) }
    }
    const send = () => {
      refresh()
      if (clients.size) lastOpen = Date.now()
      else if (Date.now() - lastOpen > 30 * 60_000) process.exit(0)
      const data = {}
      for (const c of clients) {
        data[c.demo] ??= (() => {
          try { return JSON.stringify({ world: shown, problems: current.problems, demo: c.demo, now: Date.now(), ...(c.demo ? demo() : live()) }) } catch (e) { return JSON.stringify({ world: shown, problems: [`The session files could not be read: ${e.message}`], demo: c.demo, now: Date.now(), agents: [], factory: null }) }
        })()
        c.res.write(`data: ${data[c.demo]}\n\n`)
      }
    }
    createServer((req, res) => {
      const reply = (code, type, body) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; frame-ancestors 'none'" }); res.end(body) }
      // A different Host is a different site that points its name at this machine.
      if (!local.has(req.headers.host)) return reply(403, 'text/plain', 'Only this machine.')
      const url = new URL(req.url, 'http://x')
      if (req.method === 'POST' && url.pathname === '/stop' && req.headers['x-visualize-work']) { reply(200, 'application/json', '{}'); return setTimeout(() => process.exit(0), 50) }
      if (req.method !== 'GET') return reply(405, 'text/plain', 'This server only reads.')
      if (url.pathname === '/root') return reply(200, 'application/json', JSON.stringify({ root }))
      if (url.pathname === '/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
        const client = { res, demo: url.searchParams.has('demo') }
        clients.add(client)
        req.on('close', () => clients.delete(client))
        return send()
      }
      const page = pages.get(url.pathname)
      return page ? reply(200, page[1], readFileSync(join(here, page[0]))) : reply(404, 'text/plain', 'Not found.')
    }).on('error', () => process.exit(1)).listen(port, '127.0.0.1')
    setInterval(send, 500)
  },
}
function fail(message) { console.error(message); process.exitCode = 1 }

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (commands[command]) await commands[command]()
  else fail(`Use: node work.mjs ${Object.keys(commands).filter((c) => c !== 'listen').join(' | ')}`)
}

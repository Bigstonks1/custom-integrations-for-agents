// Reads what Claude Code writes on this machine while it works, and turns it into a list of agents. It only reads.
//
//   <claude>/projects/<folder>/<session>.jsonl                      the main agent of a session
//   <claude>/projects/<folder>/<session>/subagents/agent-*.jsonl    its subagents, each with a .meta.json
//   <claude>/sessions/<pid>.json                                    the sessions that are open now
//
// These files are not a public format of Claude Code. A field that is missing makes an agent less exact, and stops nothing.
import { spawnSync } from 'node:child_process'
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs'
import { basename, isAbsolute, join, relative, resolve } from 'node:path'

const TAIL = 4 * 1024 * 1024 // a session file can have 60 MB. Its end says what happens now
const RECENT = 5 * 60_000 // a session with no open process, for example `claude -p`, counts for this time after its last record
const SLOW = 90_000
const LEAVE = 45_000 // a finished subagent stays in the world for this time

const TOOLS = {
  Read: 'read', Glob: 'read', Grep: 'read', LSP: 'read', NotebookRead: 'read',
  Edit: 'edit', Write: 'edit', MultiEdit: 'edit', NotebookEdit: 'edit',
  WebSearch: 'web', WebFetch: 'web',
  Agent: 'delegate', Task: 'delegate', SendMessage: 'delegate',
  TodoWrite: 'plan', TaskCreate: 'plan', TaskUpdate: 'plan', TaskList: 'plan', TaskGet: 'plan', EnterPlanMode: 'plan', Skill: 'plan', ToolSearch: 'plan',
  AskUserQuestion: 'ask', ExitPlanMode: 'ask',
  Yield: 'wait', Monitor: 'wait', TaskOutput: 'wait', ScheduleWakeup: 'wait',
}
const SHELL = [
  ['ship', /^(git (commit|push|merge|tag)|gh (pr|release) )/],
  ['test', /^((npm|pnpm|yarn|bun)( run)? (t|test|check|lint|build|typecheck)\b|npx (tsc|vitest|jest|eslint|playwright)|(node|bun|deno) (--)?test\b|vitest|jest|pytest|python3? -m (pytest|unittest)|tsc|eslint|ruff|mypy|(cargo|go|dotnet|mvn|gradle|make) (test|check|build|vet|clippy|lint))/],
  ['edit', /^(sed -i|tee|rm|mv|cp|mkdir|touch|patch|git (apply|checkout|restore|add|rm|mv)|Set-Content|Out-File|New-Item|Remove-Item|Move-Item|Copy-Item)\b|(^|[^0-9&>-])>>?\s*(?!&|\/dev\/|\$null|NUL)[\w."'$~/]/],
  ['web', /^(curl|wget|Invoke-WebRequest|iwr|gh (api|search))\b/],
  ['read', /^(cat|ls|head|tail|less|grep|rg|find|fd|sed -n|awk|wc|tree|stat|diff|git (log|diff|status|show|blame|grep|ls-files)|Get-Content|Get-ChildItem|Select-String)\b/],
]

const withoutText = (command) => command.replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?(\n\s*\2(?=\s|$)|$)/g, '$3\n')
export function shellActivity(command) {
  const parts = withoutText(command).replace(/'[^']*'|"(\\.|[^"\\])*"/g, 'Q').split(/&&|\|\||[;|\n]/).map((p) => p.trim().replace(/^(\w+=\S*\s+)+|^(timeout \S+|sudo|time)\s+/, '')).filter((p) => p && !/^(cd|echo|export|set|true)\b[^>]*$/.test(p))
  return SHELL.find(([, pattern]) => parts.some((p) => pattern.test(p)))?.[0] ?? 'run'
}

export function toolActivity(name, input = {}) {
  if (name === 'Bash' || name === 'PowerShell') return shellActivity(String(input?.command ?? ''))
  return TOOLS[name] ?? (/browser|chrome|playwright|fetch|search/i.test(name) ? 'web' : 'tool')
}

// Says what a call does without its arguments, because a command line can hold a password.
function describe(name, input, file) {
  if (file) return `${name === 'Bash' || name === 'PowerShell' ? input.description || 'Command' : name}: ${file}`
  if (name === 'Bash' || name === 'PowerShell') {
    const first = withoutText(String(input.command ?? '')).split(/&&|[;|\n]/).map((s) => s.trim()).find((s) => s && !/^cd\b|^\w+=/.test(s)) ?? ''
    return input.description || (/^[\w.-]+( [a-z][\w-]*)?(?=\s|$)/.exec(first)?.[0] ?? name)
  }
  if (name === 'AskUserQuestion') return input.questions?.[0]?.question ?? 'A question'
  if (name === 'ExitPlanMode') return 'A plan that waits for your yes'
  const said = input.description ?? input.skill ?? input.query ?? input.pattern ?? input.subject
  if (name === 'WebFetch') try { return `WebFetch: ${new URL(input.url).hostname}` } catch { return name }
  return typeof said === 'string' ? `${name}: ${said}` : name.replace(/^mcp__/, '').replaceAll('__', ': ')
}
const short = (s, n = 160) => { const t = String(s).replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t }
const slashes = (p) => p.replaceAll('\\', '/')
const same = (p) => process.platform === 'win32' || process.platform === 'darwin' ? p.toLowerCase() : p
// A worktree can be inside the project, so the longest folder that fits is the correct one.
export function inside(roots, path) {
  for (const r of [...roots].sort((a, b) => b.length - a.length)) {
    const rel = relative(same(r), same(path))
    if (rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))) return slashes(relative(r, path))
  }
  return null
}

// The state of one agent, built from its records one at a time.
export class Agent {
  constructor(fields, roots) {
    Object.assign(this, { name: '', role: '', parent: null, activity: 'think', detail: '', file: null, since: 0, started: 0, last: 0, calls: 0, errors: 0, recent: [], files: {}, open: new Map(), turnEnded: false, cwd: null }, fields)
    this.roots = roots
  }

  fileOf(name, input) {
    const known = input.file_path ?? input.notebook_path ?? (['Grep', 'Glob', 'LSP'].includes(name) ? input.path : null)
    const base = this.cwd ?? this.roots[0]
    if (typeof known === 'string') return inside(this.roots, resolve(base, known))
    if (name !== 'Bash' && name !== 'PowerShell') return null
    const words = withoutText(String(input.command ?? '')).split(/[\s"'`=,;()<>|&]+/).filter((w) => /[./\\]/.test(w) && !/^[-$~]|:\/\/|[*?{}$]/.test(w)).slice(0, 12)
    for (const w of words) for (const b of [base, ...this.roots]) {
      const rel = inside(this.roots, resolve(b, w))
      if (rel && existsSync(resolve(b, w))) return rel
    }
    return null
  }

  now(activity, detail, file, at) {
    if (this.activity !== activity || this.detail !== detail) this.since = at
    Object.assign(this, { activity, detail, file: file ?? null })
  }

  add(record) {
    const at = Date.parse(record.timestamp)
    if (record.type === 'ai-title') this.title = short(record.aiTitle, 60)
    if (record.cwd) this.cwd = record.cwd
    if (!['user', 'assistant'].includes(record.type) || !record.message || Number.isNaN(at)) return
    this.started ||= at
    this.last = Math.max(this.last, at)
    const content = Array.isArray(record.message.content) ? record.message.content : [{ type: 'text', text: String(record.message.content ?? '') }]
    for (const block of content) {
      if (block.type === 'tool_use') {
        const input = block.input ?? {}
        const activity = toolActivity(block.name, input)
        const file = this.fileOf(block.name, input)
        const call = { at, activity, detail: short(describe(block.name, input, file)), file, tool: block.name }
        this.calls++
        this.turnEnded = false
        this.open.set(block.id, call)
        this.recent = [call, ...this.recent].slice(0, 25)
        if (file && ['read', 'edit'].includes(activity)) this.files[file] = activity === 'edit' ? 'edit' : this.files[file] ?? 'read'
        this.now(activity, call.detail, file, at)
      } else if (block.type === 'tool_result') {
        const call = this.open.get(block.tool_use_id)
        this.open.delete(block.tool_use_id)
        if (block.is_error) { this.errors++; if (call) call.failed = true }
        const left = [...this.open.values()].at(-1)
        if (left) this.now(left.activity, left.detail, left.file, left.at)
        else this.now('think', '', this.file, at)
      } else if (record.type === 'assistant') {
        if (!this.open.size) this.now('think', '', this.file, at)
      } else if (block.type === 'text' && !record.isMeta) {
        this.turnEnded = false
        if (/^\[Request interrupted by user/.test(block.text)) { this.open.clear(); this.turnEnded = true; this.since = at } else if (!this.open.size) this.now('think', '', null, at)
      }
    }
    if (record.type === 'assistant' && ['end_turn', 'stop_sequence'].includes(record.message.stop_reason) && !this.open.size) { this.turnEnded = true; this.since = at }
  }

  view(now, detail) {
    const { id, session, name, role, parent, title, started, calls, errors, finished } = this
    let { activity, file, since } = this
    let text = this.detail
    let state = 'working'
    if (finished) state = 'done', activity = 'rest', text = 'Finished', since = this.last
    else if (this.status === 'waiting') state = 'waiting', activity = 'ask', text = text || 'Waits for you in the terminal'
    else if (activity === 'ask' && this.open.size) state = 'waiting'
    else if (this.status === 'idle' || (this.status !== 'busy' && this.turnEnded)) state = 'idle', activity = 'rest', text = 'Finished its turn'
    else if (this.open.size && !['wait', 'delegate'].includes(activity) && now - since > SLOW) state = 'slow'
    const tools = detail === 'tools'
    const plain = (a) => tools ? { at: a.at, activity: a.activity, detail: a.tool } : { at: a.at, activity: a.activity, detail: a.detail, failed: a.failed }
    return { id, session, name: tools ? role : name, role, parent, title: tools ? undefined : title, state, activity, detail: tools ? [...this.open.values()].at(-1)?.tool ?? '' : text, file: tools ? null : file, since, started, calls, errors, recent: this.recent.map(plain), files: tools ? {} : this.files }
  }
}

// Reads the end of a file, and then only what is new. Keeps half a line until the rest arrives.
class Tail {
  constructor(path) { Object.assign(this, { path, at: null, rest: Buffer.alloc(0) }) }
  records() {
    let size
    try { size = statSync(this.path).size } catch { return [] }
    let skipFirst = false
    if (this.at === null || size < this.at || size - this.at > 4 * TAIL) {
      this.at = Math.max(0, size - TAIL)
      this.rest = Buffer.alloc(0)
      skipFirst = this.at > 0
    }
    if (size === this.at) return []
    const chunk = Buffer.alloc(size - this.at)
    const fd = openSync(this.path, 'r')
    try { this.at += readSync(fd, chunk, 0, chunk.length, this.at) } finally { closeSync(fd) }
    const all = Buffer.concat([this.rest, chunk])
    const end = all.lastIndexOf(10) + 1
    this.rest = all.subarray(end)
    const lines = all.subarray(0, end).toString('utf8').split('\n')
    if (skipFirst) lines.shift()
    return lines.flatMap((l) => { try { return l ? [JSON.parse(l)] : [] } catch { return [] } })
  }
}

const readJson = (path) => { try { return JSON.parse(readFileSync(path, 'utf8')) } catch { return null } }
const list = (dir) => { try { return readdirSync(dir, { withFileTypes: true }) } catch { return [] } }
const alive = (pid) => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }
const folderName = (path) => path.replace(/[^a-zA-Z0-9]/g, '-')

export function worktrees(root) {
  const git = spawnSync('git', ['worktree', 'list', '--porcelain'], { cwd: root, encoding: 'utf8', windowsHide: true })
  const found = git.status === 0 ? [...git.stdout.matchAll(/^worktree (.+)$/gm)].map((m) => resolve(m[1])) : []
  return [root, ...found.filter((p) => same(p) !== same(root))]
}

function tickets(root) {
  const runs = join(root, '.factory', 'runs')
  for (const d of list(runs).filter((e) => e.isDirectory())) {
    const run = readJson(join(runs, d.name, 'run.json'))
    if (run && !run.finished) return { run: run.id, tickets: (run.tickets ?? []).map((t) => ({ id: t.id, title: t.title, state: t.state, builder: t.builder, blockedBy: t.blockedBy ?? [] })) }
  }
  return null
}

export function createReader({ root, claude, agents: scope = 'project', detail = 'work', clock = Date.now }) {
  const known = new Map() // file -> { tail, agent }
  let roots = [root]
  let nextLook = 0
  let nextRoots = 0
  let factory = null

  function follow(path, fields) {
    let entry = known.get(path)
    if (!entry) known.set(path, entry = { tail: new Tail(path), agent: new Agent(fields, roots) })
    entry.seen = true
    entry.agent.roots = roots
    return entry.agent
  }

  function look(now) {
    if (now >= nextRoots) { roots = worktrees(root); nextRoots = now + 30_000 }
    const open = new Map()
    for (const f of list(join(claude, 'sessions'))) {
      const s = /^\d+\.json$/.test(f.name) && readJson(join(claude, 'sessions', f.name))
      if (s?.sessionId && alive(s.pid)) open.set(s.sessionId, s)
    }
    const wanted = roots.map((r) => same(folderName(r)).slice(0, 180))
    for (const e of known.values()) e.seen = false
    for (const dir of list(join(claude, 'projects')).filter((e) => e.isDirectory())) {
      if (scope === 'project' && !wanted.some((w) => same(dir.name).startsWith(w))) continue
      const folder = join(claude, 'projects', dir.name)
      for (const f of list(folder).filter((e) => e.name.endsWith('.jsonl'))) {
        const session = f.name.slice(0, -6)
        const path = join(folder, f.name)
        const info = open.get(session)
        let changed
        try { changed = statSync(path).mtimeMs } catch { continue }
        const subs = join(folder, session, 'subagents')
        const subFiles = list(subs).filter((e) => e.name.endsWith('.jsonl')).map((e) => { try { return { name: e.name, at: statSync(join(subs, e.name)).mtimeMs } } catch { return null } }).filter(Boolean)
        if (!info && now - Math.max(changed, ...subFiles.map((s) => s.at)) > RECENT) continue
        const main = follow(path, { id: session, session, role: 'main agent' })
        main.status = info?.status
        main.sessionCwd = info?.cwd
        for (const { name, at } of subFiles) {
          const meta = readJson(join(subs, name.replace(/\.jsonl$/, '.meta.json'))) ?? {}
          const id = name.slice(0, -6).replace(/^agent-/, '')
          const finished = meta.finished === true || meta.stoppedByUser === true
          if ((finished || !info) && now - at > RECENT) continue
          Object.assign(follow(join(subs, name), { id, session, parent: meta.parentAgentId ?? session }), { name: short(meta.description ?? meta.agentType ?? 'Subagent', 60), role: meta.agentType ?? 'subagent', finished })
        }
      }
    }
    for (const [path, e] of known) if (!e.seen) known.delete(path)
    factory = tickets(root)
  }

  return function poll() {
    const now = clock()
    if (now >= nextLook) { look(now); nextLook = now + 1500 }
    for (const { tail, agent } of known.values()) for (const r of tail.records()) agent.add(r)
    const all = [...known.values()].map((e) => e.agent)
    const here = new Set(all.filter((a) => a.role === 'main agent' && (scope === 'all' || (a.cwd ?? a.sessionCwd) && inside(roots, a.cwd ?? a.sessionCwd) !== null || a.sessionCwd && inside(roots, a.sessionCwd) !== null)).map((a) => a.session))
    const views = all.filter((a) => here.has(a.session)).map((a) => {
      if (a.role === 'main agent') a.name = a.title || `Session ${a.session.slice(0, 4)}`
      return { ...a.view(now, detail), gone: Boolean(a.finished && now - a.last > LEAVE), project: basename(a.cwd ?? a.sessionCwd ?? root) }
    })
    return { agents: views.sort((a, b) => a.started - b.started), factory: detail === 'tools' ? null : factory }
  }
}

// Invented agents, so that the user can look at a world when nobody works.
export function createDemo({ files, clock = Date.now, seed = 7 }) {
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const pick = (a) => a[Math.floor(random() * a.length)]
  const cast = ['Plan the change', 'Build the search page', 'Fix the login test', 'Review the diff', 'Find old API calls', 'Write the docs']
  const scripts = [['plan', 'delegate', 'think', 'wait', 'ask', 'ship', 'rest'], ['read', 'edit', 'test', 'edit', 'run', 'test'], ['read', 'test', 'edit', 'test', 'read'], ['read', 'read', 'think', 'tool'], ['web', 'read', 'web', 'think'], ['read', 'edit', 'read', 'edit', 'run']]
  const words = { read: 'Read', edit: 'Edit', test: 'Run the tests', run: 'Start the app', web: 'WebSearch: how others do it', plan: 'Skill: grilling', delegate: 'Agent: a new helper', ship: 'Commit the change', tool: 'database: query', wait: 'Waits for 5 agents', ask: 'Which version do you want?', rest: 'Finished its turn', think: '' }
  const start = clock()
  const agents = cast.map((name, i) => ({ id: `demo-${i}`, session: 'demo-0', name, role: i ? 'demo helper' : 'main agent', parent: i ? 'demo-0' : null, step: -1, until: 0, calls: 0, errors: 0, recent: [], files: {}, started: start - i * 1000 }))
  return () => {
    const now = clock()
    agents.forEach((a, i) => {
      if (now < a.until) return
      a.step++
      a.until = now + 3500 + random() * 6000
      const activity = scripts[i][a.step % scripts[i].length]
      const file = ['read', 'edit'].includes(activity) ? pick(files.length ? files : ['README.md']) : null
      const state = activity === 'ask' ? 'waiting' : activity === 'rest' ? 'idle' : 'working'
      Object.assign(a, { activity, file, state, since: now, detail: file ? `${words[activity]}: ${file}` : words[activity] })
      if (activity !== 'think') a.recent = [{ at: now, activity, detail: a.detail }, ...a.recent].slice(0, 25), a.calls++
      if (file) a.files[file] = activity === 'edit' ? 'edit' : a.files[file] ?? 'read'
    })
    return { agents: agents.map(({ step, until, ...a }) => ({ ...a, gone: false })), factory: null }
  }
}

// Starts the statechart skill, which checks a TLA+ model with TLC. Node 18+, no packages.
//
// statechart needs a newer Node than the factory. If this Node is too old, mise can give the right one.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const STATECHART = fileURLToPath(new URL('../../statechart/scripts/statechart.ts', import.meta.url))
const NODE = 'node@22.24.0'
const LIMIT = 5 * 60_000

const mise = (...args) => spawnSync('mise', args, { encoding: 'utf8', windowsHide: true, timeout: 60_000 })

function findNode() {
  const [major, minor] = process.versions.node.split('.').map(Number)
  if (major > 23 || (major === 23 && minor >= 6) || (major === 22 && minor >= 18)) return { path: process.execPath }
  const r = mise('where', NODE)
  if (r.error) return { problem: `statechart needs Node 22.18 or later, and this is ${process.versions.node}. Ask the user to install mise (mise.jdx.dev), or a newer Node.` }
  if (r.status !== 0) return { problem: `statechart needs Node 22.18 or later. After a yes of the user, run: mise install ${NODE}` }
  return { path: process.platform === 'win32' ? join(r.stdout.trim(), 'node.exe') : join(r.stdout.trim(), 'bin', 'node') }
}

// What stops a check on this machine, and what the first check downloads.
export function checkerTools() {
  if (!existsSync(STATECHART)) return { problem: `The statechart skill is not installed next to this one: ${STATECHART}` }
  const node = findNode()
  if (node.problem) return node
  const own = { 'TLC (tla2tools)': ['TLA2TOOLS', 'http:tla2tools'], Java: ['JAVA', 'java@temurin-25'] }
  const missing = Object.entries(own).filter(([, [variable]]) => !process.env[variable])
  if (missing.length && mise('--version').status !== 0) return { problem: `Without mise, set ${missing.map(([, [variable]]) => variable).join(' and ')}. statechart/SKILL.md says how, under "Tools".` }
  return { node: node.path, downloads: missing.filter(([, [, tool]]) => mise('where', tool).status !== 0).map(([name]) => name) }
}

// Resolves to { status, text }. Status 0: each rule holds. 1: a rule breaks. 2: the check could not run.
export function runChecker({ spec, config, out, limit = LIMIT }) {
  const tools = checkerTools()
  if (tools.problem) return Promise.resolve({ status: 2, text: tools.problem })
  return new Promise((resolve) => {
    const child = spawn(tools.node, ['--disable-warning=ExperimentalWarning', STATECHART, spec, '--config', config, '--out', out], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
    let text = ''
    let late = false
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', (part) => { text += part })
    // statechart stops Java itself when its own process ends.
    const timer = setTimeout(() => { late = true; child.kill() }, limit)
    child.on('error', (e) => { clearTimeout(timer); resolve({ status: 2, text: e.message }) })
    child.on('exit', () => clearTimeout(timer))
    child.on('close', (code) => resolve(late ? { status: 2, text: `The check did not end in ${limit / 1000} seconds. The model is too large, or it has no end. Use smaller constants, or add a CONSTRAINT.` } : { status: code ?? 2, text }))
  })
}

// A PreToolUse hook for Claude Code: the user must say yes before some shell commands run.
// It returns "ask", so Claude Code shows its normal question. Node 18+, no packages.
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const FORCE = /^\s*git\b.*\spush\b.*(\s(-[a-zA-Z]*f[a-zA-Z]*|--force\S*|--mirror|--delete|-d)(\s|$)|\s\+\S)/
const NO_HOOKS = /^\s*git\b.*(--no-verify\b|core\.hooksPath|\scommit\b.*\s-[a-zA-Z]*n[a-zA-Z]*(\s|$))/i
const DELETES_ADR = /^\s*(git\s+(-C\s+\S+\s+)?rm|rm|del|erase|unlink|Remove-Item|ri)\s.*docs\/adr\b/i
const REGISTRY = /^\s*(npx|bunx|npm\s+(exec|x)|pnpm\s+dlx|yarn\s+dlx)\s.*\bui-skills\b/

// Quoted text is data, for example a commit message. For a path, only the quotes go.
const withoutText = (part) => part.replace(/"[^"]*"|'[^']*'/g, 'Q')
const withoutQuotes = (part) => part.replace(/["']/g, '').replaceAll('\\', '/')

const RULES = [
  { always: true, finds: (p) => FORCE.test(withoutText(p)), why: 'This force-pushes, or deletes a remote branch. Nobody can undo it for other people.' },
  { always: true, finds: (p) => NO_HOOKS.test(withoutText(p)), why: 'This skips the git hooks of the project.' },
  { always: false, finds: (p) => DELETES_ADR.test(withoutQuotes(p)), why: 'This deletes a decision record in docs/adr.' },
  { always: false, finds: (p) => REGISTRY.test(withoutQuotes(p)), why: 'This downloads from the public ui-skills registry. Check the installed skills first.' },
]

// Returns the reason to ask, or null.
export function reasonToAsk(command, automatic) {
  for (const part of String(command ?? '').split(/&&|\|\||[;|\n]/)) {
    const rule = RULES.find((r) => (r.always || !automatic) && r.finds(part))
    if (rule) return rule.why
  }
  return null
}

function runsFolder(cwd) {
  for (let dir = resolve(cwd); ; dir = dirname(dir)) {
    const runs = join(dir, '.factory', 'runs')
    if (existsSync(runs)) return runs
    if (dirname(dir) === dir) return null
  }
}

// The guard of the factory has its own marks in "sessions", and they prove that the guard runs. So these are separate.
const markOf = (runs, session) => join(runs, 'ask-first', String(session).replace(/[^\w-]/g, '_'))
const RUNS_FACTORY = /\bnode\b.*software-factory\/scripts\/factory\.mjs/

// Remembers that this session runs the factory. A subagent has the session of the agent that started it.
export function markFactorySession(command, cwd, session) {
  const runs = runsFolder(cwd)
  if (!runs || !session || !String(command).split(/&&|\|\||[;|\n]/).some((p) => RUNS_FACTORY.test(withoutQuotes(p)))) return
  mkdirSync(join(runs, 'ask-first'), { recursive: true })
  writeFileSync(markOf(runs, session), new Date().toISOString())
}

// The user is there for the grilling, so the automatic part starts after it.
const runsAlone = (run) => !run.finished && run.settings?.mode === 'autonomous' && (run.settings.stages?.grilling === 'off' || Boolean(run.stages?.grilling))

// Full automation: the user set the variable, or this session runs an autonomous factory run that is past its grilling.
export function isAutomatic(cwd, session, env = process.env) {
  if (env.CLAUDE_FULL_AUTOMATION === '1') return true
  const runs = runsFolder(cwd)
  if (!runs || !session || !existsSync(markOf(runs, session))) return false
  return readdirSync(runs).some((name) => {
    const file = join(runs, name, 'run.json')
    return existsSync(file) && runsAlone(JSON.parse(readFileSync(file, 'utf8')))
  })
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const input = JSON.parse(readFileSync(0, 'utf8'))
  const command = input.tool_input?.command
  const cwd = input.cwd ?? process.cwd()
  markFactorySession(command, cwd, input.session_id)
  if (reasonToAsk(command, false)) {
    const why = reasonToAsk(command, isAutomatic(cwd, input.session_id))
    if (why) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: `ask-first: ${why}` } }))
  }
}

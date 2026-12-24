// A PreToolUse hook for Claude Code: the user must say yes before some shell commands run.
// It returns "ask", so Claude Code shows its normal question. Node 18+, no packages.
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const FORCE = /^git\b.*\spush\b.*(\s(-[a-zA-Z]*f[a-zA-Z]*|--force\S*|--mirror|--delete|-d)(\s|$)|\s[+:]\S)/
const NO_HOOKS = /^git\b.*(--no-verify\b|core\.hooksPath|\scommit\b.*\s-[a-zA-Z]*n[a-zA-Z]*(\s|$))/i
const HUSKY_OFF = /^((export\s+|\$env:)HUSKY\s*=\s*["']?0\b|(env\s+)?(\w+=\S*\s+)*HUSKY=0\s.*\bgit\b)/i
const REGISTRY = /^(npx|bunx|npm\s+(exec|x)|pnpm\s+dlx|yarn\s+dlx)\s.*\bui-skills\b/
const DELETES = /^(git (rm|clean)|rm|rmdir|rd|del|erase|unlink|shred|remove-item|ri)$/i
const MOVES = /^(git mv|mv|move|move-item|mi)$/i

// A quote counts only at the start of a word, so the apostrophe in "don't" opens no text.
const TOKENS = /(?<![^\s=(@:,])(?:"[^"]*"|'[^']*')|&&|\|\||[;|\n]|(?<!>)&(?!>)|[^]/g
const INNER = /(?<![^\s=(@:,])(?:"[^"]*"|'[^']*')|[()`]|\{(?=\s)|(?<=\s)\}|[^]/g
const PREFIX = /^\s*((\w+=("[^"]*"|'[^']*'|\S*)|sudo|time|env|command|exec|nohup|if|then|else|do|while|until|!)\s+)*/

// Quoted text is data, for example a commit message. For a path, only the quotes go.
const withoutText = (part) => part.replace(/"[^"]*"|'[^']*'/g, 'Q')
const withoutQuotes = (part) => part.replace(/["']/g, '').replaceAll('\\', '/')
const wordsOf = (part) => (part.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map(withoutQuotes)

function splitAt(text, tokens, isBreak) {
  const parts = [{ text: '', before: '' }]
  for (const token of text.match(tokens) ?? []) {
    if (isBreak.test(token)) parts.push({ text: '', before: token })
    else parts.at(-1).text += token
  }
  return parts
}
const commandsIn = (command) => splitAt(String(command ?? ''), TOKENS, /^(&&|\|\||[;|\n&])$/)
// "git push $(name) -f" must stay whole, and "(git push -f)" must open. So this returns both.
const readings = (text) => [text, ...splitAt(text, INNER, /^[(){}`]$/).map((p) => p.text)]

function pathFrom(dir, word) {
  const path = process.platform === 'win32' ? word.replace(/^\/([a-z])(?=\/|$)/i, '$1:') : word
  return resolve(dir, path.replace(/\/\*$/, '')).replaceAll('\\', '/')
}
const inRecords = (path) => /\/docs\/adr(\/|$)/i.test(path)
const holdsRecords = (path) => inRecords(path) || (/\/docs$/i.test(path) && existsSync(join(path, 'adr')))

function losesRecord(part, dir, piped) {
  let [verb = '', ...args] = wordsOf(part)
  if (/^git(\.exe)?$/i.test(verb)) {
    if (args[0] === '-C') dir = pathFrom(dir, args.splice(0, 2)[1] ?? '.')
    verb = `git ${args.shift()}`
  }
  const paths = args.filter((a) => !a.startsWith('-')).map((a) => pathFrom(dir, a))
  if (verb === 'git clean' && args.some((a) => /^(-[a-z]*n[a-z]*|--dry-run)$/i.test(a))) return false
  if (DELETES.test(verb)) return piped || paths.some(holdsRecords)
  if (verb === 'xargs') return piped && args.some((a) => DELETES.test(a))
  if (verb === 'find') return paths.some(holdsRecords) && /\s(-delete|-exec(dir)?\s+rm)\b/.test(part)
  return MOVES.test(verb) && paths.slice(0, -1).some(holdsRecords) && !inRecords(paths.at(-1))
}

const RULES = [
  { always: true, finds: (p) => FORCE.test(withoutText(p)), why: 'This force-pushes, or deletes a remote branch. Nobody can undo it for other people.' },
  { always: true, finds: (p, raw) => NO_HOOKS.test(withoutText(p)) || HUSKY_OFF.test(raw.trim()), why: 'This skips the git hooks of the project.' },
  { always: false, finds: (p, raw, dir, piped) => losesRecord(p, dir, piped), why: 'This deletes a decision record in docs/adr.' },
  { always: false, finds: (p) => REGISTRY.test(withoutQuotes(p)), why: 'This downloads from the public ui-skills registry. Check the installed skills first.' },
]

// Returns the reason to ask, or null.
export function reasonToAsk(command, automatic, cwd = process.cwd()) {
  let dir = cwd
  let piped = false
  for (const { text, before } of commandsIn(command)) {
    if (before !== '|') piped = false
    for (const raw of readings(text)) {
      const part = raw.replace(PREFIX, '')
      const rule = RULES.find((r) => (r.always || !automatic) && r.finds(part, raw, dir, piped))
      if (rule) return rule.why
      const [verb, ...args] = wordsOf(part)
      if (/^(cd|pushd|set-location|sl)$/i.test(verb)) dir = pathFrom(dir, args.find((a) => !a.startsWith('-')) ?? '.')
    }
    piped ||= wordsOf(text).some((w) => inRecords(pathFrom(dir, w)))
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
  if (!runs || !session || !commandsIn(command).some((p) => RUNS_FACTORY.test(withoutQuotes(p.text)))) return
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
  if (reasonToAsk(command, false, cwd)) {
    const why = reasonToAsk(command, isAutomatic(cwd, input.session_id), cwd)
    if (why) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: `ask-first: ${why}` } }))
  }
}

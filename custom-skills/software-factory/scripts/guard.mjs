// Keeps the agents of a software-factory run inside the settings that the user confirmed. Node 18+, no packages.
//
// Two uses of the same rules:
//   - Claude Code runs this file as a PreToolUse hook: node guard.mjs <project root>. It can deny one tool call.
//   - factory.mjs imports it, to check the real diff of a ticket. That finds what a hidden shell command changed.
//
// It acts only in a session that used factory.mjs, and only while a run is active. File tools are checked exactly.
// A shell command can be written in many ways, so the command rules stop mistakes, not a determined agent.
import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const GUARD = fileURLToPath(import.meta.url)
export const MATCHER = 'Write|Edit|MultiEdit|NotebookEdit|Read|Grep|Glob|Bash|PowerShell|Agent|Task'
export const DEPENDENCY_CHOICES = ['allow', 'ask', 'block']
// No setting can remove these.
const ALWAYS_PROTECTED = ['.claude/**', '.factory/**', '.git/**', '.env', '.env.*']
const MANIFESTS = /^(package\.json|requirements[\w.-]*\.txt|pyproject\.toml|Cargo\.toml|go\.mod|Gemfile|composer\.json)$/
export const TEST_FILE = /(^|\/)(__tests__|tests?|spec|e2e)\/|[._-](test|spec)\.\w+$|(^|\/)test_[^/]+\.py$/i
const CHECK_TURNED_OFF = /\b(it|test|describe|suite)\.(skip|only|todo)\b|\bx(it|describe)\s*\(|@pytest\.mark\.(skip|xfail)|@unittest\.skip|\beslint-disable|@ts-(ignore|nocheck)|#\s*noqa|#\s*type:\s*ignore|#\[ignore\]/

// ---------- paths ----------

const slashes = (p) => p.replaceAll('\\', '/')

export function globMatch(pattern, path) {
  const p = slashes(pattern)
  const body = p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/|\*\*|\*|\?/g, (m) => ({ '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' })[m])
  // As in .gitignore, a pattern with no slash matches a file in every folder.
  return new RegExp(`^${p.includes('/') ? '' : '(?:.*/)?'}${body}$`, 'i').test(slashes(path))
}

// Follows links in the part of the path that exists, so that one file has one name.
function real(path) {
  const full = resolve(path)
  if (existsSync(full)) return realpathSync.native(full)
  return dirname(full) === full ? full : join(real(dirname(full)), basename(full))
}

const inside = (parent, path) => {
  const r = relative(parent, path)
  return r === '' || (!isAbsolute(r) && r.split(sep)[0] !== '..')
}

export const isProtected = (settings, path) => !/(^|\/)\.env\.(example|sample|template)$/i.test(path) && [...ALWAYS_PROTECTED, ...settings.guard.protectedFiles].some((g) => globMatch(g, path))

// What the main session can commit on the run branch without a ticket: notes and project skills.
export const isRunNote = (settings, file) => globMatch('.claude/skills/**', file) || (/\.md$/i.test(file) && !isProtected(settings, file))

// ---------- the real diff ----------

function newPackages(before, after) {
  const names = (text) => {
    try {
      const j = JSON.parse(text || '{}')
      return ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies', 'require', 'require-dev'].flatMap((k) => Object.keys(j[k] ?? {}))
    } catch { return [] }
  }
  const old = new Set(names(before))
  return names(after).filter((n) => !old.has(n))
}

// Returns what a change does that the settings do not allow. `allowed` holds the globs that the user approved.
export function diffProblems(git, settings, from, to, allowed = []) {
  const changes = git('diff', '--no-renames', '--name-status', '-z', from, to).split('\0').filter(Boolean)
  const problems = []
  for (let i = 0; i < changes.length; i += 2) {
    const [status, path] = [changes[i][0], changes[i + 1]]
    if (allowed.some((g) => globMatch(g, path))) continue
    if (isProtected(settings, path)) { problems.push({ path, what: `${path} is a protected file` }); continue }
    if (TEST_FILE.test(path) && status === 'D') { problems.push({ path, what: `${path} is a test, and it is deleted or moved` }); continue }
    if (status === 'D') continue
    const added = git('diff', '--no-renames', '-U0', from, to, '--', `:(literal)${path}`).split('\n').filter((l) => /^\+(?!\+\+ )/.test(l)).map((l) => l.slice(1))
    const off = added.find((l) => CHECK_TURNED_OFF.test(l))
    if (off && !/\.(md|txt|rst)$/i.test(path)) problems.push({ path, what: `${path} turns a check off: ${off.trim().slice(0, 100)}` })
    if (settings.guard.newDependencies === 'allow' || !MANIFESTS.test(basename(path))) continue
    const show = (rev) => { try { return git('show', `${rev}:${path}`) } catch { return '' } }
    const packages = path.endsWith('.json') ? newPackages(show(from), show(to)) : added.filter((l) => /^\s*["']?[\w@./-]+["']?\s*([=~<>!^ [,"']|$)/.test(l) && !/^\s*(\[|#|version\s*=|name\s*=)/.test(l)).map((l) => l.trim())
    if (packages.length) problems.push({ path, what: `${path} adds a dependency: ${packages.slice(0, 5).join(', ')}` })
  }
  return problems
}

// ---------- one tool call ----------

const deny = (reason) => ({ decision: 'deny', reason })
const REPORT = 'Do not look for a way around this. Stop, and report it to the main session.'

function fileRule({ input, root, run, bind, improveDirs }, path) {
  const { settings } = run
  const sub = Boolean(input.agent_id)
  const report = sub ? ` ${REPORT}` : ''
  const at = (...parts) => join(root, '.factory', ...parts)
  const trees = at('worktrees', run.id)

  if (inside(trees, path)) {
    const [tree, ...rest] = relative(trees, path).split(sep)
    const file = rest.join('/')
    if (tree === 'run') {
      if (!sub && isRunNote(settings, file)) return null
      return deny(`The run branch takes code only through a ticket and its checks. Make a ticket for ${file}.${report}`)
    }
    const control = tree.endsWith('--2')
    const ticket = run.tickets.find((t) => t.id === tree.replace(/--2$/, '') && (!control || t.control?.builder))
    if (!ticket) return deny(`${tree} is not the worktree of a ticket.${report}`)
    if (control ? ticket.control.commit || ticket.control.winner : ticket.state !== 'building') return deny(`Ticket ${tree} is "${ticket.state}", so nobody changes its files now. A checker only reads.${report}`)
    if (!sub && settings.subagents.build > 0) return deny('Builders write the code in this run. Send the change to the builder of the ticket, because you must not check your own code.')
    if (isProtected(settings, file) && !(ticket.allowed ?? []).some((g) => globMatch(g, file))) return deny(`${file} is a protected file.${sub ? report : ` Ask the user, then run: allow ${tree} "${file}" --answer <words>`}`)
    const own = sub ? bind(input.agent_id, tree) : tree
    return own === tree ? null : deny(`You build ticket ${own}. Do not change the worktree of ${tree}.${report}`)
  }
  if (inside(root, path)) {
    const notes = at('runs', run.id)
    if (inside(notes, path)) {
      const file = slashes(relative(notes, path))
      if (['run.json', 'report.md'].includes(file) || file.startsWith('agents/')) return deny(`Only factory.mjs writes ${file}. Use its commands.${report}`)
      if (!sub || file.startsWith('evidence/') || (file.startsWith('ab-test/') && !run.stages.abTest) || (file.startsWith('craft/') && !run.stages.research) || (file.startsWith('model/') && run.stages.model?.result !== 'pass')) return null
      return deny(`A subagent does not write the notes of the run.${report}`)
    }
    if (!sub && inside(at('tmp'), path)) return null
    if (inside(at(), path)) return deny(`Do not change ${slashes(relative(root, path))} by hand. Only the user changes the settings: save them with factory.mjs, and show them.${report}`)
    return deny(`The run does not change the user's checkout. Work in ${slashes(trees)}. If this change is not part of the run, the user can make it in another session.${report}`)
  }
  if (inside(real(tmpdir()), path)) return null
  if (sub) return deny(`${path} is outside the project.${report}`)
  if (['ask', 'edit'].includes(settings.stages.selfImprove) && improveDirs().some((d) => inside(d, path))) return null
  return { decision: 'ask', reason: `software-factory: ${path} is outside the project. The setup did not name it.` }
}

const RUNS_TEXT = /\b(ba|z|da)?sh\s+-\w*c\b|\b(powershell|pwsh)(\.exe)?\b|\bcmd(\.exe)?\s+\/c\b|\beval\b|\bInvoke-Expression\b|\biex\b/i
const GIT = String.raw`\bgit(?:\.exe)?(?:\s+-[cC]\s+\S+|\s+-\S+)*\s+`
const gitDoes = (text, verbs) => new RegExp(`${GIT}(?:${verbs})(?![\\w-])`).test(text)
const ADDS_PACKAGE = /\b(?:npm|pnpm|bun)\s+(?:install|i|add)\s+(?:-\S+\s+)*[^\s;&|<>-]|\byarn\s+add\s|\b(?:pip3?|uv\s+pip)\s+install\s+(?!-r\b|-e\b|--requirement|\.)|\b(?:uv|poetry|cargo|composer|bundle)\s+(?:add|require)\s|\bgo\s+get\s/
const WRITES = />|\b(sed\s+-i|tee|rm|mv|cp|del|truncate|Set-Content|Add-Content|Out-File|Remove-Item|Move-Item|Copy-Item)\b/i

const WRITING_CODE = /\b(writeFile|appendFile|createWriteStream|write_text|rmSync|unlink|renameSync|cpSync|copyFile)|\bopen\([^)]*,\s*['"]?[wa]\b/
const SHELL_WORD = /(\d*>>?(?:&\d+|&-)?|&>>?|<+|[;&|()]+|\n)|((?:"(?:\\.|[^"\\])*"|'[^']*'|\\.|[^\s;&|<>()"'\\])+)/g

// PowerShell takes its parameters in any order, and most of them have a value.
const PS_WRITER = /^(Set-Content|Add-Content|Clear-Content|Out-File|Remove-Item|New-Item|Move-Item|Copy-Item)$/i
const PS_SWITCH = /^(fo|r|nonew|noc|ap|asb|pas|wh|verb|deb|con)/i
const PS_PATH = /^(pat|pspath|lit|lp|filep)/i
const PS_DESTINATION = /^des/i

function powershellPaths(name, args) {
  const free = []
  const paths = []
  const destinations = []
  for (let i = 0; i < args.length; i++) {
    const [, parameter, value] = args[i].match(/^-([a-z]+)(?::(.*))?$/i) ?? []
    if (!parameter) { free.push(args[i]); continue }
    if (PS_SWITCH.test(parameter)) continue
    const given = value || args[++i]
    if (!given) continue
    if (PS_PATH.test(parameter)) paths.push(given)
    else if (PS_DESTINATION.test(parameter)) destinations.push(given)
  }
  if (!paths.length) paths.push(...(/^Remove/i.test(name) ? free.splice(0) : free.splice(0, 1)))
  if (/^(Move|Copy)/i.test(name) && !destinations.length) destinations.push(...free.splice(0, 1))
  return (/^Copy/i.test(name) ? destinations : [...paths, ...destinations]).flatMap((p) => p.split(',')).filter(Boolean)
}

// Returns the folder of a git command that can throw away work that nobody committed, or null.
function discardsIn(args, isFile) {
  let folder = '.'
  let i = 0
  for (; args[i]?.startsWith('-'); i++) if (/^-[cC]$/.test(args[i])) { i += 1; if (args[i - 1] === '-C') folder = args[i] ?? '.' }
  const [verb, ...rest] = args.slice(i)
  const has = (pattern) => rest.some((a) => pattern.test(a))
  const plain = rest.filter((a) => !a.startsWith('-'))
  const force = /^(-[a-zA-Z]*f[a-zA-Z]*|--force)$/
  const discards = {
    reset: () => has(/^--(hard|merge)$/),
    clean: () => !has(/^(-[a-zA-Z]*n[a-zA-Z]*|--dry-run)$/),
    stash: () => !/^(list|show|create)$/.test(plain[0] ?? ''),
    restore: () => !has(/^(--staged|-S)$/) || has(/^(--worktree|-W)$/),
    switch: () => has(force) || has(/^--discard-changes$/),
    // "git checkout <branch>" keeps the work, and "git checkout <path>" does not.
    checkout: () => has(force) || has(/^--$/) || (!has(/^-[bB]$/) && (plain.length > 1 || plain.some((a) => isFile(folder, a)))),
  }
  return Object.hasOwn(discards, verb ?? '') && discards[verb]() ? folder : null
}

// The files that a shell command writes, as far as its text says. Agents often edit with sed, > or a short script.
// A path with a variable that the command does not set is left out.
export function shellWrites(command, cwd) {
  const vars = new Map()
  const expand = (word) => word.replace(/\$\{?(\w+)\}?/g, (all, name) => vars.get(name) ?? all)
  const native = (path) => (process.platform === 'win32' ? path.replace(/^\/tmp(?=\/|$)/, () => slashes(tmpdir())).replace(/^\/([a-z])(?=\/|$)/i, '$1:') : path)
  // The body of a heredoc is data, but it can be a script that writes.
  const scripts = []
  const text = command.replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n([^]*?)\n?[ \t]*\2(?=\n|$)/g, (_, quote, tag, rest, body) => { scripts.push(body); return ` ${rest}` })
  let here = cwd
  const found = []
  const add = (word) => {
    const path = native(expand(word))
    if (!path || /[$`]|^\/dev\/|^nul$/i.test(path)) return
    const fixed = path.replace(/[*?[{].*$/, 'x')
    if (here || isAbsolute(fixed)) found.push(isAbsolute(fixed) ? resolve(fixed) : resolve(here, fixed))
  }
  const tokens = [...text.matchAll(SHELL_WORD)].map((m) => (m[1] ? { op: m[1] } : { word: m[2].replace(/["']/g, ''), code: m[2] }))
  const ends = (token) => token.op && !/[<>]/.test(token.op)
  for (let i = 0; i < tokens.length;) {
    if (ends(tokens[i])) { i += 1; continue }
    const words = []
    const codes = []
    for (; i < tokens.length && !ends(tokens[i]); i++) {
      const { op, word, code } = tokens[i]
      if (!op) { words.push(word); codes.push(code) }
      else if (op.includes('>') && !/&(\d+|-)$/.test(op) && tokens[i + 1]?.word) add(tokens[++i].word)
      else if (op.includes('<')) i += 1
    }
    while (/^\w+=/.test(words[0] ?? '')) { const [, name, value] = words.shift().match(/^(\w+)=([^]*)$/); vars.set(name, expand(value)) }
    while (/^(then|do|else|if|while|!|\{|sudo|command|time)$/.test(words[0] ?? '')) words.shift()
    const [name = '', ...args] = words
    const plain = args.filter((a) => !a.startsWith('-'))
    if (/^(cd|pushd|Set-Location|sl)$/i.test(name)) {
      const to = native(expand(plain[0] ?? '~'))
      here = /[$`~*]/.test(to) ? null : isAbsolute(to) ? to : here && resolve(here, to)
    } else if (name === 'sed' && args.some((a) => /^-[a-zA-Z]*i|^--in-place/.test(a))) (args.includes('-e') || args.includes('-f') ? plain : plain.slice(1)).forEach(add)
    else if (PS_WRITER.test(name)) powershellPaths(name, args).forEach(add)
    // The rest of a PowerShell command after a value in parentheses
    else if (/^-(pat|lit|filep|des)/i.test(name) && tokens.some((t) => PS_WRITER.test(t.word ?? ''))) args.slice(0, 1).forEach(add)
    else if (/^(rm|rmdir|unlink|truncate|touch|tee|mkdir|del|mv|move)$/i.test(name)) plain.forEach(add)
    else if (/^(cp|copy|install|ln)$/i.test(name)) plain.slice(-1).forEach(add)
    else if (/^git(\.exe)?$/i.test(name)) {
      const folder = discardsIn(args, (at, file) => { const from = native(expand(at)); return (isAbsolute(from) || here) && existsSync(resolve(here ?? from, from, file)) })
      if (folder) add(`${folder}/x`)
    }
    else if (/^(node|python3?|py|perl|ruby)(\.exe)?$/.test(name) && WRITING_CODE.test([...codes, ...scripts].join('\n'))) add('x')
  }
  return found
}

function commandRule(context, raw) {
  const { input, root, run, head } = context
  const { settings } = run
  const sub = Boolean(input.agent_id)
  const report = sub ? ` ${REPORT}` : ''
  // Quoted text is data, for example a commit message, unless a shell runs it.
  const text = (RUNS_TEXT.test(raw) ? raw.replace(/["']/g, ' ') : raw.replace(/"(?:\\.|[^"\\])*"|'[^']*'/g, 'Q')).replace(/\s+/g, ' ')
  const plain = slashes(raw)
  const place = `${plain}\n${slashes(input.cwd ?? '')}`
  const inTree = /\.factory\/(worktrees|runs\/[^/]+\/ab-test)\//.test(place)
  const named = run.tickets.filter((t) => new RegExp(`/worktrees/${run.id}/${t.id}(?![\\w-])`).test(place))
  const mayAddPackage = named.length === 1 && (named[0].allowed ?? []).some((g) => MANIFESTS.test(basename(g)))

  const blocked = settings.guard.blockedCommands.find((c) => text.toLowerCase().includes(c.toLowerCase().replace(/\s+/g, ' ')))
  if (blocked) return deny(`The settings block "${blocked}".${report}`)
  if (/--no-verify\b/.test(text) || /core\.hooksPath/i.test(raw)) return deny(`Do not skip the git hooks of the project.${report}`)
  if (/\.claude\/settings(\.local)?\.json|\.factory\/settings\.json|\/run\.json/.test(plain) && (sub || WRITES.test(text))) return deny(`Do not change or read the settings and the state of the run in a shell command. Use factory.mjs.${report}`)
  if (settings.guard.newDependencies !== 'allow' && !mayAddPackage && ADDS_PACKAGE.test(text)) return deny(settings.guard.newDependencies === 'block' ? `The settings do not allow a new dependency.${report}` : `A new dependency needs the user. ${sub ? REPORT : 'Ask, or park the ticket. After a yes, run: allow <ticket> <manifest file, for example package.json> --answer <words>. Then name the worktree of the ticket in the install command.'}`)

  for (const path of shellWrites(raw, input.cwd ?? root)) {
    const answer = fileRule(context, real(path))
    if (answer?.decision === 'deny') return deny(`This command writes in ${slashes(path)}. ${answer.reason}`)
  }

  if (sub) {
    if (/factory\.mjs/.test(plain)) return deny(`Only the main session runs factory.mjs.${report}`)
    if (/\.factory\/runs\/[^/]+\/hidden|hidden\/scenarios/.test(plain)) return deny(`This folder is not for you.${report}`)
    if (gitDoes(text, 'push|worktree|update-ref|config') || /\bgh\s+(pr|release|repo|api|workflow)\b/.test(text)) return deny(`A subagent commits in its own worktree, and does nothing else with git.${report}`)
    return null
  }
  if (gitDoes(text, 'push') && (/\s(-f|--force\S*|--mirror|--delete|-d)(\s|$)/.test(text) || /\s\+\S/.test(text))) return deny('Do not force a push or delete a remote branch.')
  const delivers = gitDoes(text, 'push') || /\bgh\s+pr\s+(create|merge|ready)\b/.test(text) || (gitDoes(text, 'merge') && !inTree)
  if (delivers) {
    if (settings.end === 'branch') return deny('The user chose a local branch as the end. Do not push, open a pull request or merge.')
    if (settings.end !== 'merged' && (/\bgh\s+pr\s+merge\b/.test(text) || (gitDoes(text, 'merge') && !inTree))) return deny('The user chose an open pull request as the end. The user merges it.')
    if (!run.gate || run.gate.commit !== head()) return deny('Run "gate" first. It must pass for the commit that you deliver.')
    // "branch:other" would push to a different branch, and "branch-ticket" is a ticket.
    if (gitDoes(text, 'push') && !new RegExp(`(^|[\\s"'])${run.branch}(?=$|[\\s"';&|)])`).test(raw)) return deny(`Push only the run branch, and name it: git push <remote> ${run.branch}`)
  }
  if (gitDoes(text, 'commit') && !inTree) return deny("The run does not commit in the user's checkout. Commit in the run worktree.")
  return null
}

// A subagent needs an open place with its name. "factory.mjs" opens places, and keeps them inside the settings.
function agentRule({ input, run, launch }, args) {
  // Claude Code uses this one to open a web page.
  if (args.subagent_type === 'web-fetch') return null
  if (input.agent_id) return deny(`Only the main session starts subagents, because the user set how many can run. ${REPORT}`)
  const text = `${args.name ?? ''} ${args.description ?? ''}`
  const named = (a) => new RegExp(`(^|[^\\w-])${a.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'i').test(text)
  const free = (run.agents ?? []).some((a, i) => a.open && named(a) && launch(i))
  return free ? null : deny('This subagent has no free place. Run first: take or control for a builder, or agent <kind> <name> for the others. Put that name in the description. To continue a subagent that ran already, send it a message.')
}

// Returns null for "no opinion": then the normal permission rules of Claude Code decide.
export function decide(context) {
  const { input, root, run } = context
  const { tool_name: tool, tool_input: args = {} } = input
  if (tool === 'Agent' || tool === 'Task') return agentRule(context, args)
  if (tool === 'Bash' || tool === 'PowerShell') return commandRule(context, args.command ?? '')
  const given = args.file_path ?? args.notebook_path ?? args.path
  const path = real(resolve(input.cwd ?? root, given ?? '.'))
  if (['Read', 'Grep', 'Glob'].includes(tool)) {
    const hidden = join(root, '.factory', 'runs', run.id, 'hidden')
    const widest = tool === 'Read' ? hidden : join(root, '.factory')
    const search = tool === 'Glob' && slashes(args.pattern ?? '').includes('hidden')
    return input.agent_id && (inside(hidden, path) || search || (inside(widest, path) && inside(path, hidden))) ? deny(`This folder is not for you. ${REPORT}`) : null
  }
  return fileRule(context, path)
}

// ---------- the hook ----------

export const sessionsDir = (root) => join(root, '.factory', 'runs', 'sessions')

function loadRun(root) {
  const runs = join(root, '.factory', 'runs')
  for (const d of existsSync(runs) ? readdirSync(runs) : []) {
    const file = join(runs, d, 'run.json')
    if (!existsSync(file)) continue
    const run = JSON.parse(readFileSync(file, 'utf8'))
    if (!run.finished) return run
  }
  return null
}

function hook(rootArgument) {
  const input = JSON.parse(readFileSync(0, 'utf8'))
  const root = real(rootArgument)
  const mark = join(sessionsDir(root), String(input.session_id).replace(/[^\w-]/g, '_'))
  if (!input.agent_id && /factory\.mjs/.test(input.tool_input?.command ?? '')) {
    mkdirSync(sessionsDir(root), { recursive: true })
    writeFileSync(mark, new Date().toISOString())
  }
  // The user can work in the same project in another session. The run must not stop them there.
  if (!existsSync(mark)) return null
  const run = loadRun(root)
  if (!run) return null
  const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true }).stdout.trim()
  const answer = decide({
    input, root, run,
    head: () => git('rev-parse', run.branch),
    // Each place starts one subagent. The file says that it did.
    launch(index) {
      const folder = join(root, '.factory', 'runs', run.id, 'agents')
      mkdirSync(folder, { recursive: true })
      try { writeFileSync(join(folder, `place-${index}`), '', { flag: 'wx' }); return true } catch (e) { if (e.code !== 'EEXIST') throw e }
      return false
    },
    bind(agent, tree) {
      const file = join(root, '.factory', 'runs', run.id, 'agents', agent.replace(/[^\w-]/g, '_'))
      mkdirSync(dirname(file), { recursive: true })
      try { writeFileSync(file, tree, { flag: 'wx' }); return tree } catch (e) { if (e.code !== 'EEXIST') throw e }
      return readFileSync(file, 'utf8')
    },
    improveDirs() {
      const claude = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
      const setup = join(process.env.SELF_IMPROVE_HOME || join(claude, 'self-improve'), 'setup.json')
      if (!existsSync(setup)) return []
      const { copy, sourceDir } = JSON.parse(readFileSync(setup, 'utf8'))
      return { source: [sourceDir, join(claude, 'skills')], installed: [join(claude, 'skills')], project: [] }[copy].filter(Boolean).map(real)
    },
  })
  if (answer?.decision === 'deny') appendFileSync(join(root, '.factory', 'runs', run.id, 'guard.log'), `${input.agent_id ? 'subagent' : 'main session'}, ${input.tool_name}: ${answer.reason.replace(REPORT, '').trim()}\n`)
  return answer
}

if (process.argv[1] && real(process.argv[1]) === real(GUARD)) {
  const answer = hook(process.argv[2])
  if (answer) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: answer.decision, permissionDecisionReason: `software-factory guard: ${answer.reason}` } }))
}

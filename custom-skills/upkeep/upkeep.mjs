// Finds what a script can see in a set of skills: broken names, old copies, changed sources, and what the user confirmed.
// Node 18+, no packages. It changes no skill.
//
//   status                      each skill and CLAUDE.md: did the user confirm it, and did it change since then?
//   check [skill ...]           dead links and sections, skills that do not exist, installed copies that differ, and rules that
//                               two skills repeat. With names: also the related skills
//   sources [skill ...]         ask GitHub what changed in the projects that a skill names with a commit
//   wishes <item>               what the user wants from it: approved lessons of self-improve, and confirmed answers
//   confirm <item> --case <situation> --want <the user's words> --result agree|explained|changed|open
//   done                        the full run is complete: later runs compare with now
//
// Add --skills <folder> to name the folder with the skill folders. Without it: the setup of self-improve, then a folder of
// skills in this project, then ~/.claude/skills. The state is in ~/.claude/self-improve (or $SELF_IMPROVE_HOME).
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const CLAUDE = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
const STATE = process.env.SELF_IMPROVE_HOME || join(CLAUDE, 'self-improve')
const RESULTS = ['agree', 'explained', 'changed', 'open']
const REMIND_AFTER = 10

class Refusal extends Error {}
const refuse = (message) => { throw new Refusal(message) }
const read = (path) => readFileSync(path, 'utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n')
const readJson = (path, empty) => {
  if (!existsSync(path)) return empty
  try { return JSON.parse(read(path)) } catch (e) { return refuse(`${path} is not correct JSON: ${e.message}`) }
}
const slashes = (path) => path.replaceAll('\\', '/')

// ---------- links ----------

const FENCE = /^(`{3,}|~{3,}).*?^\1/gms
export const skillNames = (dir) => (existsSync(dir) ? readdirSync(dir).filter((d) => existsSync(join(dir, d, 'SKILL.md'))) : [])
const filesIn = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  if (e.name === 'node_modules' || e.name.startsWith('.')) return []
  const path = join(dir, e.name)
  return e.isDirectory() ? filesIn(path) : [path]
}).sort()
const markdown = (dir) => filesIn(dir).filter((f) => f.endsWith('.md'))

// A path in a code block is an example. A path with <...> or * is a pattern.
function linkedPaths(text) {
  const prose = text.replace(FENCE, '')
  const links = [...prose.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]).filter((l) => !/^([a-z]+:|#)/i.test(l))
  const names = [...prose.matchAll(/`((?:\.\.\/[\w-]+|references)\/[\w./-]+\.\w+)`/g)].map((m) => m[1])
  return [...links, ...names].map((l) => l.split('#')[0]).filter((l) => !/[<>*]/.test(l))
}

const HEADING = /^#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/gm
const headings = (text) => [...text.replace(FENCE, '').matchAll(HEADING)].map((m) => m[1])
// As GitHub makes the address of a heading
const anchor = (heading) => heading.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-')
const plainHeading = (heading) => heading.replace(/^\d+[a-z]?\.\s+/, '').replace(/[`*]/g, '').toLowerCase()

// The sections of Markdown files that a text points to: a link with "#", or "<heading>" in a named file or skill.
function deadSections(text, from, skillsDir) {
  const prose = text.replace(FENCE, '')
  const problems = []
  for (const [, path, id] of prose.matchAll(/\]\(([^)\s#]*)#([^)\s]+)\)/g)) {
    if (/^[a-z]+:/i.test(path) || /[<>*]/.test(path)) continue
    const file = path ? resolve(dirname(from), path) : from
    if (file.endsWith('.md') && existsSync(file) && !headings(read(file)).some((h) => anchor(h) === id)) problems.push(`${path}#${id}`)
  }
  for (const [, name, target] of prose.matchAll(/"([A-Z][^"\n]{2,60})" in (?:the )?`([\w./-]+)`/g)) {
    const file = target.endsWith('.md') ? resolve(dirname(from), target) : join(skillsDir, target, 'SKILL.md')
    if (existsSync(file) && !headings(read(file)).some((h) => plainHeading(h) === name.toLowerCase())) problems.push(`"${name}" in ${target}`)
  }
  return problems
}

// `label` gives the name of a file in a message. `extra` holds files outside the skills, such as a README.
export function linkProblems(skillsDir, { names = skillNames(skillsDir), extra = [], label = (f) => slashes(relative(skillsDir, f)) } = {}) {
  const problems = []
  for (const file of [...names.flatMap((n) => markdown(join(skillsDir, n))), ...extra]) {
    const text = read(file)
    const skill = extra.includes(file) ? null : slashes(relative(skillsDir, file)).split('/')[0]
    // A script path in a skill starts at that skill's folder, or at the named skill's folder.
    for (const link of linkedPaths(text)) {
      if (!existsSync(resolve(dirname(file), link)) && !(skill && existsSync(resolve(skillsDir, skill, link)))) problems.push(`${label(file)}: ${link} does not exist.`)
    }
    for (const section of deadSections(text, file, skillsDir)) problems.push(`${label(file)}: there is no section ${section}.`)
    for (const [, folder, path] of text.matchAll(/<(this|skills|[\w-]+) folder>\/([\w./-]+\.\w+)/g)) {
      if (folder === 'this' && !skill) continue
      const base = folder === 'skills' ? skillsDir : join(skillsDir, folder === 'this' ? skill : folder)
      if (existsSync(base) && !existsSync(join(base, path))) problems.push(`${label(file)}: <${folder} folder>/${path} does not exist.`)
    }
  }
  return [...new Set(problems)]
}

// ---------- names of other skills ----------

const frontmatter = (text) => text.match(/^---\n([^]*?)\n---/)?.[1] ?? ''
const isUserOnly = (dir, name) => /^disable-model-invocation:\s*true/m.test(frontmatter(read(join(dir, name, 'SKILL.md'))))
// The sources name skills of other people.
const withoutSources = (text) => text.replace(FENCE, '').replace(/^## Sources?\s*$[^]*/m, '')

// Things that a person must look at: the sentence can be correct.
export function nameHints(dir, names = skillNames(dir)) {
  const known = skillNames(dir)
  const hints = []
  for (const name of names) {
    for (const file of markdown(join(dir, name))) {
      for (const line of withoutSources(read(file)).split('\n')) {
        for (const [, verb, other] of line.matchAll(/(?:\b(use|follow|start|load|run) )?the `([a-z][\w-]*)` skill\b/gi)) {
          const where = `${slashes(relative(dir, file))}: "${line.trim().slice(0, 110)}"`
          if (!known.includes(other)) { if (!/\binstalled\b/.test(line)) hints.push(`${where} names \`${other}\`, which is not in this folder.`) }
          else if (verb && isUserOnly(dir, other) && !line.includes(`${other}/SKILL.md`)) hints.push(`${where} tells Claude to use \`${other}\`, but only the user can start it. Give the path of its file.`)
        }
      }
    }
  }
  return [...new Set(hints)]
}

// The skills that name this one, and the ones that it names. A rule that changes here can disagree with them.
export function related(dir, name) {
  const known = skillNames(dir)
  const names = (from, to) => markdown(join(dir, from)).some((f) => new RegExp(`(\`/?${to}\`|\\.\\./${to}/|<${to} folder>|/${to}[ \`])`).test(withoutSources(read(f))))
  return known.filter((k) => k !== name && (names(name, k) || names(k, name)))
}

// ---------- repeated rules ----------

// Shorter sentences are mostly common phrases, such as "If there is more than one, ask which one."
const MIN_WORDS = 11
const NEAR = 0.6
const ALLOWED = join('upkeep', 'repeats.json')
const wordsOf = (text) => text.replace(/\]\([^)]*\)/g, ' ').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'_.-]*[\p{L}\p{N}]|[\p{L}\p{N}]/gu) ?? []

// The sentences of a Markdown text, with their lines. Headings, examples in code blocks and sources are not rules.
export function sentences(text) {
  const blank = (part) => part.replace(/[^\n]/g, ' ')
  const prose = text.replace(/^---\n[^]*?\n---/, blank).replace(FENCE, blank).replace(/^## Sources?\s*$[^]*/m, blank).replace(/^#.*$/gm, blank)
  const found = []
  // A paragraph can continue on the next line. A list item, a table cell and a quote start a new one.
  for (const block of prose.matchAll(/(?:(?!\n[ \t]*(?:\n|[-*+>|][ \t]|\d+\.[ \t]|$))[^|])+/g)) {
    let at = block.index
    for (const part of block[0].split(/(?<=[.!?][*"')]*)(?=\s+[*"'`[(]*[\p{Lu}])/u)) {
      const words = wordsOf(part)
      if (words.length >= MIN_WORDS) found.push({ line: text.slice(0, at + part.search(/\S/)).split('\n').length, text: part.replace(/\s+/g, ' ').replace(/^ ?(?:[-*+>]|\d+\.) /, '').trim(), words, key: words.join(' ') })
      at += part.length
    }
  }
  return found
}

// The share of word pairs that two sentences have in common, so that the order counts too.
const pairs = (words) => new Set(words.slice(1).map((w, i) => `${words[i]} ${w}`))
function likeness(a, b) {
  if (Math.min(a.size, b.size) / Math.max(a.size, b.size) < NEAR / (2 - NEAR)) return 0
  let both = 0
  for (const p of a) if (b.has(p)) both++
  return (2 * both) / (a.size + b.size)
}

// Rules that more than one skill has. `exact`: the same words. `near`: almost the same words, so a person must look.
// The user can keep a repeat on purpose: upkeep/repeats.json is a list of { "text", "why" }. `unused` are its old entries.
export function repeats(dir, names = skillNames(dir)) {
  const allowed = readJson(join(dir, ALLOWED), [])
  if (!Array.isArray(allowed) || allowed.some((a) => !a?.text?.trim() || !a.why?.trim())) refuse(`${slashes(join(dir, ALLOWED))} must be a list of { "text": <the sentence>, "why": <the reason> }.`)
  const kept = new Set(allowed.map((a) => wordsOf(a.text).join(' ')))
  // A sentence that points to another skill is the cure and not the problem, and a credit is not a rule.
  const known = skillNames(dir)
  const points = (s) => /github\.com\//.test(s.text) || [...s.text.matchAll(/`\/?([a-z][\w-]*)`|\.\.\/([\w-]+)\//g)].some((m) => (m[1] ?? m[2]) !== s.skill && known.includes(m[1] ?? m[2]))
  const all = known.flatMap((skill) => markdown(join(dir, skill)).flatMap((file) => sentences(read(file)).map((s) => ({ ...s, skill, at: `${slashes(relative(dir, file))}:${s.line}` })))).filter((s) => !points(s))
  const groups = new Map()
  for (const s of all) groups.set(s.key, [...(groups.get(s.key) ?? []), s])
  const unused = allowed.filter((a) => !groups.has(wordsOf(a.text).join(' '))).map((a) => a.text)
  const rules = [...groups.values()].filter((g) => !kept.has(g[0].key)).map((g) => ({ g, pairs: pairs(g[0].words), skills: new Set(g.map((s) => s.skill)) }))
  const keptPairs = [...kept].map((k) => pairs(k.split(' ')))
  const wanted = (skills) => [...skills].some((s) => names.includes(s))
  const exact = rules.filter((r) => r.skills.size > 1 && wanted(r.skills)).map(({ g }) => ({ text: g[0].text, at: g.map((s) => s.at) }))
  const near = []
  for (let i = 0; i < rules.length; i++) for (let j = i + 1; j < rules.length; j++) {
    const [a, b] = [rules[i], rules[j]]
    const skills = new Set([...a.skills, ...b.skills])
    if (skills.size < 2 || !wanted(skills)) continue
    const like = likeness(a.pairs, b.pairs)
    // Two versions of one sentence that the user keeps on purpose are no news
    if (like >= NEAR && !keptPairs.some((k) => likeness(k, a.pairs) >= NEAR && likeness(k, b.pairs) >= NEAR)) near.push({ like, a: a.g[0], b: b.g.find((s) => s.skill !== a.g[0].skill) ?? b.g[0] })
  }
  return { exact, near: near.sort((x, y) => y.like - x.like).map(({ like, a, b }) => ({ like: Math.round(like * 100), a: { text: a.text, at: a.at }, b: { text: b.text, at: b.at } })), unused }
}

export const repeatLine = (r) => `"${r.text}" is in ${r.at.join(' and ')}.`

// ---------- sources ----------

// "- Name: `a` and `b` (github.com/owner/repo at commit `abc1234`, MIT)"
export function readSources(text) {
  const found = []
  for (const line of text.split('\n')) {
    let from = 0
    for (const m of line.matchAll(/github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?(?=[\s,;)/`]|\.?$)(?:[^`;)]*? at commit `([0-9a-f]{7,40})`)?/g)) {
      const words = [...line.slice(from, m.index).matchAll(/`([\w./-]+)`/g)].map((w) => w[1])
      from = m.index + m[0].length
      if (!found.some((f) => f.repo === m[1] && f.commit === (m[2] ?? null) && f.words.join() === words.join())) found.push({ repo: m[1], commit: m[2] ?? null, words, removed: line.includes('now removed') })
    }
  }
  return found
}

const MOST_FILES = 300
async function askGitHub(repo, commit) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}/compare/${commit}...HEAD`, { headers: { 'User-Agent': 'upkeep', Accept: 'application/vnd.github+json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, signal: AbortSignal.timeout(30_000) })
    if (!r.ok) return { problem: r.status === 404 ? 'GitHub does not find this project or commit' : r.status === 403 || r.status === 429 ? 'GitHub allows no more questions now. Set GITHUB_TOKEN, or try again in an hour' : `GitHub answers ${r.status}` }
    const { ahead_by: ahead, files = [] } = await r.json()
    return { ahead, files: files.map((f) => ({ path: f.filename, status: f.status })) }
  } catch (e) {
    return { problem: `GitHub does not answer: ${e.cause?.code ?? e.message}` }
  }
}

// The changed files that belong to a name in the source line, such as skills/tdd/SKILL.md for `tdd`.
const belongs = (path, word) => `/${path.toLowerCase()}/`.replace(/\.(md|mdc)\/$/, '/').includes(`/${word.toLowerCase().replace(/\.(md|mdc)$/, '')}/`)

export async function sourceReport(dir, names = skillNames(dir), ask = askGitHub) {
  const uses = names.flatMap((name) => readSources(read(join(dir, name, 'SKILL.md'))).map((s) => ({ name, ...s })))
  const keys = [...new Set(uses.filter((u) => u.commit).map((u) => `${u.repo}@${u.commit}`))]
  const answers = new Map(await Promise.all(keys.map(async (k) => [k, await ask(...k.split('@'))])))
  const changed = []
  const unsure = []
  let same = 0
  for (const u of uses) {
    if (!u.commit) { unsure.push(`${u.name}: ${u.repo} has no commit in the text, so nobody can compare it.`); continue }
    const { problem, ahead, files } = answers.get(`${u.repo}@${u.commit}`)
    if (problem) { unsure.push(`${u.name}: ${u.repo} at ${u.commit}: ${problem}.`); continue }
    const hits = files.filter((f) => u.words.some((w) => belongs(f.path, w)) && !(u.removed && f.status === 'removed'))
    if (hits.length) changed.push(`${u.name}: ${u.repo}, ${ahead} commits after ${u.commit}: ${hits.map((f) => `${f.path} (${f.status})`).join(', ')}\n  https://github.com/${u.repo}/compare/${u.commit}...HEAD`)
    else if (!u.words.length && ahead) unsure.push(`${u.name}: ${u.repo} has ${ahead} newer commits, and the text names no file. Look: https://github.com/${u.repo}/compare/${u.commit}...HEAD`)
    else if (files.length >= MOST_FILES) unsure.push(`${u.name}: ${u.repo} changed too many files for one answer of GitHub. Compare it in a clone.`)
    else same++
  }
  return { changed, unsure: [...new Set(unsure)], same }
}

// ---------- items and what the user confirmed ----------

const savedSetup = () => readJson(join(STATE, 'setup.json'), null)
const projectRoot = () => {
  const r = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8', windowsHide: true })
  return r.status === 0 ? r.stdout.trim() : process.cwd()
}

function skillsFolder(given) {
  if (given) return skillNames(given).length ? resolve(given) : refuse(`${given} has no <skill>/SKILL.md.`)
  const s = savedSetup()
  if (s?.copy === 'source' && existsSync(s.sourceDir)) return resolve(s.sourceDir)
  const root = projectRoot()
  const own = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => join(root, e.name))
  const places = s?.copy === 'installed' ? [] : [...(s?.copy === 'project' ? [] : own), join(root, '.claude', 'skills')]
  return places.find((d) => skillNames(d).length) ?? (skillNames(join(CLAUDE, 'skills')).length ? join(CLAUDE, 'skills') : refuse('There is no folder with skills. Name it: --skills <folder>'))
}

// Tests do not change what a skill does. Line endings do not count: git can change them.
const isTest = (path) => /(^|\/)tests\/|\.test\.\w+$/.test(path)
function fingerprint(path, isDir) {
  const hash = createHash('sha256')
  for (const f of isDir ? filesIn(path) : [path]) {
    const name = isDir ? slashes(relative(path, f)) : ''
    if (!isTest(name)) hash.update(`${name}\0`).update(readFileSync(f, 'latin1').replaceAll('\r\n', '\n')).update('\0')
  }
  return hash.digest('hex').slice(0, 16)
}

function allItems(dir) {
  const rules = [['CLAUDE.md:global', join(CLAUDE, 'CLAUDE.md')], ['CLAUDE.md:project', join(projectRoot(), 'CLAUDE.md')]].filter(([, path]) => existsSync(path))
  return [...skillNames(dir).map((name) => ({ name, path: join(dir, name), now: fingerprint(join(dir, name), true) })), ...rules.map(([name, path]) => ({ name, path, now: fingerprint(path, false) }))]
}
const itemOf = (dir, name) => allItems(dir).find((i) => i.name === name) ?? refuse(`"${name}" is not a skill of ${dir}, and not a CLAUDE.md. Run: status`)

const LOG = join(STATE, 'upkeep.json')
const log = () => readJson(LOG, { answers: [], runs: [] })
function saveLog(value) {
  mkdirSync(STATE, { recursive: true })
  writeFileSync(`${LOG}.tmp`, `${JSON.stringify(value, null, 2)}\n`)
  renameSync(`${LOG}.tmp`, LOG)
}

const edits = () => {
  const dir = join(STATE, 'edits')
  return existsSync(dir) ? readdirSync(dir).sort().map((d) => readJson(join(dir, d, 'edit.json'), null)).filter(Boolean) : []
}
const isProject = (item) => item === 'CLAUDE.md:project'
// A project CLAUDE.md is a different text in each project.
const answersFor = (item) => log().answers.filter((a) => a.item === item.name && (!isProject(item.name) || a.path === item.path))

function stateOf(item) {
  const last = answersFor(item).at(-1)
  if (!last) return 'never confirmed'
  if (last.result === 'open') return `open question since ${last.at.slice(0, 10)}`
  return last.fingerprint === item.now ? `confirmed ${last.at.slice(0, 10)}` : `changed since you confirmed it on ${last.at.slice(0, 10)}`
}

// The fixes of upkeep itself start their reason with "upkeep:". They are no reason for a new run.
function reminder() {
  const since = log().runs.at(-1)?.at ?? ''
  const count = edits().filter((e) => e.status === 'committed' && e.at > since && !/^upkeep:/i.test(e.why)).length
  return count >= REMIND_AFTER ? [`${count} edits since ${since ? 'the last upkeep run' : 'the start of the log'}. Suggest to the user: /upkeep`] : []
}

function requireText(value, flag) {
  return value?.trim() ? value.trim() : refuse(`Add ${flag} with text.`)
}

const section = (title, lines, empty) => [`${title}:`, ...(lines.length ? lines.map((l) => `- ${l}`) : [`  ${empty}`])]

const commands = {
  status(_, dir) {
    const run = log().runs.at(-1)
    const rows = allItems(dir).map((i) => {
      const before = run?.items[isProject(i.name) ? `${i.name} ${i.path}` : i.name]
      return `${i.name.padEnd(30)} ${stateOf(i)}${!run ? '' : before ? (before === i.now ? '' : ', changed since the last run') : ', new since the last run'}`
    })
    return [`Skills: ${dir}`, run ? `Last full run: ${run.at.slice(0, 10)}` : 'There was no full run yet.', ...rows, ...reminder()].join('\n')
  },

  check(names, dir) {
    for (const n of names) if (!skillNames(dir).includes(n)) refuse(`"${n}" is not a skill of ${dir}.`)
    const wanted = names.length ? names : skillNames(dir)
    const installed = join(CLAUDE, 'skills')
    const problems = linkProblems(dir, { names: wanted })
    for (const n of wanted) {
      const head = frontmatter(read(join(dir, n, 'SKILL.md')))
      if (head.match(/^name:\s*["']?([^"'\n]+?)["']?\s*$/m)?.[1] !== n) problems.push(`${n}/SKILL.md: "name" is not the folder name.`)
      if (!/^description:\s*\S/m.test(head)) problems.push(`${n}/SKILL.md: there is no description.`)
    }
    const same = existsSync(installed) && realpathSync.native(installed) === realpathSync.native(dir)
    const copies = same ? [] : wanted.flatMap((n) => (!existsSync(join(installed, n)) ? [`${n} is not installed.`] : fingerprint(join(installed, n), true) !== fingerprint(join(dir, n), true) ? [`${n}: the installed copy differs from the source.`] : []))
    if (problems.length) process.exitCode = 1
    const { exact, near, unused } = repeats(dir, wanted)
    return [
      ...section('Broken', problems, 'nothing'), ...section('Installed copies', copies, same ? 'this is the installed folder' : 'all equal'), ...section('Look at these', nameHints(dir, wanted), 'nothing'),
      ...section('The same rule in two skills. The user decides: one home, or both on purpose', exact.map(repeatLine), 'nothing'),
      ...section('Almost the same rule. It can be correct', near.map((n) => `${n.like}% alike\n    ${n.a.at}: "${n.a.text}"\n    ${n.b.at}: "${n.b.text}"`), 'nothing'),
      ...(unused.length ? section(`Old entries of ${slashes(ALLOWED)}, which no skill has now`, unused) : []),
      ...names.flatMap((n) => section(`Compare the rules of ${n} with`, related(dir, n), 'no other skill')), ...reminder(),
    ].join('\n')
  },

  async sources(names, dir) {
    for (const n of names) if (!skillNames(dir).includes(n)) refuse(`"${n}" is not a skill of ${dir}.`)
    const { changed, unsure, same } = await sourceReport(dir, names.length ? names : undefined)
    return [...section('The author changed it', changed, 'nothing'), ...section('Not known', unsure, 'nothing'), `No change in the named files: ${same}`].join('\n')
  },

  wishes([name], dir) {
    const item = itemOf(dir, name)
    const ours = (i) => (i.name ? i.name === item.name : resolve(i.path) === resolve(item.path))
    const lessons = edits().filter((e) => ['committed', 'undone'].includes(e.status) && e.items.some(ours))
    return [
      ...section('Lessons of self-improve', lessons.map((e) => `${e.at.slice(0, 10)}, edit ${e.id}${e.status === 'undone' ? ', UNDONE, so the user can want the opposite' : ''}: ${e.why}${e.approved ? ` The user said: "${e.approved}"` : ' The user did not approve it.'}`), 'none'),
      ...section('Confirmed answers', answersFor(item).map((a) => `${a.at.slice(0, 10)}, ${a.result}: ${a.case} The user wants: "${a.want}"`), 'none'),
      `State: ${stateOf(item)}`,
    ].join('\n')
  },

  confirm([name], dir, o) {
    const item = itemOf(dir, name)
    const entry = { at: new Date().toISOString(), item: item.name, path: item.path, fingerprint: item.now, case: requireText(o.case, '--case <the situation>'), want: requireText(o.want, "--want <the user's words>") }
    if (!RESULTS.includes(o.result)) refuse('Add --result agree (the skill does this), explained (the user did not know it, and agrees now), changed (the skill was corrected) or open (no decision).')
    const value = log()
    value.answers.push({ ...entry, result: o.result })
    saveLog(value)
    return `Recorded. ${item.name}: ${stateOf(item)}`
  },

  done(_, dir) {
    const value = log()
    value.runs.push({ at: new Date().toISOString(), items: Object.fromEntries(allItems(dir).map((i) => [isProject(i.name) ? `${i.name} ${i.path}` : i.name, i.now])) })
    saveLog(value)
    return 'The run is recorded. The next run shows what changed after now.'
  },
}

async function main() {
  const text = { type: 'string' }
  try {
    const { values, positionals: [name, ...rest] } = parseArgs({ allowPositionals: true, options: { skills: text, case: text, want: text, result: text } })
    const command = Object.hasOwn(commands, name ?? '') ? commands[name] : refuse(`Use one of these commands: ${Object.keys(commands).join(', ')}`)
    console.log(await command(rest, skillsFolder(values.skills), values))
  } catch (e) {
    if (!(e instanceof Refusal) && !e.code?.startsWith?.('ERR_PARSE_ARGS')) throw e
    console.error(`REFUSED: ${e.message}`)
    process.exitCode = 2
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()

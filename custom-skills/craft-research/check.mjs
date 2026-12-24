// Checks a craft brief: each rule needs an id, a source and a check that is not an opinion. Node 18+, no packages.
//
//   node check.mjs <brief.md> ... [--links]     with --links, also open each link
//   node check.mjs --look <note.md>             check the note of a builder that looked at its result
//
// It cannot judge if a source says what the rule says, or if a rule is good. A reader must do that.
import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const MIN_RULES = 3
const MAX_RULES = 6
const LINK = /\]\((https?:\/\/[^\s)]+)\)/g
const KIND = /^(standard|study|expert|example|skill):\s*\S/i
const OPINION = /\b(looks?|feels?|sounds?|reads?) (\w+ )?(good|great|nice|clean|right|fine|well|modern|professional|polished|natural)\b|\b(is|are) (\w+ )?(clear|clean|nice|good|readable|intuitive|modern|beautiful|appropriate|easy to \w+|user-friendly)\b/i

// The text after "**<name>:**", up to the next field, heading or the end.
const part = (text, name) => text.match(new RegExp(`(?:^|\\n)\\*\\*${name}:\\*\\*([^]*?)(?=\\n\\*\\*[A-Z][^*\\n]*:\\*\\*|\\n#|$)`))?.[1].trim() ?? ''

export function readBrief(text) {
  const clean = text.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n')
  const rules = clean.split(/^(?=### )/m).slice(1).map((block) => {
    const heading = block.split('\n')[0]
    const [, id = '', rule = ''] = heading.match(/^### ([\w-]+):\s*(.*)/) ?? []
    return { id, rule: rule.trim(), heading, source: part(block, 'Source'), check: part(block, 'Check') }
  })
  return { text: clean, rules }
}

export function briefProblems(topic, text) {
  const { text: clean, rules } = readBrief(text)
  const problems = []
  for (const name of ['For', 'Looked at']) if (!part(clean, name)) problems.push(`"**${name}:**" is missing or empty`)
  if (!/^## Not settled\s*\n\s*[^\s#]/m.test(clean)) problems.push('The section "## Not settled" is missing or empty. Write "None." if there is nothing')
  const look = clean.split(/^## How to look at it\s*$/m)[1]?.split(/^## /m)[0] ?? ''
  if (!/`[^`]+`/.test(look) || !/^- .*\w/m.test(look)) problems.push('The section "## How to look at it" needs the command or tool in backticks, and a list of what to look for')
  const examples = clean.split(/^## Good examples\s*$/m)[1]?.split(/^## /m)[0] ?? ''
  if (!/^- .*(\]\(https?:\/\/[^\s)]+\)|`[^`]+`).*\w/m.test(examples)) problems.push('The section "## Good examples" needs at least one work, with a link or a file in backticks, and what makes it good')
  if (rules.length < MIN_RULES || rules.length > MAX_RULES) problems.push(`The brief has ${rules.length} rules. Give ${MIN_RULES} to ${MAX_RULES}`)
  const seen = new Set()
  for (const r of rules) {
    const name = r.id || `"${r.heading}"`
    if (!r.rule || !new RegExp(`^${topic}-\\d+$`).test(r.id)) problems.push(`${name}: write the heading as "### ${topic}-1: <the rule>"`)
    if (r.id && seen.has(r.id)) problems.push(`${name}: this id exists two times`)
    seen.add(r.id)
    if ([r.rule, r.source, r.check].some((x) => /^<[^>]+>/.test(x))) problems.push(`${name}: this still has the text of the template`)
    const fromSkill = /^skill:/i.test(r.source)
    if (!KIND.test(r.source)) problems.push(`${name}: "Source" must start with standard:, study:, expert:, example: or skill:`)
    else if (fromSkill && !/`[^`]+`/.test(r.source)) problems.push(`${name}: "Source" must name the skill and its file in backticks`)
    else if (!fromSkill && !r.source.match(LINK)) problems.push(`${name}: "Source" has no link. Write [name](https://...)`)
    const opinion = r.check.replace(/"[^"]*"|`[^`]*`/g, '').match(OPINION)
    if (!r.check) problems.push(`${name}: "Check" is missing`)
    else if (opinion) problems.push(`${name}: "Check" is an opinion ("${opinion[0]}"). Say what to do, and what you see if it passes`)
  }
  return problems
}

const LOOK_FIELDS = ['Files', 'Saw', 'Weakest', 'Changed']

export function readLook(text) {
  const clean = text.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n')
  return Object.fromEntries(LOOK_FIELDS.map((name) => [name, part(clean, name)]))
}

// `folder` is the folder of the note. A path in "Files" starts there.
export function lookProblems(text, folder) {
  const fields = readLook(text)
  const problems = []
  for (const name of LOOK_FIELDS) {
    if (/^(none|n\/a|nothing|todo|-)?\.?$/i.test(fields[name])) problems.push(`"**${name}:**" is missing or has no answer${name === 'Changed' ? '. If you changed nothing, write "none:" and the reason' : ''}`)
    else if (/^<[^>]+>\.?$/.test(fields[name])) problems.push(`"${name}" still has the text of the template`)
  }
  const files = [...fields.Files.matchAll(/`([^`]+)`/g)].map((m) => m[1])
  if (fields.Files && !files.length) problems.push('"Files" must name what you looked at, in backticks')
  for (const file of files) if (!existsSync(resolve(folder, file))) problems.push(`"Files" names ${file}, which does not exist in ${folder}`)
  return problems
}

// Only a page that does not exist is a problem. Many sites refuse scripts, and that proves nothing.
async function deadLinks(text) {
  const links = [...new Set([...text.matchAll(LINK)].map((m) => m[1]))]
  const results = await Promise.all(links.map(async (link) => {
    try {
      const r = await fetch(link, { signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'Mozilla/5.0 (link check)' } })
      await r.body?.cancel()
      return [404, 410].includes(r.status) ? `${link} does not exist (${r.status})` : null
    } catch (e) {
      return e.cause?.code === 'ENOTFOUND' ? `${link} does not exist (no such site)` : null
    }
  }))
  return results.filter(Boolean)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const look = process.argv.includes('--look')
  const files = process.argv.slice(2).filter((a) => !['--links', '--look'].includes(a))
  if (!files.length || process.argv.includes('--help')) { console.error('Use: node check.mjs <brief.md> ... [--links], or: node check.mjs --look <note.md>'); process.exit(2) }
  const problems = []
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    const found = look ? lookProblems(text, dirname(resolve(file))) : briefProblems(basename(file, '.md'), text)
    if (process.argv.includes('--links')) found.push(...await deadLinks(text))
    problems.push(...found.map((p) => `${file}: ${p}`))
  }
  console.log(problems.length ? problems.join('\n') : look ? 'The note is complete.' : 'The brief is complete. Open a sample of the links, to see that they say what the rules say.')
  if (problems.length) process.exitCode = 1
}

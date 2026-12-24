// Checks the TLA+ model of a run: does each rule hold, and can each rule break? Node 18+, no packages.
//
// The folder "model" of a run has three files:
//   spec.tla   the design. It has "CONSTANT Without".
//   spec.cfg   the rules, and Without = "none".
//   rules.md   each rule in plain words, and what the model leaves out.
//
// A rule that cannot break proves nothing. So the script checks the model again for each rule, with Without = "<rule>".
// The model then leaves out the protection for that rule, and the rule must break.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { runChecker } from './checker.mjs'

const FILES = ['spec.tla', 'spec.cfg', 'rules.md']
const MAX_RULES = 8
const SAME_TIME = 3
const SWITCH = /^([ \t]*(?:CONSTANTS?[ \t]+)?Without[ \t]*=[ \t]*)"none"/m
// These say that the model itself is correct. They need no test in the code.
const OF_THE_MODEL = ['NoDeadlock', 'CHECK_DEADLOCK', 'TypeOK']

const read = (dir, name) => readFileSync(join(dir, name), 'utf8').replaceAll('\r\n', '\n')

export function modelHash(dir) {
  if (FILES.some((f) => !existsSync(join(dir, f)))) return null
  return createHash('sha256').update(FILES.map((f) => read(dir, f)).join('\0')).digest('hex')
}

// "- **OneCharge**: The user pays at most one time."
export function readRules(text) {
  const rules = [...text.matchAll(/^- \*\*([A-Za-z_]\w*)\*\*:[ \t]*(\S.*)$/gm)].map((m) => ({ name: m[1], text: m[2].trim() }))
  const left = text.match(/^## Not in the model[ \t]*\n([^]*?)(?=^## |(?![^]))/m)?.[1].trim() ?? ''
  return { rules, left }
}

function fileProblems(dir) {
  const missing = FILES.filter((f) => !existsSync(join(dir, f)))
  if (missing.length) return [`Write ${missing.map((f) => join(dir, f)).join(', ')}`]
  const { rules, left } = readRules(read(dir, 'rules.md'))
  const names = rules.map((r) => r.name)
  return [
    ...(rules.length ? [] : ['rules.md has no rule. Write each one as "- **RuleName**: <what must always be true>"']),
    ...(rules.length > MAX_RULES ? [`rules.md has ${rules.length} rules, and the limit is ${MAX_RULES}. Keep the rules whose break costs the most`] : []),
    ...(new Set(names).size < names.length ? ['rules.md has a rule two times'] : []),
    ...(left ? [] : ['rules.md has no text under "## Not in the model". Say what the check cannot see']),
    ...(SWITCH.test(read(dir, 'spec.cfg')) ? [] : ['spec.cfg has no line: CONSTANT Without = "none"']),
  ]
}

// The names of the rules in report.md of statechart.
function readReport(text) {
  const line = (title) => text.match(new RegExp(`^## ${title}\\n(.+)$`, 'm'))?.[1].split(', ').map((n) => n.trim()) ?? []
  const broken = [...text.matchAll(/^## (\S+) breaks\n([^]*?)(?=^## |^Wrote |(?![^]))/gm)].map((m) => ({ name: m[1], path: m[2].trim() }))
  return { broken, holds: line('Rules that hold'), unchecked: line('Rules not checked') }
}

async function inGroups(items, work) {
  const results = []
  for (let i = 0; i < items.length; i += SAME_TIME) results.push(...await Promise.all(items.slice(i, i + SAME_TIME).map(work)))
  return results
}

// Returns { problems }, or { rules, left, hash, out, broken, idle }. "idle" names the rules that cannot break.
export async function checkModel(dir) {
  const problems = fileProblems(dir)
  if (problems.length) return { problems }
  const hash = modelHash(dir)
  const { rules, left } = readRules(read(dir, 'rules.md'))
  const checks = join(dir, 'checks')
  mkdirSync(checks, { recursive: true })
  const number = 1 + Math.max(0, ...readdirSync(checks).map((n) => parseInt(n, 10) || 0))
  const out = join(checks, String(number))
  const spec = join(dir, 'spec.tla')
  const result = await runChecker({ spec, config: join(dir, 'spec.cfg'), out })
  if (![0, 1].includes(result.status)) return { problems: [`The check did not run:\n${result.text.trim().split('\n').slice(-25).join('\n')}`] }
  const report = readReport(result.text.replaceAll('\r\n', '\n'))
  const checked = [...report.holds, ...report.broken.map((b) => b.name), ...report.unchecked]
  const names = rules.map((r) => r.name)
  const wrong = [
    ...names.filter((n) => !checked.includes(n)).map((n) => `${n} is in rules.md, but spec.cfg does not check it. Add it as an INVARIANT or a PROPERTY`),
    ...checked.filter((n) => !names.includes(n) && !OF_THE_MODEL.includes(n)).map((n) => `spec.cfg checks ${n}, but rules.md does not say in plain words what it means`),
    ...(report.broken.length ? [] : report.unchecked.map((n) => `TLC did not check ${n}. Make the model smaller. See ${join(out, 'report.md')}`)),
  ]
  if (wrong.length) return { problems: wrong }
  const facts = { rules, left, hash, out, broken: report.broken, idle: [] }
  if (report.broken.length) return facts
  const twins = await inGroups(names, async (name) => {
    const config = `${out}-without-${name}.cfg`
    writeFileSync(config, read(dir, 'spec.cfg').replace(SWITCH, `$1"${name}"`))
    const twin = await runChecker({ spec, config, out: `${out}-without-${name}` })
    return { name, status: twin.status, text: twin.text, breaks: readReport(twin.text.replaceAll('\r\n', '\n')).broken.some((b) => b.name === name) }
  })
  const failed = twins.filter((t) => ![0, 1].includes(t.status))
  if (failed.length) return { problems: failed.map((t) => `The check without the protection for ${t.name} did not run:\n${t.text.trim().split('\n').slice(-10).join('\n')}`) }
  return { ...facts, idle: twins.filter((t) => !t.breaks).map((t) => t.name) }
}

// Checks a cause note, and finds changes that can hide a symptom. Node 18+ and git, no packages.
//
//   node check.mjs <note.md> [<base>]     with <base>, also look at the lines that the change adds
//   node check.mjs --qa <report.md>       check the "Causes" table of a qa report
//
// It cannot judge if the cause is true. A different agent must do that.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { addedLines, changesSince } from '../comment-rules/check.mjs'

const FIELDS = ['Symptom', 'Reproduce', 'Seen', 'Cause', 'Proof', 'Ruled out', 'Fix', 'Same fault', 'Damage', 'Guards', 'Test']
const GUESS = /\b(probably|maybe|perhaps|possibly|presumably|likely|i think|i guess|i believe|unproven|not proven|not sure|seems to|might|could be)\b/i
const PLACE = /`([^`\s]+?):(\d+)(?:-\d+|:\d+)?`/
const EMPTY = /^(none|n\/a|unknown|todo|tbd|\?|-)?\.?$/i

const SIGNS = [
  [/\bcatch\s*(\([^)]*\))?\s*\{\s*(\/\/[^\n]*\n\s*|\/\*[^]*?\*\/\s*)*\}/g, 'an empty catch'],
  [/\.catch\(\s*(\([^)]*\)|\w+)\s*=>\s*(\{\s*\}|null|undefined|\[\]|false)\s*\)/g, 'an empty catch'],
  [/\bexcept\b[^\n:]*:\s*(#[^\n]*\n\s*)?(pass|\.\.\.)(?=\s|$)/g, 'an empty except'],
  [/\brescue\s*(=>\s*\w+\s*)?\n?\s*(nil\s*)?end\b/g, 'an empty rescue'],
  [/\|\|\s*true\s*(?=["'\n]|$)/g, 'a failed command that counts as passed'],
  [/\b(sleep|setTimeout|delay|waitForTimeout)\s*\(/gi, 'a delay'],
  [/\b(max_?)?(retry|retries|attempts)\b/gi, 'a retry'],
  [/\btime_?out(_?ms)?["']?\s*[:=]\s*\d/gi, 'a time limit'],
]

// Returns [{ path, line, what }] for the added lines [{ path, line, text }].
export function hidingSigns(lines) {
  const files = new Map()
  for (const l of lines) if (!/\.(md|txt|rst|lock)$|(^|\/)[\w-]*lock\.(json|yaml)$/i.test(l.path)) files.set(l.path, [...(files.get(l.path) ?? []), l])
  const signs = new Map()
  for (const [path, rows] of files) {
    const text = rows.map((r) => r.text).join('\n')
    for (const [pattern, what] of SIGNS) for (const m of text.matchAll(pattern)) {
      const line = rows[text.slice(0, m.index).split('\n').length - 1].line
      signs.set(`${path}:${line}:${what}`, { path, line, what })
    }
  }
  return [...signs.values()]
}

export function readNote(text) {
  const fields = {}
  const pattern = new RegExp(`^\\*\\*(${FIELDS.join('|')}):\\*\\*`, 'gm')
  const marks = [...text.replaceAll('\r\n', '\n').matchAll(pattern)]
  marks.forEach((m, i) => { fields[m[1]] = m.input.slice(m.index + m[0].length, marks[i + 1]?.index).trim() })
  const cause = fields.Cause?.match(PLACE)
  return {
    fields,
    place: cause && { path: cause[1], line: Number(cause[2]) },
    workaround: /^workaround:/i.test(fields.Fix ?? ''),
    noTest: /^none:\s*\S/i.test(fields.Test ?? ''),
  }
}

// `signs` comes from hidingSigns.
export function noteProblems(text, signs = []) {
  const { fields, place } = readNote(text)
  const problems = []
  for (const name of FIELDS) {
    const value = fields[name]
    if (value === undefined) problems.push(`The field "**${name}:**" is missing`)
    else if (name !== 'Guards' && EMPTY.test(value)) problems.push(`"${name}" has no answer${['Ruled out', 'Damage', 'Test'].includes(name) ? '. Write "none:" and the reason' : ''}`)
    else if (/^<[^>]+>\.?$/.test(value)) problems.push(`"${name}" still has the text of the template`)
  }
  for (const name of ['Cause', 'Proof']) {
    const guess = fields[name]?.replace(/`[^`]*`|"[^"]*"/g, '').match(GUESS)
    if (guess) problems.push(`"${name}" says "${guess[0]}", so the cause is not proven. Test the prediction`)
  }
  if (fields.Cause && !place && !/^outside:\s*\S/i.test(fields.Cause)) problems.push('"Cause" names no place. Write `<file>:<line>`, or start with "outside:" for code that you cannot change')
  if (fields.Proof && !EMPTY.test(fields.Proof) && !/\b(if|when)\b/i.test(fields.Proof)) problems.push('"Proof" has no prediction. Write: If <the cause is true>, then <prediction>. I saw <result>')
  if (fields.Fix && !/^(cause|workaround):\s*\S/i.test(fields.Fix)) problems.push('"Fix" must start with "cause:" or "workaround:"')
  if (/^outside:/i.test(fields.Cause ?? '') && /^cause:/i.test(fields.Fix ?? '')) problems.push('The cause is outside, so the fix is a "workaround:"')
  for (const s of signs) if (!fields.Guards?.includes(s.path)) problems.push(`${s.path}:${s.line} adds ${s.what}. Remove it, or name the file in "Guards" with the correct state that it handles`)
  return problems
}

// Finds a place or a test that does not exist. `linesOf` returns the largest number of lines that a file has, now or
// before the fix, or null if there is no such file. `isFile` says if a file exists now.
export function placeProblems(text, linesOf, isFile) {
  const { fields, place, noTest } = readNote(text)
  const problems = []
  if (place) {
    const lines = linesOf(place.path)
    if (lines === null) problems.push(`"Cause" names ${place.path}, which does not exist. Use the path from the project folder`)
    else if (place.line < 1 || place.line > lines) problems.push(`"Cause" names line ${place.line} of ${place.path}, which has ${lines} lines`)
  }
  if (fields.Test && !noTest && !EMPTY.test(fields.Test)) {
    const named = [...fields.Test.matchAll(/`([^`]+)`/g)].map((m) => m[1].replace(/(:\d+)+$/, ''))
    if (!named.some(isFile)) problems.push('"Test" names no file that exists. Write its path from the project folder in backticks, or "none:" and the reason')
  }
  return problems
}

// Each row is: ticket | proven or not proven | cause | proof.
export function qaProblems(report) {
  const section = report.replaceAll('\r\n', '\n').split(/^## /m).find((s) => s.startsWith('Causes\n'))
  if (!section) return ['The report has no section "Causes"']
  const rows = section.split('\n').filter((l) => l.startsWith('|')).slice(2).map((l) => l.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim()))
  if (!rows.length) return /^No ticket\.$/m.test(section) ? [] : ['The section "Causes" has no row. Give each ticket one row, or write "No ticket."']
  return rows.flatMap(([ticket, status, cause = '', proof = '']) => {
    if (!['proven', 'not proven'].includes(status)) return [`${ticket}: the status must be "proven" or "not proven"`]
    if (EMPTY.test(proof)) return [`${ticket}: say ${status === 'proven' ? 'what proves the cause' : 'what you tried'}`]
    if (status === 'not proven') return []
    const problems = PLACE.test(cause) || /^outside:\s*\S/i.test(cause) ? [] : [`${ticket}: a proven cause needs \`<file>:<line>\`, or "outside:"`]
    return GUESS.test(`${cause} ${proof}`.replace(/`[^`]*`|"[^"]*"/g, '')) ? [...problems, `${ticket}: the text is a guess, so the status is "not proven"`] : problems
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [first, second] = process.argv.slice(2)
  const file = first === '--qa' ? second : first
  if (!file || process.argv.includes('--help')) { console.error('Use: node check.mjs <note.md> [<base>], or node check.mjs --qa <report.md>'); process.exit(2) }
  const text = readFileSync(file, 'utf8')
  let problems
  if (first === '--qa') problems = qaProblems(text)
  else {
    let signs = []
    if (second) {
      try { signs = hidingSigns(addedLines(changesSince(second))) } catch (e) { console.error(e.message); process.exit(2) }
    }
    const git = (...args) => { const r = spawnSync('git', args, { encoding: 'utf8', windowsHide: true, maxBuffer: 256 * 1024 * 1024 }); return r.status === 0 ? r.stdout : null }
    const top = git('rev-parse', '--show-toplevel')?.trim() ?? '.'
    const at = (path) => resolve(top, path)
    const isFile = (path) => existsSync(at(path))
    // The fix can move or delete the faulty line, so the old versions count too
    const old = ['HEAD', ...(second ? [git('merge-base', 'HEAD', second)?.trim()] : [])].filter(Boolean)
    const linesOf = (path) => {
      const versions = [isFile(path) ? readFileSync(at(path), 'utf8') : null, ...old.map((rev) => git('show', `${rev}:${path.replaceAll('\\', '/')}`))].filter((v) => v !== null)
      return versions.length ? Math.max(...versions.map((v) => v.replace(/\n$/, '').split('\n').length)) : null
    }
    problems = [...noteProblems(text, signs), ...placeProblems(text, linesOf, isFile)]
  }
  console.log(problems.length ? problems.join('\n') : 'The note is complete. A different agent must check if it is true.')
  if (problems.length) process.exitCode = 1
}

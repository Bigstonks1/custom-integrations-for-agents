// Finds the comments that break a rule that a script can see, in the lines that a change adds. Node 18+ and git.
//
//   node check.mjs [<base>]     look at what changed since this branch left <base> (default: HEAD), with new files.
//                               Exit 1 if a rule is broken.
//
// It cannot judge if a comment only repeats the code. A reviewer must do that.
import { spawnSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const SLASH = /\.(c|cc|cpp|cs|css|dart|go|h|hpp|java|js|jsx|kt|less|mjs|cjs|php|rs|scala|scss|svelte|swift|ts|tsx|mts|cts|vue)$/i
const HASH = /(\.(bash|ex|exs|pl|ps1|py|r|rb|sh|tf|toml|ya?ml)|(^|\/)(Dockerfile|Makefile))$/i
const DASH = /\.(lua|sql)$/i

const HAS_OWNER = /#\d+|\b[A-Z][A-Z0-9]+-\d+\b|https?:\/\/|\b(TODO|FIXME|HACK|XXX)\s*\([^)]+\)/
// Codes of flake8 and ruff for space, line length, line breaks, import order, quotes and commas.
const STYLE_CODE = /^(E[1235]\d+|W[1235]\d+|I\d+|Q\d+|COM\d+)$/
const turnsOffRealCheck = (t) => /^noqa\b/i.test(t) && !(/^noqa:/i.test(t) && (t.match(/\b[A-Z]+\d+\b/g) ?? ['']).every((c) => STYLE_CODE.test(c)))
const RULES = [
  [(t) => /\b(TODO|FIXME|HACK|XXX)\b/.test(t) && !HAS_OWNER.test(t), 'a TODO with no owner or ticket'],
  [(t) => /\bfix(ed|es) (a|an|the|this) (\w+ )?(bug|issue|crash|error)\b|\bfixed in (#|v?\d)|\b(we|it|this|that|they|there|code) used to\b|\bused to (be|have)\b|\bv\d+ (broke|had|used|did)\b|\bchanged from\b|\bafter the (bug|outage|incident)\b|\bwas (changed|renamed|moved) (from|to|because)\b/i.test(t), 'history: put it in the commit message'],
  [(t) => /@ts-(ignore|nocheck)\b|^type:\s*ignore/.test(t) || turnsOffRealCheck(t), 'a check that is turned off: correct the code'],
]
const HINTS = [
  [/\b(previously|no longer|workaround|temporary|for now)\b/i, 'history or a workaround?'],
  [/^[=*#~_-]{4,}/, 'a banner?'],
]
const CODE = /^(const|let|var)\s+[\w{[].*=|^[\w.]+\([^)]*\);?$|[^\s];$|^(if|for|while)\s*\(.*\)\s*\{|^\}\s*(else\b.*)?$|^import\s.*\sfrom\s+['"]/

function commentOf(line, path) {
  if (SLASH.test(path)) {
    const block = line.trim().match(/^(?:\/\*+|\*(?!\/))(?:\s+(.*?))?(?:\*\/)?$/)
    if (block) return { text: (block[1] ?? '').trim(), doc: true }
  }
  const mark = SLASH.test(path) ? '//' : HASH.test(path) ? '#' : DASH.test(path) ? '--' : null
  if (!mark || line.startsWith('#!')) return null
  let quote = null
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quote) {
      if (c === '\\') i++
      else if (c === quote) quote = null
    } else if (line.startsWith(mark, i) && (i === 0 || /\s/.test(line[i - 1]))) {
      return { text: line.slice(i + mark.length).replace(/^[/!#-]+(?=\s|$)/, '').trim(), doc: false }
    } else if ('"\'`'.includes(c)) quote = c
  }
  return null
}

// Reads a "git diff -U0" text. Returns the lines that it adds: [{ path, line, text }].
export function addedLines(diff) {
  const lines = []
  let path = ''
  let line = 0
  let left = 0
  for (const row of diff.split(/\r?\n/)) {
    const hunk = row.match(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/)
    if (hunk) { line = Number(hunk[1]); left = Number(hunk[2] ?? 1); continue }
    if (!left) {
      const file = row.match(/^\+\+\+ "?b\/(.*?)"?\t?$/)
      if (file) path = file[1]
      continue
    }
    if (row[0] !== '+') continue
    left -= 1
    lines.push({ path, line: line++, text: row.slice(1) })
  }
  return lines
}

// Returns the changes since the branch left `base`, as "git diff -U0" text. A new file that git does not track yet
// counts as added. Throws if git cannot answer.
export function changesSince(base) {
  const git = (...args) => {
    const r = spawnSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8', windowsHide: true, maxBuffer: 256 * 1024 * 1024 })
    if (r.status !== 0) throw new Error(r.stderr || 'git did not start.')
    return r.stdout
  }
  const diff = git('diff', '--no-ext-diff', '--no-color', '--src-prefix=a/', '--dst-prefix=b/', '-U0', '--merge-base', base)
  const top = git('rev-parse', '--show-toplevel').trim()
  const added = git('ls-files', '--others', '--exclude-standard', '--full-name', '-z', ':/').split('\0').filter(Boolean).flatMap((path) => {
    const at = join(top, path)
    if (!statSync(at, { throwIfNoEntry: false })?.isFile() || statSync(at).size > 1024 * 1024) return []
    const text = readFileSync(at, 'utf8')
    if (!text || text.includes('\0')) return []
    const lines = text.replace(/\r?\n$/, '').split(/\r?\n/)
    return [`+++ b/${path}`, `@@ -0,0 +1,${lines.length} @@`, ...lines.map((l) => `+${l}`)]
  })
  return [diff.replace(/\n$/, ''), ...added].join('\n')
}

// Returns { errors, hints }: lists of { path, line, what, text }.
export function commentProblems(diff) {
  const errors = []
  const hints = []
  for (const { path, line, text } of addedLines(diff)) {
    const comment = commentOf(text, path)
    if (!comment?.text) continue
    const at = { path, line, text: comment.text.slice(0, 80) }
    for (const [breaks, what] of RULES) if (breaks(comment.text)) errors.push({ ...at, what })
    if (!comment.doc && CODE.test(comment.text)) errors.push({ ...at, what: 'code in a comment: delete it, git keeps it' })
    for (const [pattern, what] of HINTS) if (pattern.test(comment.text)) hints.push({ ...at, what })
  }
  return { errors, hints }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--help')) { console.error('Use: node check.mjs [<base>]'); process.exit(2) }
  let diff
  try { diff = changesSince(process.argv[2] ?? 'HEAD') } catch (e) { console.error(e.message); process.exit(2) }
  const { errors, hints } = commentProblems(diff)
  for (const e of errors) console.log(`${e.path}:${e.line}: ${e.what}: ${e.text}`)
  for (const h of hints) console.log(`${h.path}:${h.line}: look: ${h.what} ${h.text}`)
  if (errors.length) process.exitCode = 1
  else console.log('No comment rule is broken.')
}

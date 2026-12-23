// Finds the STE rules that a script can count. Node 18+, no packages.
//
//   node check.mjs <file.md> ...     exit 1 if a rule is broken. A "look" line is only a hint.
//
// It cannot judge if a text is clear or true, or if a term has one meaning. A reader must do that.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const WORDS = [
  [/\bshould\b/i, '"should": use "must", or state the fact'],
  [/\bmight\b|\bmay want to\b/i, '"might" or "may want to": say when it happens, or use "can"'],
  [/\butili[sz]e[sd]?\b/i, '"utilize": use "use"'],
  [/\bfacilitate[sd]?\b/i, '"facilitate": use "help"'],
  [/\binitiate[sd]?\b/i, '"initiate": use "start"'],
  [/\bapproximately\b/i, '"approximately": use "about"'],
  [/\bin order to\b/i, '"in order to": use "to"'],
  [/\bperform(s|ed)? (the|a|an) \w+ of\b/i, '"perform the ... of": use the verb'],
]
const HINTS = [
  [/\b(has|have|had) been\b/i, 'use a simple tense'],
  [/\b(is|are|was|were|be) (?!nothing|something|anything|everything|missing|pending|string)\w{2,}ing\b/i, 'an "-ing" word as a verb: use a simple tense'],
  [/\b(is|are|was|were|be) \w+ed by\b/i, 'use the active voice'],
]

// Code, links and quoted words are not our text. Each one counts as one word.
const plain = (text) => text
  .replace(/`[^`]*`/g, 'CODE')
  .replace(/!?\[([^\]]*)\]\([^)\s]*\)/g, '$1')
  .replace(/https?:\/\/\S+/g, 'LINK')
  .replace(/"[^"]*"|\u201c[^\u201d]*\u201d/g, 'QUOTE')
  .replace(/\*+|__+/g, '')
  .replace(/\b(e\.g|i\.e|etc|vs)\./gi, '$1')

// Text in brackets is a separate sentence. A colon ends the sentence before it.
function sentencesOf(text) {
  const asides = []
  const rest = text.replace(/\(([^()]*)\)/g, (_, inside) => { asides.push(inside); return '' })
  return [rest, ...asides].map((part) => part.split(/(?<=[.!?:])\s+/).map((s) => s.trim()).filter(Boolean))
}
const countWords = (sentence) => sentence.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length

// Each block is one paragraph, list item, heading or table cell, with the number of its first line.
function blocksOf(markdown) {
  const blocks = []
  let open = null
  let fence = null
  const lines = markdown.replace(/\r\n/g, '\n').replace(/<!--[^]*?-->/g, (c) => c.replace(/[^\n]/g, '')).split('\n')
  const first = lines[0] === '---' ? lines.indexOf('---', 1) + 1 : 0
  lines.slice(first).forEach((line, i) => {
    const at = first + i + 1
    const mark = line.match(/^\s*(`{3,}|~{3,})/)?.[1]
    if (fence) {
      if (mark && mark[0] === fence[0] && mark.length >= fence.length) fence = null
      return
    }
    if (mark) { fence = mark; open = null; return }
    const text = line.replace(/^\s*(>\s?)+/, '').trim()
    if (!text || /^([-*_]\s*){3,}$/.test(text)) { open = null; return }
    if (/^#{1,6}\s/.test(text)) { blocks.push({ at, kind: 'heading', text: text.replace(/^#+\s*/, '') }); open = null; return }
    if (text.startsWith('|')) {
      open = null
      if (!/^[|\s:-]+$/.test(text)) for (const cell of text.split(/(?<!\\)\|/)) if (cell.trim()) blocks.push({ at, kind: 'cell', text: cell.trim() })
      return
    }
    const item = text.match(/^(\d+[.)]|[-*+])\s+(?:\[[ xX]\]\s+)?(.*)$/)
    if (item) blocks.push(open = { at, kind: /\d/.test(item[1]) ? 'step' : 'item', text: item[2] })
    else if (open && !/^\*\*[^*]+:\*\*/.test(text)) open.text += ` ${text}`
    else blocks.push(open = { at, kind: 'paragraph', text })
  })
  return blocks
}

// Returns { errors, hints }: lists of { line, what }.
export function steProblems(markdown) {
  const errors = []
  const hints = []
  for (const { at: line, kind, text } of blocksOf(markdown)) {
    const clean = plain(text)
    const [main, ...asides] = sentencesOf(clean)
    const most = kind === 'step' ? 20 : 25
    if (kind !== 'heading') for (const s of [main, ...asides].flat()) {
      const n = countWords(s)
      if (n > most) errors.push({ line, what: `${n} words in one sentence, and the limit is ${most}: "${s.slice(0, 60)}..."` })
    }
    const full = main.filter((s) => !s.endsWith(':')).length
    if (kind === 'paragraph' && full > 6) errors.push({ line, what: `${full} sentences in one paragraph, and the limit is 6` })
    for (const [pattern, what] of WORDS) if (pattern.test(clean)) errors.push({ line, what })
    for (const [pattern, what] of HINTS) if (pattern.test(clean)) hints.push({ line, what: `"${clean.match(pattern)[0]}": ${what}` })
  }
  return { errors, hints }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = process.argv.slice(2)
  if (!files.length) { console.error('Use: node check.mjs <file.md> ...'); process.exit(2) }
  for (const file of files) {
    const { errors, hints } = steProblems(readFileSync(file, 'utf8'))
    for (const e of errors) console.log(`${file}:${e.line}: ${e.what}`)
    for (const h of hints) console.log(`${file}:${h.line}: look: ${h.what}`)
    if (errors.length) process.exitCode = 1
    else console.log(`${file}: no rule is broken`)
  }
}

// The writing rules of a run, for the text that a person reads. Node 18+ and git, no packages.
//
// factory.mjs imports it, and refuses a text that breaks a rule. A builder runs it in its worktree before it reports:
//   node writing.mjs <run branch>     check the commits, comments and Markdown of this branch
//
// The rules have their homes in ../ste-writing and ../comment-rules. This file adds the shape of a commit and a pull request.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { commentProblems } from '../../comment-rules/check.mjs'
import { steProblems } from '../../ste-writing/check.mjs'

export const WRITING = ['block', 'warn', 'off']
const PR_SECTIONS = ['what changed', 'why', 'how to try it', 'proof', 'risks']
const TITLE_LIMIT = 72
// "Co-Authored-By: ..." and "Fixes: #12" are data, not sentences.
const TRAILER = /^([A-Z]\w*(-\w+)+|Refs|Fixes|Closes): \S/

export const textProblems = (name, text) => steProblems(text).errors.map((e) => `${name}:${e.line}: ${e.what}`)

function titleProblems(name, title) {
  const problems = []
  if (title.length > TITLE_LIMIT) problems.push(`${name}: the title has ${title.length} characters, and the limit is ${TITLE_LIMIT}`)
  if (title.split(/\s+/).length < 2 || /^(wip|fixup!|squash!)/i.test(title)) problems.push(`${name}: the title "${title}" does not say what changed`)
  if (title.endsWith('.')) problems.push(`${name}: the title ends with a period`)
  return problems
}

// `git` runs one git command and returns its text. A file that the user allowed for the ticket can keep its comments.
export function changeProblems(git, base, head, isAllowed = () => false) {
  const problems = []
  for (const commit of git('rev-list', '--no-merges', '--reverse', `${base}..${head}`).split('\n').filter(Boolean)) {
    const [title, ...body] = git('log', '-1', '--format=%B', commit).trim().split(/\r?\n/)
    const name = `commit ${commit.slice(0, 8)}`
    problems.push(...titleProblems(name, title), ...textProblems(name, body.map((l) => (TRAILER.test(l) ? '' : l)).join('\n')))
  }
  const from = git('merge-base', base, head).trim()
  const diff = (...paths) => git('-c', 'core.quotePath=false', 'diff', '--no-ext-diff', '--no-color', '--no-renames', '--src-prefix=a/', '--dst-prefix=b/', '-U0', from, head, ...paths)
  for (const e of commentProblems(diff()).errors) if (!isAllowed(e.path)) problems.push(`${e.path}:${e.line}: ${e.what}: ${e.text}`)
  for (const path of git('diff', '--no-renames', '--name-only', '--diff-filter=AM', '-z', from, head, '--', '*.md').split('\0').filter(Boolean)) {
    if (/(^|\/)CHANGELOG\.md$/i.test(path)) continue
    const added = new Set()
    for (const [, start, count] of diff('--', `:(literal)${path}`).matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)) {
      for (let i = 0; i < Number(count ?? 1); i++) added.add(Number(start) + i)
    }
    for (const e of steProblems(git('show', `${head}:${path}`)).errors) if (added.has(e.line)) problems.push(`${path}:${e.line}: ${e.what}`)
  }
  return problems
}

// The pull request template of the project, if it has one.
export function prTemplate(tree) {
  for (const folder of ['.github', '.', 'docs'].map((f) => join(tree, f))) {
    const file = existsSync(folder) && readdirSync(folder).find((f) => /^pull_request_template\.md$/i.test(f))
    if (file) return join(folder, file)
  }
  return null
}

const headings = (text) => [...text.replace(/<!--[^]*?-->/g, '').matchAll(/^#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*\r?$/gm)].map((m) => m[1].toLowerCase())

function readPr(text) {
  const [first, ...body] = text.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n').split('\n')
  return { title: first.replace(/^#\s+/, '').trim(), body: body.join('\n').trim() }
}

// Line 1 of pr.md is "# <title>". The rest is the text of the pull request.
export function prProblems(text, { template, notDone }) {
  const { title, body } = readPr(text)
  const found = headings(body)
  const wanted = template ? headings(readFileSync(template, 'utf8')) : PR_SECTIONS
  return [
    ...titleProblems('pr.md', title),
    ...wanted.filter((h) => !found.includes(h)).map((h) => `pr.md has no section "${h}"${template ? `, and the template of the project has it: ${template}` : ''}`),
    ...notDone.filter((id) => !body.includes(id)).map((id) => `pr.md does not name ticket ${id}, which is not done`),
    ...textProblems('pr.md', text),
  ]
}

const oneLine = (text) => text.replace(/\s+/g, ' ').trim()

// A bot can add text to a pull request, so the live text only has to contain the checked text.
export function samePr(live, text) {
  const { title, body } = readPr(text)
  return oneLine(live.title) === oneLine(title) && oneLine(live.body).includes(oneLine(body))
}

// Returns null if the tool "gh" cannot read the pull request.
export function readLivePr(link) {
  const r = spawnSync('gh', ['pr', 'view', link, '--json', 'title,body'], { encoding: 'utf8', windowsHide: true, timeout: 30_000 })
  return r.status === 0 ? JSON.parse(r.stdout) : null
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const git = (...args) => {
    const r = spawnSync('git', args, { encoding: 'utf8', windowsHide: true, maxBuffer: 256 * 1024 * 1024 })
    if (r.status === 0) return r.stdout
    console.error(r.stderr || 'git did not start.')
    return process.exit(2)
  }
  if (!process.argv[2] || process.argv.includes('--help')) { console.error('Use: node writing.mjs <run branch>'); process.exit(2) }
  const problems = changeProblems(git, process.argv[2], 'HEAD')
  console.log(problems.length ? problems.join('\n') : 'The writing rules pass.')
  if (problems.length) process.exitCode = 1
}

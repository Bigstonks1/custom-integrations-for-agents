// Runs every *.test.mjs. Tests that open a browser run one file at a time, after the others: many browsers at once
// slow the machine down, and then the measured times are wrong. Node 18+, no packages.
//
//   node scripts/run-tests.mjs [part of a path ...]
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
const find = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  if (e.name === 'node_modules' || e.name.startsWith('.')) return []
  const path = join(dir, e.name)
  return e.isDirectory() ? find(path) : e.name.endsWith('.test.mjs') ? [relative(repo, path).replaceAll('\\', '/')] : []
})
const wanted = process.argv.slice(2)
const files = find(repo).filter((f) => !wanted.length || wanted.some((w) => f.includes(w)))
const browser = files.filter((f) => readFileSync(join(repo, f), 'utf8').includes('no Chromium on this machine'))
const groups = [files.filter((f) => !browser.includes(f)), ...browser.map((f) => [f])].filter((g) => g.length)
if (!groups.length) {
  console.error(`No test file fits ${wanted.join(', ')}.`)
  process.exit(1)
}
const failed = groups.filter((g) => spawnSync(process.execPath, ['--test', ...g], { cwd: repo, stdio: 'inherit' }).status !== 0)
console.log(failed.length ? `\nFailed: ${failed.map((g) => (g.length > 1 ? 'the tests without a browser' : g[0])).join(', ')}` : `\nAll ${files.length} test files passed.`)
process.exitCode = failed.length ? 1 : 0

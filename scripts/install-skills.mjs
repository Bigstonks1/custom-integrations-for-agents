// Copies the skills of this repo to ~/.claude/skills. Node 18+, no packages.
//
//   node scripts/install-skills.mjs                 show what is new and what changes, and copy nothing
//   node scripts/install-skills.mjs --yes           copy. Each replaced folder goes to ~/.claude/skills-backup/<time>/
//   node scripts/install-skills.mjs [--yes] <name> ...   only these skills
//
// It leaves skills that are not in this repo as they are. CLAUDE_CONFIG_DIR changes ~/.claude.
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const source = join(dirname(fileURLToPath(import.meta.url)), '..', 'custom-skills')
const claude = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
const yes = process.argv.includes('--yes')
const names = process.argv.slice(2).filter((a) => a !== '--yes')
const known = readdirSync(source).filter((d) => existsSync(join(source, d, 'SKILL.md')))
const unknown = names.filter((n) => !known.includes(n))
if (unknown.length) {
  console.error(`Not a skill of this repo: ${unknown.join(', ')}`)
  process.exit(2)
}

const files = (dir, prefix = '') => readdirSync(join(dir, prefix), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(dir, join(prefix, e.name)) : [join(prefix, e.name)])).sort()
// Line endings do not count: git can change them in a clone.
const content = (path) => readFileSync(path, 'latin1').replaceAll('\r\n', '\n')
const same = (a, b) => files(a).join() === files(b).join() && files(a).every((f) => content(join(a, f)) === content(join(b, f)))

const backup = join(claude, 'skills-backup', new Date().toISOString().replace(/[:.]/g, '-'))
const lines = []
for (const name of names.length ? names : known) {
  const to = join(claude, 'skills', name)
  const old = lstatSync(to, { throwIfNoEntry: false })
  if (old?.isSymbolicLink()) { lines.push(`link       ${name} (left as it is)`); continue }
  if (old && same(join(source, name), to)) { lines.push(`same       ${name}`); continue }
  lines.push(`${old ? 'different' : 'new      '}  ${name}`)
  if (!yes) continue
  if (old) {
    mkdirSync(backup, { recursive: true })
    renameSync(to, join(backup, name))
  }
  cpSync(join(source, name), to, { recursive: true })
}
console.log(lines.sort().join('\n'))
console.log(yes ? `\nCopied to ${join(claude, 'skills')}.${existsSync(backup) ? ` The replaced folders are in ${backup}.` : ''}` : '\nNothing is copied. To copy the new and the different ones, add --yes.')

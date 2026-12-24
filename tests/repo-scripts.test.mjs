import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { repoProblems } from '../scripts/check-skills.mjs'

function folder(t, files) {
  const dir = mkdtempSync(join(tmpdir(), 'repo test '))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }))
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
  return dir
}
const skill = (name, body = '', extra = '') => `---\nname: ${name}\ndescription: Does ${name}.\n${extra}---\n${body}`
const row = (name, note = 'Note') => `| [${name}](custom-skills/${name}/SKILL.md) | ${note} |\n`

test('a repo with correct links and rows has no problems', (t) => {
  const repo = folder(t, {
    'README.md': row('a') + row('b', '`/b` starts it'),
    'custom-skills/a/SKILL.md': skill('a', 'Read [b](../b/SKILL.md) and `references/x.md`. Run `node <this folder>/run.mjs`.\n```\n[example](gone.md)\n```\n'),
    'custom-skills/a/references/x.md': 'See `../b/SKILL.md`.',
    'custom-skills/a/run.mjs': '',
    'custom-skills/b/SKILL.md': skill('b', '', 'disable-model-invocation: true\n'),
  })
  assert.deepEqual(repoProblems(repo), [])
})

test('each kind of dead link and wrong row is found', (t) => {
  const repo = folder(t, {
    'README.md': row('a', '`/a` starts it') + row('gone'),
    'custom-skills/a/SKILL.md': skill('a', '[x](../create-canvas/SKILL.md) `../old/SKILL.md` `references/none.md` `<this folder>/run.mjs` `<b folder>/check.mjs`'),
    'custom-skills/b/SKILL.md': skill('other'),
  })
  const found = repoProblems(repo).join('\n')
  for (const part of ['no row for b', 'a is not user-invoked', 'custom-skills/gone/SKILL.md does not exist', '../create-canvas/SKILL.md does not exist', '../old/SKILL.md does not exist', 'references/none.md does not exist', '<this folder>/run.mjs does not exist', '<b folder>/check.mjs does not exist', '"name" is not the folder name']) assert.ok(found.includes(part), `${part}\n---\n${found}`)
})

test('a rule with two homes is a problem until the user keeps it, and an old entry is one too', (t) => {
  const rule = 'Put the build in a folder with a file that git does not read or send.'
  const files = { 'README.md': row('a') + row('b'), 'custom-skills/a/SKILL.md': skill('a', rule), 'custom-skills/b/SKILL.md': skill('b', rule) }
  assert.match(repoProblems(folder(t, files)).join('\n'), /is in a\/SKILL\.md:5 and b\/SKILL\.md:5\. Give it one home/)
  const keep = (text) => ({ ...files, 'custom-skills/upkeep/repeats.json': JSON.stringify([{ text, why: 'safety' }]) })
  assert.deepEqual(repoProblems(folder(t, keep(rule))), [])
  assert.match(repoProblems(folder(t, keep('An old rule.'))).join('\n'), /no skill has this sentence now: "An old rule\."/)
})

test('the install copies only after --yes, keeps a backup, and leaves other skills', (t) => {
  const home = folder(t, { 'skills/wait-what/SKILL.md': 'my own change', 'skills/mine/SKILL.md': 'mine' })
  const install = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/install-skills.mjs', import.meta.url)), ...args], { encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: home } })
  const installed = () => readFileSync(join(home, 'skills/wait-what/SKILL.md'), 'utf8')

  assert.match(install('wait-what', 'grilling').stdout, /different {2}wait-what[\s\S]*new {8}grilling[\s\S]*Nothing is copied/)
  assert.equal(installed(), 'my own change')

  assert.equal(install('--yes', 'wait-what', 'grilling').status, 0)
  assert.match(installed(), /^---\r?\nname: wait-what/)
  assert.ok(existsSync(join(home, 'skills/grilling/SKILL.md')))
  assert.equal(readFileSync(join(home, 'skills/mine/SKILL.md'), 'utf8'), 'mine')
  const [time] = readdirSync(join(home, 'skills-backup'))
  assert.equal(readFileSync(join(home, 'skills-backup', time, 'wait-what/SKILL.md'), 'utf8'), 'my own change')
  assert.match(install('wait-what').stdout, /same {7}wait-what/)
  assert.equal(install('no-such-skill').status, 2)
})

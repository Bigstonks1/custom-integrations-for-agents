import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { nameHints, readSources, related, repeats, sentences, sourceReport } from '../upkeep.mjs'

const SCRIPT = fileURLToPath(new URL('../upkeep.mjs', import.meta.url))
const skill = (name, body = '', head = '') => `---\nname: ${name}\ndescription: Does ${name}.\n${head}---\n\n${body}\n`

function world(t, skills) {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), 'upkeep test ')))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }))
  const w = {
    skills: join(dir, 'repo', 'skills'),
    write(path, text) { const full = join(dir, path); mkdirSync(dirname(full), { recursive: true }); writeFileSync(full, text) },
    run(...args) {
      const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: join(dir, 'repo'), encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: join(dir, 'claude'), SELF_IMPROVE_HOME: join(dir, 'state'), GIT_CEILING_DIRECTORIES: dir } })
      return { status: r.status, text: r.stdout + r.stderr }
    },
    ok(...args) { const r = w.run(...args); assert.equal(r.status, 0, r.text); return r.text },
    edit: (id, name, more = {}) => w.write(`state/edits/${id}/edit.json`, JSON.stringify({ id, at: `2030-01-01T00:00:${id.slice(-2)}Z`, status: 'committed', why: 'use spaces', approved: 'yes, spaces', items: [{ name, path: join(dir, 'repo', 'skills', name) }], ...more })),
  }
  for (const [name, text] of Object.entries(skills)) w.write(`repo/skills/${name}/SKILL.md`, text)
  return w
}

test('the check finds dead links, wrong names and installed copies that differ', (t) => {
  const w = world(t, { notes: skill('notes', 'Read [more](references/more.md).'), search: skill('find'), same: skill('same') })
  w.write('claude/skills/same/SKILL.md', skill('same').replaceAll('\n', '\r\n'))
  w.write('claude/skills/search/SKILL.md', skill('find', 'An older text.'))
  const { status, text } = w.run('check')
  assert.equal(status, 1)
  assert.match(text, /notes\/SKILL\.md: references\/more\.md does not exist/)
  assert.match(text, /search\/SKILL\.md: "name" is not the folder name/)
  assert.match(text, /search: the installed copy differs/)
  assert.match(text, /notes is not installed/)
  assert.doesNotMatch(text, /^- same\b/m)
  assert.equal(w.run('check', 'other').status, 2)
})

test('a sentence that names a missing or a user-only skill is shown', (t) => {
  const w = world(t, {
    a: skill('a', 'Use the `gone` skill.\nFollow the `b` skill.\nFollow the `b` skill (`../b/SKILL.md`).\nUse the `far` skill if it is installed.\nUse the `c` skill.\n\n## Sources\n\n- The `tdd` skill of a person.'),
    b: skill('b', '', 'disable-model-invocation: true\n'),
    c: skill('c'),
    d: skill('d', 'See `/a` for this.'),
  })
  const hints = nameHints(w.skills)
  assert.equal(hints.length, 2, hints.join('\n'))
  assert.match(hints[0], /`gone`, which is not in this folder/)
  assert.match(hints[1], /only the user can start it/)
  assert.deepEqual(related(w.skills, 'a'), ['b', 'c', 'd'])
  assert.match(w.run('check', 'c').text, /Compare the rules of c with:\n- a/)
})

const RULE = 'Stop when the score reaches the target, or when 3 rounds one after the other do not raise it.'

test('a rule in two skills is shown with both places, and only the user can keep it', (t) => {
  const w = world(t, {
    a: skill('a', `# Title\n\n- **Stop** when the score reaches the target, or when 3 rounds one\n  after the other do not raise it. Then rest.`),
    b: skill('b', `Look first. ${RULE}`),
    c: skill('c', RULE.replace('3 rounds', '5 rounds')),
    d: skill('d', `\`\`\`\n${RULE}\n\`\`\`\n\n## Sources\n\n${RULE}`),
  })
  const { exact, near } = repeats(w.skills)
  assert.deepEqual(exact.map((r) => r.at), [['a/SKILL.md:8', 'b/SKILL.md:6']])
  assert.deepEqual(near.map((n) => [n.a.at, n.b.at]), [['a/SKILL.md:8', 'c/SKILL.md:6']])
  assert.deepEqual(repeats(w.skills, ['d']), { exact: [], near: [], unused: [] })
  const shown = w.ok('check')
  assert.match(shown, /The user decides[^]*a\/SKILL\.md:8 and b\/SKILL\.md:6[^]*% alike/)
  w.write('repo/skills/upkeep/repeats.json', JSON.stringify([{ text: RULE, why: 'on purpose' }, { text: 'gone', why: 'old' }]))
  const kept = repeats(w.skills)
  assert.deepEqual([kept.exact, kept.unused], [[], ['gone']])
  w.write('repo/skills/upkeep/repeats.json', JSON.stringify([{ text: RULE }]))
  assert.match(w.run('check').text, /REFUSED: .*"why"/)
})

test('a pointer to another skill, a short phrase and two places in one skill are not repeats', (t) => {
  const pointer = 'Ask how many subagents to start, and do it as the `c` skill says in its first part.'
  const w = world(t, { a: skill('a', `${pointer}\nIf there is more than one, ask which one.\n\n${RULE}\n\n${RULE}`), b: skill('b', `${pointer}\nIf there is more than one, ask which one.`), c: skill('c') })
  assert.deepEqual(repeats(w.skills), { exact: [], near: [], unused: [] })
  assert.equal(sentences('| One cell with a rule that is long enough to count as one | x |\n').length, 1)
})

test('a link to a section that is gone is broken, and a correct one is not', (t) => {
  const w = world(t, {
    a: skill('a', '[ok](../b/SKILL.md#when-to-stop) [own](#my-part) [dead](../b/SKILL.md#gone) "When to stop" in the `b` skill, "Old part" in `../b/SKILL.md`.\n\n## My part'),
    b: skill('b', '## 2. When to stop\n\n## When to stop'),
  })
  const { status, text } = w.run('check')
  assert.equal(status, 1)
  assert.deepEqual(text.match(/there is no section .*/g), ['there is no section ../b/SKILL.md#gone.', 'there is no section "Old part" in ../b/SKILL.md.'])
})

test('a source line gives the project, the commit and the names', () => {
  assert.deepEqual(readSources('- Ann: `tdd` and `FORMAT.md` (github.com/ann/skills at commit `0cf239c`, MIT).\n- Bob: `how` (github.com/bob/pack, MIT); a talk.\n'), [
    { repo: 'ann/skills', commit: '0cf239c', words: ['tdd', 'FORMAT.md'], removed: false },
    { repo: 'bob/pack', commit: null, words: ['how'], removed: false },
  ])
})

test('only a change of a named file counts, and a source that nobody compared is never called current', async (t) => {
  const from = (words, repo, more = '') => `## Sources\n\n- Ann: ${words} (github.com/ann/${repo} at commit \`0cf239c\`, MIT)${more}.`
  const w = world(t, {
    hit: skill('hit', from('`tdd` skill', 'skills')), miss: skill('miss', from('`tdd-old` skill', 'skills')), gone: skill('gone', from('`qa` skill, now removed', 'skills')),
    big: skill('big', from('`x` skill', 'big')), lost: skill('lost', from('`x` skill', 'lost')), free: skill('free', '## Sources\n\n- `x` (github.com/ann/free, MIT)'),
  })
  const asked = []
  const { changed, unsure, same } = await sourceReport(w.skills, undefined, async (repo, commit) => {
    asked.push(`${repo}@${commit}`)
    return {
      'ann/skills': { ahead: 6, files: [{ path: 'skills/eng/tdd/SKILL.md', status: 'modified' }, { path: 'skills/qa/SKILL.md', status: 'removed' }] },
      'ann/big': { ahead: 900, files: Array.from({ length: 300 }, (_, i) => ({ path: `f${i}`, status: 'added' })) },
      'ann/lost': { problem: 'GitHub does not find this project or commit' },
    }[repo]
  })
  assert.equal(asked.length, 3, 'one question for each project and commit')
  assert.deepEqual(changed.map((c) => c.split(':')[0]), ['hit'])
  assert.deepEqual(unsure.map((c) => c.split(':')[0]).sort(), ['big', 'free', 'lost'])
  assert.equal(same, 2)
})

test('a confirmed skill is shown again when its text changes, but not when a test changes', (t) => {
  const w = world(t, { notes: skill('notes', 'Use spaces.') })
  w.write('claude/CLAUDE.md', 'Be short.')
  assert.match(w.ok('status'), /notes +never confirmed[^]*CLAUDE\.md:global +never confirmed/)
  w.ok('confirm', 'notes', '--case', 'A new note.', '--want', 'spaces please', '--result', 'agree')
  w.ok('done')
  w.write('repo/skills/notes/tests/a.test.mjs', '// test')
  assert.match(w.ok('status'), /notes +confirmed \d{4}-\d\d-\d\d\n/)
  w.write('repo/skills/notes/SKILL.md', skill('notes', 'Use tabs.'))
  w.write('repo/skills/more/SKILL.md', skill('more'))
  assert.match(w.ok('status'), /more +never confirmed, new since the last run\nnotes +changed since you confirmed it on .*, changed since the last run/)
  assert.match(w.ok('wishes', 'notes'), /agree: A new note\. The user wants: "spaces please"/)
  w.ok('confirm', 'notes', '--case', 'A new note.', '--want', 'not sure', '--result', 'open')
  assert.match(w.ok('status'), /notes +open question/)
  assert.match(w.run('confirm', 'notes', '--case', 'x', '--want', 'y').text, /Add --result/)
  assert.match(w.run('confirm', 'notes', '--case', 'x', '--result', 'agree').text, /--want/)
})

test('the lessons of self-improve count as wishes, and many edits bring the reminder until a run is done', (t) => {
  const w = world(t, { notes: skill('notes'), other: skill('other') })
  for (let n = 1; n <= 9; n++) w.edit(`000${n}`, 'notes')
  w.edit('0010', 'notes', { status: 'undone', why: 'use tabs' })
  const wishes = w.ok('wishes', 'notes')
  assert.match(wishes, /edit 0001: use spaces The user said: "yes, spaces"/)
  assert.match(wishes, /edit 0010, UNDONE, so the user can want the opposite: use tabs/)
  assert.match(w.ok('wishes', 'other'), /Lessons of self-improve:\n {2}none/)
  assert.doesNotMatch(w.ok('status'), /Suggest/)
  w.edit('0012', 'other', { why: 'upkeep: two rules disagreed' })
  assert.doesNotMatch(w.ok('status'), /Suggest/)
  w.edit('0011', 'other')
  assert.match(w.ok('status'), /10 edits since the start of the log\. Suggest to the user: \/upkeep/)
  w.write('state/upkeep.json', JSON.stringify({ answers: [], runs: [{ at: '2031-01-01T00:00:00Z', items: {} }] }))
  assert.doesNotMatch(w.ok('status'), /Suggest/)
})

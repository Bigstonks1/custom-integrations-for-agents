// Run with: node --test custom-skills/self-improve/improve.test.mjs
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const SCRIPT = fileURLToPath(new URL('./improve.mjs', import.meta.url))
const SKILL = '---\nname: notes\ndescription: Writes notes.\n---\n\nUse tabs.\n'

function world(t, setup = {}) {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), 'improve test ')))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }))
  const w = {
    dir,
    write(path, text) { const full = join(dir, path); mkdirSync(dirname(full), { recursive: true }); writeFileSync(full, text); return full },
    read: (path) => readFileSync(join(dir, path), 'utf8'),
    has: (path) => existsSync(join(dir, path)),
    path: (path) => join(dir, path),
    run(args, { input, env } = {}) {
      const { SELF_IMPROVE_CHILD, ...clean } = process.env
      const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: join(dir, 'project'), input, encoding: 'utf8', env: { ...clean, CLAUDE_CONFIG_DIR: join(dir, 'claude'), SELF_IMPROVE_HOME: join(dir, 'state'), GIT_CEILING_DIRECTORIES: dir, ...env } })
      return { ok: r.status === 0, text: r.stdout + r.stderr }
    },
    ok(...args) { const r = w.run(args); assert.ok(r.ok, `${args.join(' ')}\n${r.text}`); return r.text },
    no(pattern, ...args) { const r = w.run(args); assert.ok(!r.ok, `${args.join(' ')} was accepted\n${r.text}`); assert.match(r.text, pattern) },
    begin(path, ...more) { return w.ok('begin', join(dir, path), '--why', 'spaces, not tabs', '--behaviour', 'yes', ...more).match(/Edit (\d+)/)[1] },
    commit: (id, ...more) => w.ok('commit', id, '--proof', 'review', '--evidence', 'new skill used spaces', ...more),
    // Runs a replay, and returns the number of the new copy.
    replay(id, text = 'Use spaces.') {
      const copies = [...w.ok('replay', id).matchAll(/Agent (\d): rules in (.*), result in (.*)/g)]
      for (const [, , , result] of copies) writeFileSync(join(result, 'actions.md'), 'wrote a note')
      return copies.find(([, , rules]) => readFileSync(join(rules, 'SKILL.md'), 'utf8').includes(text))[1]
    },
    verdict: (id, pick) => ['verdict', id, '--by', 'judy', '--pick', pick, '--evidence', 'it used spaces'],
  }
  mkdirSync(join(dir, 'project'))
  w.write('repo/notes/SKILL.md', SKILL)
  w.write('claude/skills/notes/SKILL.md', SKILL.replaceAll('\n', '\r\n'))
  w.ok('setup', 'save', w.write('setup.json', JSON.stringify({ targets: ['skills', 'checks'], approval: 'alone', hook: 'note', copy: 'source', sourceDir: join(dir, 'repo'), unattended: 'review', ...setup })))
  return w
}

const FIXED = SKILL.replace('tabs', 'spaces')

test('a setup that contradicts itself is refused', (t) => {
  const w = world(t)
  const file = w.write('bad.json', JSON.stringify({ targets: ['memory'], approval: 'ask', hook: 'note', copy: 'source', unattended: 'review' }))
  const r = w.run(['setup', 'save', file])
  for (const part of [/"targets" must be a list/, /"unattended" must be "propose"/, /"sourceDir" must be the full path/]) assert.match(r.text, part)
  assert.equal(JSON.parse(w.ok('setup')).approval, 'alone')
})

test('an edit of the source reaches the installed copy, and undo puts back both', (t) => {
  const w = world(t)
  const id = w.begin('repo/notes')
  w.write('repo/notes/SKILL.md', FIXED)
  w.write('repo/notes/references/depth.md', 'more')
  w.commit(id)
  assert.equal(w.read('claude/skills/notes/SKILL.md'), FIXED)
  assert.equal(w.has('claude/skills/notes/references/depth.md'), true)
  assert.match(w.ok('diff', id), /-Use tabs\.[^]*\+Use spaces\./)
  w.ok('undo', id)
  assert.equal(w.read('repo/notes/SKILL.md'), SKILL)
  assert.match(w.read('claude/skills/notes/SKILL.md'), /Use tabs/)
  assert.equal(w.has('claude/skills/notes/references/depth.md'), false)
})

test('a change in the installed copy is not lost without an answer', (t) => {
  const w = world(t)
  w.write('claude/skills/notes/SKILL.md', `${SKILL}Local rule.\n`)
  const id = w.begin('repo/notes')
  w.write('repo/notes/SKILL.md', FIXED)
  w.no(/would lose those changes/, 'commit', id, '--proof', 'review', '--evidence', 'x')
  w.commit(id, '--sync', 'skip')
  assert.match(w.read('claude/skills/notes/SKILL.md'), /Local rule/)
})

test('paths that the setup does not allow are refused with the way out', (t) => {
  const w = world(t)
  const begin = (path) => ['begin', w.path(path), '--why', 'x', '--behaviour', 'no']
  w.no(/Use: .*repo.notes/, ...begin('claude/skills/notes'))
  w.no(/does not allow "claude-md"/, ...begin('project/CLAUDE.md'))
  w.no(/does not edit settings files/, ...begin('claude/settings.json'))
  w.no(/synced from claude\.ai/, ...begin('claude/skills/synced/pdf'))
  w.no(/belongs to a plugin/, ...begin('claude/plugins/cache/x/SKILL.md'))
  w.no(/not in this project/, ...begin('elsewhere/a.js'))
  w.ok(...begin('project/.claude/skills/verify-app'))
  w.ok(...begin('project/eslint.config.js'))
})

test('approve-each mode and self-improve itself need the words of the user', (t) => {
  const ask = world(t, { approval: 'ask', unattended: 'propose' })
  ask.no(/user approves each edit/, 'begin', ask.path('repo/notes'), '--why', 'x', '--behaviour', 'no')
  ask.begin('repo/notes', '--approved', 'yes')
  const alone = world(t)
  alone.write('repo/self-improve/SKILL.md', SKILL.replace('name: notes', 'name: self-improve'))
  alone.no(/itself always needs the user/, 'begin', alone.path('repo/self-improve'), '--why', 'x', '--behaviour', 'no')
})

test('an edit without a change, without proof or with broken frontmatter is not logged', (t) => {
  const w = world(t)
  const id = w.begin('repo/notes')
  w.no(/changed nothing/, 'commit', id)
  w.write('repo/notes/SKILL.md', FIXED)
  w.no(/how to prove it/, 'commit', id)
  w.write('repo/notes/SKILL.md', 'Use spaces.\n')
  w.no(/must start with frontmatter/, 'commit', id, '--proof', 'review', '--evidence', 'x')
  w.no(/still open/, 'begin', w.path('repo/notes'), '--why', 'x', '--behaviour', 'no')
  w.ok('cancel', id)
  assert.equal(w.read('repo/notes/SKILL.md'), SKILL)
})

test('a replay counts only if an agent without labels prefers the new copy', (t) => {
  const w = world(t)
  const id = w.begin('repo/notes')
  w.no(/nothing to compare/, 'replay', id)
  w.write('repo/notes/SKILL.md', FIXED)
  w.no(/No agent judged/, 'commit', id, '--proof', 'replay', '--evidence', 'trust me')
  w.no(/There is no replay/, ...w.verdict(id, '1'))
  w.ok('replay', id)
  w.no(/There is no result/, ...w.verdict(id, '1'))
  const wrong = w.replay(id) === '1' ? '2' : '1'
  assert.match(w.ok(...w.verdict(id, wrong)), /old copy did better/)
  w.no(/has a verdict/, ...w.verdict(id, 'both'))
  w.no(/did not prove it/, 'commit', id, '--proof', 'replay')
  w.replay(id)
  assert.match(w.ok(...w.verdict(id, 'both')), /does not show that the new rule helps/)
  const right = w.replay(id)
  w.ok(...w.verdict(id, right))
  w.write('repo/notes/SKILL.md', `${FIXED}More.\n`)
  w.no(/changed after its replay/, 'commit', id, '--proof', 'replay')
  w.write('repo/notes/SKILL.md', FIXED)
  w.ok('commit', id, '--proof', 'replay')
  assert.match(w.ok('list'), /proof replay \(4 replays\)/)
})

test('a full evaluation needs its evidence, and cannot hide a replay that failed', (t) => {
  const w = world(t)
  const id = w.begin('repo/notes')
  w.write('repo/notes/SKILL.md', FIXED)
  w.no(/--evidence/, 'commit', id, '--proof', 'full')
  w.ok('commit', id, '--proof', 'full', '--evidence', '3 tasks, 2 runs each, the new skill won 5')
  const second = w.begin('repo/notes')
  w.write('repo/notes/SKILL.md', FIXED.replace('Use spaces.', 'Use spaces. Always.'))
  w.replay(second, 'Always.')
  w.ok(...w.verdict(second, 'neither'))
  w.no(/has a replay/, 'commit', second, '--proof', 'full', '--evidence', 'x')
})

test('a review cannot replace a replay that did not prove the edit, unless the user says so', (t) => {
  const w = world(t)
  const id = w.begin('repo/notes')
  w.write('repo/notes/SKILL.md', FIXED)
  const review = ['commit', id, '--proof', 'review', '--evidence', 'the old command is wrong']
  w.replay(id)
  w.no(/has a replay/, ...review)
  w.ok(...w.verdict(id, 'both'))
  w.no(/has a replay/, ...review)
  w.ok(...review, '--answer', 'keep it, the old command is wrong')
  const saved = JSON.parse(w.read(`state/edits/${id}/edit.json`))
  assert.match(saved.evidence, /the old command is wrong.*Replay 1: both.*The user: keep it/)
})

test('a prune needs the user, makes the text shorter, and passes if nothing got worse', (t) => {
  const w = world(t)
  w.no(/Only the user removes a rule/, 'begin', w.path('repo/notes'), '--why', 'a check covers it', '--behaviour', 'yes', '--prune')
  const id = w.begin('repo/notes', '--prune', '--approved', 'yes, remove it')
  w.write('repo/notes/SKILL.md', `${SKILL}More.\n`)
  w.no(/did not get shorter/, 'commit', id, '--proof', 'review', '--evidence', 'x')
  w.write('repo/notes/SKILL.md', SKILL.replace('Use tabs.\n', ''))
  w.replay(id, 'Writes notes')
  assert.match(w.ok(...w.verdict(id, 'both')), /nothing got worse/)
  w.ok('commit', id, '--proof', 'replay')
  assert.match(w.ok('list'), /\(prune\)/)
  w.ok('undo', id)
  assert.equal(w.read('repo/notes/SKILL.md'), SKILL)
})

test('the usage of a skill counts sessions, and not each call', (t) => {
  const w = world(t)
  w.write('repo/rare/SKILL.md', SKILL.replace('name: notes', 'name: rare'))
  w.write('claude/projects/p/s1.jsonl', '{"name":"Skill","input":{"skill":"notes"}}\n{"name":"Skill","input":{"skill":"notes"}}\n')
  w.write('claude/projects/p/s1/subagents/a.jsonl', '{"file_path":"C:\\\\x\\\\skills\\\\notes\\\\SKILL.md"}\n')
  w.write('claude/projects/p/s2.jsonl', '<command-name>/notes</command-name> and the text rare\n')
  assert.match(w.ok('usage'), /2 sessions in the last 90 days[^]*rare +0 sessions\nnotes +2 sessions, last/)
})

test('undo names the order, and refuses to lose a change made by hand', (t) => {
  const w = world(t)
  const first = w.begin('repo/notes')
  w.write('repo/notes/SKILL.md', FIXED)
  w.commit(first)
  const second = w.begin('repo/notes')
  w.write('repo/notes/SKILL.md', `${FIXED}Again.\n`)
  w.commit(second)
  w.no(new RegExp(`in this order: ${second}, ${first}`), 'undo', first)
  w.ok('undo', second)
  w.write('repo/notes/SKILL.md', `${FIXED}By hand.\n`)
  w.no(/outside self-improve/, 'undo', first)
})

test('an archived skill and an undone new skill can both be found again', (t) => {
  const w = world(t)
  w.no(/--approved/, 'archive', w.path('repo/notes'), '--why', 'not used')
  const id = w.ok('archive', w.path('repo/notes'), '--why', 'not used', '--approved', 'yes').match(/undo (\d+)/)[1]
  assert.equal(w.has('repo/notes') || w.has('claude/skills/notes'), false)
  w.ok('undo', id)
  assert.equal(w.read('repo/notes/SKILL.md'), SKILL)
  const fresh = w.begin('repo/fresh')
  w.write('repo/fresh/SKILL.md', SKILL.replace('name: notes', 'name: fresh'))
  w.commit(fresh)
  assert.equal(w.has('claude/skills/fresh/SKILL.md'), true)
  w.ok('undo', fresh)
  assert.equal(w.has('repo/fresh') || w.has('claude/skills/fresh'), false)
  assert.equal(w.has(`state/archive/${fresh}-new-fresh/SKILL.md`), true)
})

test('the hook changes only its own part of the settings file, and only after a yes', (t) => {
  const w = world(t)
  const theirs = { model: 'opus', hooks: { SessionEnd: [{ hooks: [{ type: 'command', command: 'echo bye' }] }] } }
  const file = w.write('claude/settings.json', JSON.stringify(theirs))
  w.no(/clear yes/, 'hook', 'install', '--settings', file)
  w.ok('hook', 'install', '--settings', file, '--answer', 'yes')
  w.ok('hook', 'install', '--settings', file, '--answer', 'yes')
  const after = JSON.parse(w.read('claude/settings.json'))
  assert.equal(after.model, 'opus')
  assert.equal(after.hooks.SessionEnd.length, 2)
  assert.deepEqual(after.hooks.SessionStart[0].hooks[0].args.slice(1), ['on-session-start'])
  w.ok('hook', 'remove', '--settings', file, '--answer', 'yes')
  assert.deepEqual(JSON.parse(w.read('claude/settings.json')), theirs)
  const none = world(t, { hook: 'none' })
  none.no(/no hook/, 'hook', 'install', '--settings', none.path('claude/settings.json'), '--answer', 'yes')
})

const end = (w, id, size = 30_000) => ({ input: JSON.stringify({ session_id: id, transcript_path: w.write(`t/${id}.jsonl`, 'x'.repeat(size)), cwd: w.path('project'), hook_event_name: 'SessionEnd', reason: 'other' }) })
const start = (w, cwd = w.path('project')) => ({ input: JSON.stringify({ session_id: 'new', cwd, hook_event_name: 'SessionStart', source: 'startup' }) })

test('a note at the end of a session becomes an offer in the same project only', (t) => {
  const w = world(t)
  assert.equal(w.run(['on-session-start'], start(w)).text, '')
  assert.equal(w.run(['on-session-end'], end(w, 'tiny', 100)).ok, true)
  assert.equal(w.run(['on-session-end'], end(w, 'long')).ok, true)
  const offer = JSON.parse(w.run(['on-session-start'], start(w)).text)
  assert.match(offer.hookSpecificOutput.additionalContext, /1 ended session.*\/self-improve pending/)
  assert.equal(w.run(['on-session-start'], start(w, w.path('repo'))).text, '')
  assert.match(w.ok('pending'), /long\.jsonl/)
  w.ok('close', 'long')
  assert.equal(w.ok('pending').trim(), 'Nothing waits.')
})

// Puts a program named "claude" on the PATH that returns a fixed answer.
function fakeClaude(w, answer) {
  const js = w.write('bin/fake.mjs', `import { readFileSync, writeFileSync } from 'node:fs'\nwriteFileSync(${JSON.stringify(w.path('seen.json'))}, JSON.stringify({ args: process.argv.slice(2), prompt: readFileSync(0, 'utf8'), child: process.env.SELF_IMPROVE_CHILD }))\nconsole.log(${JSON.stringify(answer)})\n`)
  if (process.platform === 'win32') w.write('bin/claude.cmd', `@"${process.execPath}" "${js}" %*\r\n`)
  else chmodSync(w.write('bin/claude', `#!/bin/sh\nexec "${process.execPath}" "${js}" "$@"\n`), 0o755)
  // Only the fake and git: the real claude must not start in a test.
  const key = Object.keys(process.env).find((k) => k.toLowerCase() === 'path')
  const rest = process.env[key].split(delimiter).filter((d) => d && !['claude', 'claude.exe', 'claude.cmd'].some((n) => existsSync(join(d, n))))
  return { [key]: [w.path('bin'), ...rest].join(delimiter) }
}

test('the background review applies safe edits with a log, and leaves the rest for the user', async (t) => {
  const w = world(t, { hook: 'background' })
  const at = w.path('repo/notes/SKILL.md')
  const env = fakeClaude(w, `Here it is:\n${JSON.stringify([
    { path: at, why: 'spaces', behaviour: true, old: 'Use tabs.', new: 'Use $& spaces.' },
    { path: at, why: 'gone', behaviour: true, old: 'not in the file', new: 'x' },
    { path: w.path('claude/settings.json'), why: 'bad', behaviour: true, old: '{', new: '{}' },
  ])}`)
  assert.equal(w.run(['on-session-end'], { ...end(w, 's1'), env }).ok, true)
  for (let i = 0; i < 100 && !/proposal 2/.test(w.ok('pending')); i++) await sleep(300)
  const pending = w.ok('pending')
  assert.match(pending, /applied in the background: 0001/)
  assert.doesNotMatch(pending, /proposal 3/)
  assert.match(w.read('claude/skills/notes/SKILL.md'), /Use \$& spaces\./)
  const seen = JSON.parse(w.read('seen.json'))
  assert.equal(seen.child, '1')
  assert.equal(seen.args[seen.args.indexOf('--tools') + 1], 'Read,Grep,Glob')
  assert.match(seen.prompt, /s1\.jsonl/)
  assert.equal(w.run(['on-session-end'], { ...end(w, 's2'), env: { ...env, SELF_IMPROVE_CHILD: '1' } }).ok, true)
  assert.doesNotMatch(w.ok('pending'), /s2/)
})

test('the background review keeps its result while another process reads the session', async (t) => {
  const w = world(t, { hook: 'background', approval: 'ask', unattended: 'propose' })
  const file = w.write('state/sessions/s1.json', JSON.stringify({ session: 's1', transcript: w.write('t/s1.jsonl', 'x'), cwd: w.path('project'), endedAt: '2026-01-01', proposals: [], applied: [] }))
  const env = fakeClaude(w, JSON.stringify([{ path: w.path('repo/notes/SKILL.md'), why: 'spaces', behaviour: true, old: 'Use tabs.', new: 'Use spaces.' }]))
  const reader = spawn(process.execPath, ['-e', `const { readFileSync } = require('fs'); for (;;) try { readFileSync(${JSON.stringify(file)}) } catch {}`])
  t.after(() => reader.kill())
  await sleep(500)
  for (let i = 0; i < 10; i++) {
    const r = w.run(['review-session', 's1'], { env })
    assert.ok(r.ok, r.text)
  }
})

test('with approve-each, the background review only proposes', (t) => {
  const w = world(t, { hook: 'background', approval: 'ask', unattended: 'propose' })
  w.write('state/sessions/s1.json', JSON.stringify({ session: 's1', transcript: w.write('t/s1.jsonl', 'x'), cwd: w.path('project'), endedAt: '2026-01-01', proposals: [], applied: [] }))
  const env = fakeClaude(w, JSON.stringify([{ path: w.path('repo/notes/SKILL.md'), why: 'spaces', behaviour: true, old: 'Use tabs.', new: 'Use spaces.' }]))
  assert.equal(w.run(['review-session', 's1'], { env }).ok, true)
  assert.equal(w.read('repo/notes/SKILL.md'), SKILL)
  assert.match(w.ok('pending'), /proposal 1[^]*Use spaces/)
})

test('redo puts an undone edit back in both copies, names the lesson, and does not lose a later change', (t) => {
  const w = world(t)
  const id = w.begin('repo/notes')
  w.no(/is "open"/, 'redo', id)
  w.write('repo/notes/SKILL.md', FIXED)
  w.write('repo/notes/references/depth.md', 'more')
  w.commit(id)
  w.ok('undo', id)
  assert.match(w.ok('redo', id), /spaces, not tabs/)
  assert.equal(w.read('repo/notes/SKILL.md'), FIXED)
  assert.equal(w.has('claude/skills/notes/references/depth.md'), true)
  assert.match(w.ok('list'), /committed.*undone, then redone.*spaces, not tabs/)
  w.ok('undo', id)
  w.write('repo/notes/SKILL.md', `${SKILL}By hand.\n`)
  w.no(/A redo would lose that/, 'redo', id)
  const gone = world(t)
  const archived = gone.ok('archive', gone.path('repo/notes'), '--why', 'not used', '--approved', 'yes').match(/undo (\d+)/)[1]
  gone.ok('undo', archived)
  gone.ok('redo', archived)
  assert.equal(gone.has('repo/notes') || gone.has('claude/skills/notes'), false)
})

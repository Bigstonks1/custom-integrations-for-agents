// A throwaway project for the tests of factory.mjs and guard.mjs.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const SCRIPT = fileURLToPath(new URL('../scripts/factory.mjs', import.meta.url))
export const ALONE = {
  stages: { grilling: 'off', research: 'off', abTest: false, review: false, verify: false, selfImprove: 'off' },
  mode: 'mixed', approvals: [], end: 'branch', subagents: { build: 2, check: 1 }, limits: { triesPerTicket: 3, maxTickets: 12, maxAgents: 50 },
  guard: { hook: false, protectedFiles: ['.github/**', 'eslint.config.*'], blockedCommands: ['npm publish'], newDependencies: 'ask', workarounds: 'ask' },
  writing: 'off', diagrams: 'off', checks: ['node check.mjs'],
}

const NOTE = '**Symptom:** The check fails.\n**Reproduce:** `node check.mjs`\n**Seen:** broken app\n**Cause:** `check.mjs:2` finds a bad file.\n**Proof:** If the file goes, the check passes. It passed.\n**Ruled out:** none: one check exists.\n**Fix:** cause: the file is gone.\n**Same fault:** No other file.\n**Damage:** none: nothing is saved.\n**Guards:** none\n**Test:** none: the check finds it.\n'

export const LOOK = '**Files:** `../run.json`\n**Saw:** One line with no name.\n**Weakest:** The line has no name.\n**Changed:** It has a name now.\n'

// A project whose check fails when a file named "bad" exists, or when both "left" and "right" exist.
export function project(t, overrides = {}, scriptPath = SCRIPT) {
  const dir = mkdtempSync(join(tmpdir(), 'factory test '))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }))
  const git = (cwd, ...args) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    return r.stdout.trim()
  }
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'config', 'user.name', 't')
  git(dir, 'config', 'user.email', 't@example.com')
  writeFileSync(join(dir, 'check.mjs'), "import { existsSync as e } from 'node:fs'\nif (e('bad') || (e('left') && e('right'))) { console.log('broken app'); process.exit(3) }\n")
  git(dir, 'add', '.')
  git(dir, 'commit', '-qm', 'base')

  const script = (...args) => {
    const r = spawnSync(process.execPath, [scriptPath, ...args], { cwd: dir, encoding: 'utf8' })
    return { ok: r.status === 0, text: r.stdout + r.stderr }
  }
  // A check needs a place for its checker. A refusal here is not the subject of the test.
  const run = (...args) => {
    if (args[0] === 'check') script('agent', 'check', args[args.indexOf('--by') + 1].toLowerCase())
    return script(...args)
  }
  const p = {
    dir, git, run,
    ok(...args) { const r = run(...args); assert.ok(r.ok, `${args.join(' ')}\n${r.text}`); return r.text },
    no(pattern, ...args) { const r = run(...args); assert.ok(!r.ok, `${args.join(' ')} was accepted\n${r.text}`); assert.match(r.text, pattern) },
    json(name, value) { writeFileSync(join(dir, name), JSON.stringify(value)); return name },
    start(settings = {}) {
      p.ok('settings', 'save', p.json('s.json', { ...ALONE, ...settings, stages: { ...ALONE.stages, ...settings.stages }, guard: { ...ALONE.guard, ...settings.guard } }))
      const code = p.ok('settings').match(/--confirm (\w+)/)[1]
      return p.ok('start', 'r1', '--idea', 'Notes app', '--base', 'main', '--confirm', code)
    },
    files: (...parts) => join(dir, '.factory', 'runs', 'r1', ...parts),
    tree: (name) => join(dir, '.factory', 'worktrees', 'r1', name),
    plan(...tickets) {
      writeFileSync(p.files('hidden', 'scenarios.md'), 'A user saves a note and finds it.')
      for (const [id] of tickets) writeFileSync(p.files('tickets', `${id}.md`), `# ${id}\n\n- [ ] It works.\n`)
      return p.run('plan', p.json('plan.json', tickets.map(([id, ...blockedBy]) => ({ id, title: `Title ${id}`, kind: 'feature', blockedBy }))))
    },
    build(id, file, builder = 'bob') {
      const taken = p.ok('take', id, '--builder', builder)
      const note = taken.match(/Cause note, before the fix: (.*)/)?.[1]
      if (note) writeFileSync(note, NOTE)
      const look = taken.match(/Look note, after the rules pass: (.*)/)?.[1]
      if (look) writeFileSync(look, LOOK)
      writeFileSync(join(p.tree(id), file), id)
      git(p.tree(id), 'add', '.')
      git(p.tree(id), 'commit', '-qm', id)
      return p.ok('built', id)
    },
    deliver(id, file) {
      p.build(id, file)
      p.ok('test', id)
      p.ok('check', id, '--by', 'carol', '--pass', '--evidence', 'criterion 1 seen')
      return p.ok('merge', id)
    },
    summary() { writeFileSync(p.files('summary.md'), 'What was built.'); return p.ok('report') },
  }
  if (overrides.start !== false) p.start(overrides)
  return p
}

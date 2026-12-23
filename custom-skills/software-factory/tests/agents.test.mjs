import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { project } from './factory.testkit.mjs'
import { GUARD } from '../scripts/guard.mjs'

const LIMITS = { triesPerTicket: 3, maxTickets: 12, maxAgents: 3 }

function commitIn(p, tree, file) {
  writeFileSync(join(p.tree(tree), file), file)
  p.git(p.tree(tree), 'add', '.')
  p.git(p.tree(tree), 'commit', '-qm', 'work')
}

// A ticket "a" with one craft rule and a control build.
function compared(t) {
  const p = project(t, { stages: { research: 'gaps' }, controlBuilds: true, subagents: { build: 1, check: 2, research: 1, control: 1 } })
  const rule = (n) => `### look-${n}: Name each line\n**Source:** skill: \`dataviz\`\n**Check:** Open the page. Each line has a name.\n`
  p.ok('topics', 'look', '--answer', 'yes')
  writeFileSync(p.files('craft', 'look.md'), `# Craft: look\n\n**For:** A user.\n**Looked at:** One skill.\n\n## Rules\n\n${[1, 2, 3].map(rule).join('\n')}\n## How to look at it\n\n\`npm start\`, then a screenshot.\n\n- A line with no name.\n\n## Good examples\n\n- \`dataviz\`: one clear message.\n\n## Not settled\n\nNone.\n`)
  p.ok('stage', 'research', '--result', 'pass', '--evidence', 'one skill')
  writeFileSync(p.files('tickets', 'a.md'), '# a\n\n**Craft rules:** look-1\n\n- [ ] It works.\n')
  p.ok('plan', p.json('plan.json', [{ id: 'a', title: 'A chart', kind: 'feature', blockedBy: [], control: true }]))
  p.build('a', 'a.txt')
  p.ok('test', 'a')
  p.ok('check', 'a', '--by', 'carol', '--kind', 'accept,craft', '--pass', '--evidence', 'look-1: seen')
  return p
}

test('the places of each kind and the total have a limit', (t) => {
  const p = project(t, { limits: LIMITS, subagents: { build: 1, check: 1 } })
  p.plan(['a'], ['b'])
  p.no(/gives? no subagent for "research"/, 'agent', 'research', 'rob')
  p.ok('agent', 'check', 'carol')
  p.no(/All 1 places for "check" are in use: carol/, 'agent', 'check', 'dan')
  p.ok('agent', 'done', 'carol')
  p.ok('agent', 'check', 'dan')
  p.ok('agent', 'done', 'dan')
  assert.match(p.ok('agent', 'check', 'carol'), /does not count as a new subagent/)
  p.no(/is a subagent for "check"/, 'take', 'a', '--builder', 'carol')
  p.ok('take', 'a', '--builder', 'bob')
  p.ok('release', 'a', '--reason', 'stopped')
  p.no(/used all of its 3 subagents/, 'take', 'a', '--builder', 'ben')
  assert.match(p.ok('status'), /a +todo[^]*Subagents: 3 of 3 used\. Open: carol \(check\)/)
  assert.match(p.ok('take', 'a', '--builder', 'bob'), /bob ran already\. Continue it with a message/)
  assert.match(p.ok('status'), /a +building[^]*Subagents: 3 of 3 used\./)
})

test('a check needs a checker with a place, and frees that place', (t) => {
  const p = project(t)
  p.plan(['a'])
  p.build('a', 'a.txt')
  p.ok('test', 'a')
  const check = ['--by', 'eve', '--pass', '--evidence', 'seen']
  // "run" of the testkit opens the place, so this one starts the script itself.
  const r = spawnSync(process.execPath, [join(GUARD, '..', 'factory.mjs'), 'check', 'a', ...check], { cwd: p.dir, encoding: 'utf8' })
  assert.match(r.stderr, /No checker has the name "eve"/)
  p.ok('check', 'a', ...check)
  assert.match(p.ok('status'), /Open: none/)
})

test('the hook starts one subagent for each open place', (t) => {
  const p = project(t)
  p.plan(['a'])
  p.ok('take', 'a', '--builder', 'bob')
  const call = (tool_name, tool_input, agent_id) => {
    const r = spawnSync(process.execPath, [GUARD, p.dir], { cwd: p.dir, encoding: 'utf8', input: JSON.stringify({ session_id: 's1', cwd: p.dir, tool_name, tool_input, agent_id }) })
    assert.equal(r.status, 0, r.stderr)
    return r.stdout
  }
  call('Bash', { command: 'node "x/factory.mjs" status' })
  assert.match(call('Agent', { description: 'Look at the code' }), /no free place/)
  assert.match(call('Agent', { description: 'bobby builds a' }), /no free place/)
  assert.match(call('Agent', { description: 'bob builds a' }, 'sub1'), /Only the main session/)
  assert.equal(call('Agent', { description: 'bob builds a' }), '')
  assert.match(call('Agent', { description: 'bob builds a' }), /no free place/)
  assert.equal(call('Agent', { description: 'open a page', subagent_type: 'web-fetch' }, 'sub1'), '')
})

const PICK = ['--answer', 'the ending is calm', '--evidence', 'One ends on a low note.']

// Makes the control build and the comparison. Returns its text, and the name of the control build.
function shown(p) {
  p.ok('control', 'a', '--builder', 'cole')
  commitIn(p, 'a--2', 'other.txt')
  const text = p.ok('compare', 'a')
  const control = text.match(/^([AB]): .*a--2$/m)[1]
  return { text, control, brief: control === 'A' ? 'B' : 'A' }
}

test('a control build has no craft rules, and the ticket waits for the pick of the user', (t) => {
  const p = compared(t)
  p.no(/still needs: compare/, 'merge', 'a')
  p.no(/knows its craft rules/, 'control', 'a', '--builder', 'bob')
  assert.doesNotMatch(p.ok('control', 'a', '--builder', 'cole').match(/Worktree:[^]*Ticket: .*/)[0], /control/i)
  assert.doesNotMatch(readFileSync(p.files('tickets', 'a--2.md'), 'utf8'), /Craft|look-1/)
  p.no(/has no commit/, 'compare', 'a')
  p.no(/has not seen/, 'pick', 'a', 'A', ...PICK)
  commitIn(p, 'a--2', 'other.txt')
  const text = p.ok('compare', 'a')
  assert.equal(p.ok('compare', 'a'), text, 'the names stay the same')
  p.no(/the user picks/, 'compare', 'a', '--none', 'the user is away')
  p.no(/still needs: compare/, 'merge', 'a')
  p.no(/Use: pick/, 'pick', 'a', 'control', ...PICK)
  p.no(/--answer/, 'pick', 'a', 'A', '--evidence', 'x')
  const brief = text.match(/^([AB]): .*[\\/]a$/m)[1]
  assert.match(p.ok('pick', 'a', brief, ...PICK), new RegExp(`and ${brief} with them`))
  assert.equal(existsSync(p.tree('a--2')), false)
  p.ok('merge', 'a')
  p.summary()
  assert.match(readFileSync(p.files('report.md'), 'utf8'), /## Control builds[^]*you picked the build with craft rules[^]*"the ending is calm"[^]*factory\/r1-a--2[^]*## Subagents[^]*3 of at most 50/)
})

test('the pick of the control build replaces the first build, and needs all its checks', (t) => {
  const p = compared(t)
  p.ok('pick', 'a', shown(p).control, ...PICK)
  p.no(/not "built"/, 'merge', 'a')
  p.ok('built', 'a')
  p.ok('test', 'a')
  p.no(/cannot check it/, 'check', 'a', '--by', 'cole', '--pass', '--evidence', 'x')
  p.ok('check', 'a', '--by', 'carol', '--pass', '--evidence', 'seen')
  p.ok('merge', 'a')
  assert.ok(existsSync(join(p.tree('run'), 'other.txt')) && !existsSync(join(p.tree('run'), 'a.txt')))
  assert.ok(p.git(p.dir, 'branch', '--list', 'factory/r1-a--brief'))
})

test('a pick waits while other tickets continue, and the next builder reads its reason', (t) => {
  const p = compared(t)
  writeFileSync(p.files('tickets', 'b.md'), '# b\n\n**Craft rules:** look-2\n\n- [ ] It works.\n')
  p.ok('plan', p.json('plan.json', [{ id: 'b', title: 'A list', kind: 'feature', blockedBy: [] }]))
  const { control } = shown(p)
  assert.match(p.ok('status'), /Next: Show the user A and B of a\.[^]*Start: b/)
  p.ok('pick', 'a', control, ...PICK)
  p.ok('built', 'a')
  assert.match(p.ok('take', 'b', '--builder', 'ben'), /What the user picked before, and why: .*taste\.md/)
  assert.match(readFileSync(join(p.dir, '.factory', 'taste.md'), 'utf8'), /A chart[^]*"the ending is calm"[^]*One ends on a low note/)
})

test('a user who wants a change sees the new result again, and it costs no try', (t) => {
  const p = compared(t)
  shown(p)
  assert.match(p.ok('pick', 'a', 'change', '--answer', 'B with the ending of A', '--evidence', 'The endings differ.'), /goes back to bob/)
  commitIn(p, 'a', 'mixed.txt')
  p.ok('built', 'a')
  p.no(/still needs: tests, accept, craft/, 'compare', 'a')
  p.ok('test', 'a')
  p.ok('check', 'a', '--by', 'carol', '--kind', 'accept,craft', '--pass', '--evidence', 'look-1: seen')
  p.no(/has not seen/, 'pick', 'a', 'A', ...PICK)
  p.ok('compare', 'a')
  p.ok('pick', 'a', 'tie', ...PICK)
  assert.match(p.ok('status'), /failed tries 0/)
  p.ok('merge', 'a')
})

test('a control build that did not finish leaves nothing to pick', (t) => {
  const p = compared(t)
  p.ok('control', 'a', '--builder', 'cole')
  p.ok('compare', 'a', '--none', 'cole could not finish')
  p.ok('merge', 'a')
  p.summary()
  assert.match(readFileSync(p.files('report.md'), 'utf8'), /you did not compare the builds[^]*cole could not finish/)
})

test('a control build needs craft research and the setting', (t) => {
  const p = project(t)
  const settings = JSON.parse(readFileSync(join(p.dir, '.factory', 'settings.json'), 'utf8'))
  p.no(/"stages\.research" must be on[^]*"subagents\.control"/, 'settings', 'save', p.json('s.json', { ...settings, controlBuilds: true }))
  writeFileSync(p.files('tickets', 'a.md'), '- [ ] It works.\n')
  p.no(/did not turn control builds on/, 'plan', p.json('plan.json', [{ id: 'a', title: 'A chart', kind: 'feature', blockedBy: [], control: true }]))
})

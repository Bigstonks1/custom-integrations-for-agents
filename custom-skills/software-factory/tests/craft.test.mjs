import assert from 'node:assert/strict'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { test } from 'node:test'
import { briefProblems } from '../../craft-research/check.mjs'
import { LOOK, project } from './factory.testkit.mjs'

const rule = (id, check = 'Open the page. Each line has its name at its end.') => `### ${id}: Name each line at its end\n**Source:** skill: \`dataviz/SKILL.md\`, it says this.\n**Check:** ${check}\n`
const brief = (...rules) => `# Craft: charts\n\n**For:** A user on a phone.\n**Looked at:** One skill.\n\n## Rules\n\n${rules.join('\n')}\n## How to look at it\n\n\`npm start\`, then a screenshot.\n\n- A line with no name.\n\n## Good examples\n\n- \`dataviz\`: one clear message.\n\n## Not settled\n\n- None.\n`
const GOOD = brief(rule('charts-1'), rule('charts-2'), rule('charts-3'))
const RESEARCH = { stages: { research: 'gaps' }, subagents: { build: 1, check: 1, research: 1 } }
const DONE = ['stage', 'research', '--result', 'pass', '--evidence', 'the dataviz skill']

function ticket(p, id, line) {
  writeFileSync(p.files('tickets', `${id}.md`), `# ${id}\n\n${line}\n\n- [ ] It works.\n`)
  return ['plan', p.json(`${id}.json`, [{ id, title: `Title ${id}`, kind: 'feature', blockedBy: [] }])]
}

function researched(t) {
  const p = project(t, RESEARCH)
  p.ok('topics', 'charts', '--answer', 'yes, charts')
  writeFileSync(p.files('craft', 'charts.md'), GOOD)
  p.ok(...DONE)
  return p
}

test('a brief needs rules with an id, a source and a check that is not an opinion', () => {
  assert.deepEqual(briefProblems('charts', GOOD), [])
  assert.deepEqual(briefProblems('charts', GOOD.replaceAll('\n', '\r\n')), [])
  const wrong = [
    [brief(rule('charts-1')), /has 1 rules/],
    [GOOD.replace('charts-2', 'charts-1'), /two times/],
    [GOOD.replace('charts-2', 'other-2'), /write the heading/],
    [GOOD.replace('skill: `dataviz/SKILL.md`,', 'I know that'), /must start with standard:/],
    [GOOD.replace('skill: `dataviz/SKILL.md`,', 'expert: a book,'), /no link/],
    [brief(rule('charts-1', 'The chart looks very clean.'), rule('charts-2'), rule('charts-3')), /opinion \("looks very clean"\)/],
    [brief(rule('charts-1', ''), rule('charts-2'), rule('charts-3')), /"Check" is missing/],
    [GOOD.replace('- None.', ''), /Not settled/],
    [GOOD.replace('`npm start`, then a screenshot.', 'Look at it.'), /How to look at it/],
    [GOOD.replace('- `dataviz`: one clear message.', '- Nice ones.'), /Good examples/],
    [GOOD.replace('A user on a phone.', ''), /\*\*For:\*\*/],
  ]
  for (const [text, pattern] of wrong) assert.match(briefProblems('charts', text).join('\n'), pattern)
})

test('the plan waits for the crafts that the user confirmed, and for a correct brief for each one', (t) => {
  const p = project(t, { ...RESEARCH, approvals: ['crafts'] })
  p.no(/Craft research is on, but has no result/, ...ticket(p, 'a', ''))
  p.no(/No craft is recorded/, ...DONE)
  p.no(/Name 1 to 3 crafts/, 'topics', 'a', 'b', 'c', 'd', '--answer', 'all')
  p.no(/The user decides the crafts/, 'topics', 'charts', '--evidence', 'I think so')
  p.ok('topics', 'charts', '--answer', 'yes')
  p.no(/This run has these crafts: charts/, 'stage', 'research', '--result', 'skipped', '--evidence', 'no time')
  p.no(/Write .*charts\.md/, ...DONE)
  writeFileSync(p.files('craft', 'charts.md'), brief(rule('charts-1')))
  p.no(/has 1 rules/, ...DONE)
  writeFileSync(p.files('craft', 'charts.md'), GOOD)
  p.ok(...DONE)
})

test('a run whose crafts need no research continues without rules', (t) => {
  const p = project(t, RESEARCH)
  p.no(/Record the crafts first/, 'stage', 'research', '--result', 'skipped', '--evidence', 'no craft')
  p.ok('topics', 'none', '--answer', 'none')
  p.ok('stage', 'research', '--result', 'skipped', '--evidence', 'no craft')
  p.ok(...ticket(p, 'a', ''))
})

test('a ticket with craft rules needs a note that its builder looked at the result', (t) => {
  const p = researched(t)
  p.ok(...ticket(p, 'a', '**Craft rules:** charts-1'))
  p.build('a', 'a.txt')
  const note = p.files('evidence', 'look-a.md')
  rmSync(note)
  p.no(/needs a look note/, 'built', 'a')
  const wrong = [
    [LOOK.replace('The line has no name.', ''), /"\*\*Weakest:\*\*" is missing/],
    [LOOK.replace('It has a name now.', 'none'), /write "none:" and the reason/],
    [LOOK.replace('run.json', 'after.png'), /after\.png, which does not exist/],
    [LOOK.replaceAll('`', ''), /in backticks/],
  ]
  for (const [text, pattern] of wrong) {
    writeFileSync(note, text)
    p.no(pattern, 'built', 'a')
  }
  writeFileSync(note, LOOK.replace('It has a name now.', 'none: each change made it worse.'))
  p.ok('built', 'a')
  p.summary()
  assert.match(readFileSync(p.files('report.md'), 'utf8'), /What the builders saw[^]*a\*\*: weakest: The line has no name\. Changed: none: each change made it worse\./)
})

test('each ticket names its rules, and the builder and the checker get them', (t) => {
  const p = researched(t)
  p.no(/has no line "\*\*Craft rules:\*\*"/, ...ticket(p, 'a', ''))
  p.no(/do not exist: charts-9/, ...ticket(p, 'a', '**Craft rules:** charts-1, charts-9'))
  assert.match(p.ok(...ticket(p, 'a', '**Craft rules:** charts-1, charts-2')), /No ticket uses these craft rules[^]*- charts-3/)
  p.ok(...ticket(p, 'b', '**Craft rules:** none: it shows nothing.'))
  p.no(/The plan exists already/, 'topics', 'text', '--answer', 'also text')
  p.build('a', 'a.txt')
  p.ok('test', 'a')
  p.ok('check', 'a', '--by', 'carol', '--pass', '--evidence', 'seen')
  p.no(/still needs: craft/, 'merge', 'a')
  p.no(/says nothing about charts-2/, 'check', 'a', '--by', 'carol', '--kind', 'craft', '--pass', '--evidence', 'charts-1 seen, charts-20 seen')
  p.ok('check', 'a', '--by', 'carol', '--kind', 'craft', '--pass', '--evidence', 'charts-1: seen. charts-2: seen.')
  p.ok('merge', 'a')
  p.deliver('b', 'b.txt')
  p.summary()
  assert.match(readFileSync(p.files('report.md'), 'utf8'), /## Craft rules[^]*charts-1\*\*: Name each line at its end a: pass \(carol\)[^]*charts-3[^\n]*No ticket used it/)
})

import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkerTools, runChecker } from '../scripts/checker.mjs'
import { checkModel } from '../scripts/model.mjs'
import { project } from './factory.testkit.mjs'

// "bug: X" in the spec breaks X. "guard: X" means that X breaks only without its protection.
const FAKE = `import { readFileSync } from 'node:fs'
export const checkerTools = () => ({ downloads: [] })
export const runChecker = async ({ spec, config }) => {
  const [model, cfg] = [spec, config].map((f) => readFileSync(f, 'utf8'))
  const without = cfg.match(/Without = "(\\w+)"/)[1]
  const rules = [...cfg.matchAll(/^INVARIANT (\\w+)$/gm)].map((m) => m[1])
  const broken = rules.filter((r) => model.includes('bug: ' + r) || (without === r && model.includes('guard: ' + r)))
  const holds = [...rules.filter((r) => !broken.includes(r)), 'NoDeadlock']
  return { status: broken.length ? 1 : 0, text: broken.map((r) => '## ' + r + ' breaks\\nThe shortest path has 1 step:\\n0. cart\\n1. Pay: paid\\n\\n').join('') + '## Rules that hold\\n' + holds.join(', ') + '\\n\\nWrote x\\n' }
}
`
const SKILLS = fileURLToPath(new URL('../../', import.meta.url))
const GOOD = 'guard: OneCharge guard: NoLoss'
const RULES = '- **OneCharge**: The user pays one time.\n- **NoLoss**: A paid order is saved.\n\n## Not in the model\n\nA refund.\n'
const PASS = ['stage', 'model', '--result', 'pass', '--by', 'dana', '--evidence', 'OneCharge: same as the spec. NoLoss: same as the spec.']
// PASS with one other value
const at = (index, value) => PASS.map((x, i) => (i === index ? value : x))

function withModel(t, settings = {}) {
  const skills = mkdtempSync(join(tmpdir(), 'factory skills '))
  t.after(() => rmSync(skills, { recursive: true, force: true, maxRetries: 5 }))
  for (const s of ['software-factory/scripts', 'craft-research', 'root-cause', 'comment-rules', 'ste-writing']) cpSync(join(SKILLS, s), join(skills, s), { recursive: true })
  writeFileSync(join(skills, 'software-factory', 'scripts', 'checker.mjs'), FAKE)
  const p = project(t, { ...settings, stages: { model: true, ...settings.stages } }, join(skills, 'software-factory', 'scripts', 'factory.mjs'))
  p.spec = (text) => writeFileSync(p.files('model', 'spec.tla'), text)
  p.write = (text = GOOD) => {
    p.spec(text)
    writeFileSync(p.files('model', 'spec.cfg'), 'CONSTANT Without = "none"\nINVARIANT OneCharge\nINVARIANT NoLoss\n')
    writeFileSync(p.files('model', 'rules.md'), RULES)
  }
  p.passed = () => { p.write(); p.ok('model', 'check', '--by', 'main'); p.ok('agent', 'check', 'dana'); p.ok(...PASS) }
  p.ticket = (id, line, ...others) => {
    writeFileSync(p.files('tickets', `${id}.md`), `# ${id}\n\n${line}\n\n- [ ] It works.\n`)
    return ['plan', p.json(`${id}.json`, [{ id, title: `Title ${id}`, kind: 'feature', blockedBy: [] }, ...others])]
  }
  return p
}
const commit = (p, id, file, text) => {
  writeFileSync(join(p.tree(id), file), text)
  p.git(p.tree(id), 'add', '.')
  p.git(p.tree(id), 'commit', '-qm', id)
}

test('settings from before the formal check still work, and the check is off', (t) => {
  const p = project(t)
  assert.match(p.ok('settings'), /Formal check of the design: off/)
  p.no(/is off in this run/, 'model', 'check', '--by', 'main')
  assert.ok(p.plan(['a']).ok)
})

test('the plan waits until each rule holds, and until each rule can break', (t) => {
  const p = withModel(t)
  p.no(/Formal check of the design is on, but has no result/, ...p.ticket('a', ''))
  p.no(/Write .*spec\.tla/, 'model', 'check', '--by', 'main')
  p.write(`${GOOD} bug: OneCharge`)
  assert.match(p.ok('model', 'check', '--by', 'main'), /The design breaks its rules[^]*OneCharge: The user pays one time\.[^]*1\. Pay: paid[^]*Correct the design in spec\.md/)
  p.no(/OneCharge breaks/, ...PASS)
  p.spec('guard: OneCharge')
  assert.match(p.ok('model', 'check', '--by', 'main'), /NoLoss also holds without its protection/)
  p.no(/NoLoss cannot break/, ...PASS)
  p.spec(GOOD)
  p.no(/changed after its last check/, ...PASS)
  p.ok('model', 'check', '--by', 'main')
  p.no(/wrote the model/, ...at(5, 'main'))
  p.no(/No checker has the name "dana"/, ...PASS)
  p.ok('agent', 'check', 'dana')
  p.no(/says nothing about NoLoss/, ...at(7, 'OneCharge: same'))
  p.ok(...PASS)
  p.spec(`${GOOD} more`)
  p.no(/changed after its stage passed/, ...p.ticket('a', '**Model rules:** OneCharge, NoLoss'))
})

test('a model says what its rules mean and what it leaves out', (t) => {
  const p = withModel(t)
  const wrong = [
    ['rules.md', RULES.replace('A refund.', ''), /Not in the model/],
    ['rules.md', RULES.replace(/- \*\*NoLoss.*\n/, ''), /NoLoss, but rules\.md does not say/],
    ['rules.md', RULES.replace('\n\n##', '\n- **Extra**: A rule.\n\n##'), /spec\.cfg does not check it/],
    ['spec.cfg', 'INVARIANT OneCharge\nINVARIANT NoLoss\n', /has no line: CONSTANT Without/],
  ]
  for (const [file, text, pattern] of wrong) {
    p.write()
    writeFileSync(p.files('model', file), text)
    p.no(pattern, 'model', 'check', '--by', 'main')
  }
})

test('only the user accepts a design that breaks a rule', (t) => {
  const p = withModel(t)
  p.write('bug: OneCharge guard: NoLoss')
  p.ok('model', 'check', '--by', 'main')
  for (const result of ['fail', 'skipped']) p.no(/only the user can accept that/, 'stage', 'model', '--result', result, '--evidence', 'x')
  p.ok('stage', 'model', '--result', 'fail', '--evidence', 'the path', '--answer', 'the risk is fine')
  p.ok(...p.ticket('a', ''))
  p.deliver('a', 'a.txt')
  p.summary()
  assert.match(readFileSync(p.files('report.md'), 'utf8'), /found these broken rules before any code: OneCharge[^]*did not pass[^]*model: "the risk is fine"/)
})

test('each rule reaches a ticket, a test with its name, and a checker', (t) => {
  const p = withModel(t)
  p.passed()
  p.no(/has no line "\*\*Model rules:\*\*"/, ...p.ticket('a', ''))
  p.no(/do not exist: Other/, ...p.ticket('a', '**Model rules:** Other'))
  p.no(/No ticket keeps these rules of the model: NoLoss/, ...p.ticket('a', '**Model rules:** OneCharge'))
  p.ok(...p.ticket('a', '**Model rules:** OneCharge, NoLoss'))
  assert.match(p.ok('take', 'a', '--builder', 'bob'), /OneCharge: The user pays one time\./)
  commit(p, 'a', 'pay.test.mjs', "test('OneCharge: a retry does not pay again')")
  p.no(/no test for these rules of the model: NoLoss/, 'built', 'a')
  commit(p, 'a', 'save.test.mjs', 'def test_NoLoss(): pass')
  p.ok('built', 'a')
  p.ok('test', 'a')
  p.ok('check', 'a', '--by', 'carol', '--pass', '--evidence', 'seen')
  p.no(/still needs: model/, 'merge', 'a')
  p.no(/says nothing about NoLoss/, 'check', 'a', '--by', 'carol', '--kind', 'model', '--pass', '--evidence', 'OneCharge: seen')
  p.ok('check', 'a', '--by', 'carol', '--kind', 'model', '--pass', '--evidence', 'OneCharge: seen. NoLoss: seen.')
  p.ok('merge', 'a')
  p.summary()
  assert.match(readFileSync(p.files('report.md'), 'utf8'), /## Formal check of the design[^]*\*\*NoLoss\*\*: A paid order is saved\. In the code: a: pass \(carol\)[^]*cannot see: A refund\./)
  p.spec(`${GOOD} later change`)
  p.no(/model changed after its stage passed/, 'gate')
  p.ok('model', 'check', '--by', 'main')
  p.ok(...PASS)
  p.ok('gate')
})

const tools = checkerTools()
const skip = tools.problem || tools.downloads?.length ? 'TLC does not run on this machine' : false

// The example in references/model.md is the one that agents copy, so it must work.
function example(t) {
  const dir = mkdtempSync(join(tmpdir(), 'factory model '))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }))
  const blocks = [...readFileSync(new URL('../references/model.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n').matchAll(/^```\w*\n([^]*?)^```/gm)].map((m) => m[1])
  const files = { 'rules.md': blocks[0], 'spec.tla': blocks[1], 'spec.cfg': blocks[2] }
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
  return { dir, spec: files['spec.tla'] }
}

test('TLC proves the example, and finds the double charge without the protection', { skip }, async (t) => {
  const { dir, spec } = example(t)
  const good = await checkModel(dir)
  assert.deepEqual([good.problems, good.broken, good.idle], [undefined, [], []])
  writeFileSync(join(dir, 'spec.tla'), spec.replace(/charges' = IF.*/, "charges' = charges + 1"))
  const bad = await checkModel(dir)
  assert.equal(bad.broken[0].name, 'OneCharge')
  assert.match(bad.broken[0].path, /Retry/)
})

test('a model with no end stops at the time limit', { skip }, async (t) => {
  const { dir, spec } = example(t)
  writeFileSync(join(dir, 'spec.tla'), spec.replace(/charges' = IF.*/, "charges' = charges + 1").replace('Small == charges < 3', 'Small == TRUE').replace('OneCharge == charges <= 1', 'OneCharge == TRUE'))
  const r = await runChecker({ spec: join(dir, 'spec.tla'), config: join(dir, 'spec.cfg'), out: join(dir, 'out'), limit: 6000 })
  assert.deepEqual([r.status, /did not end in 6 seconds/.test(r.text)], [2, true])
})

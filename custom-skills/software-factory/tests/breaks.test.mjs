import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { project } from './factory.testkit.mjs'

const INVENTORY = (commit) => `| ID | Item | Kind | Label | Source | Proof | Checked |
|---|---|---|---|---|---|---|
| \`checkout\` | Checkout | screen | observed | \`shop.js:12\` | Clicked \`Buy\`. | \`${commit}\` |
| \`refund\` | Refund | endpoint | source only | \`check.mjs:1\` | Read it. | \`${commit}\` |
`

test('with a feature map, each ticket names what it could break, and the checker tries it', (t) => {
  const p = project(t)
  const old = p.git(p.dir, 'rev-parse', '--short', 'HEAD')
  const map = join(p.tree('run'), '.claude', 'skills', 'verify-shop', 'map')
  mkdirSync(map, { recursive: true })
  writeFileSync(join(map, 'inventory.md'), INVENTORY(old))
  writeFileSync(join(p.tree('run'), 'shop.js'), 'buy()\n')
  p.git(p.tree('run'), 'add', '.')
  p.git(p.tree('run'), 'commit', '-qm', 'map')
  const plan = (line) => {
    writeFileSync(p.files('tickets', 'a.md'), `# a\n\n${line}\n\n- [ ] It works.\n`)
    return ['plan', p.json('plan.json', [{ id: 'a', title: 'A coupon', kind: 'feature', blockedBy: [] }])]
  }
  p.no(/has no line "\*\*Could break:\*\*"/, ...plan(''))
  p.no(/does not have: basket/, ...plan('**Could break:** checkout, basket'))
  const text = p.ok(...plan('**Could break:** checkout, refund'))
  assert.match(text, /read the code too: checkout\./)
  assert.match(p.ok('take', 'a', '--builder', 'bob'), /Must still work: checkout, refund\. See .*map/)
  writeFileSync(join(p.tree('a'), 'a.txt'), 'a')
  p.git(p.tree('a'), 'add', '.')
  p.git(p.tree('a'), 'commit', '-qm', 'a')
  p.ok('built', 'a')
  p.ok('test', 'a')
  const check = (evidence) => ['check', 'a', '--by', 'carol', '--pass', '--evidence', evidence]
  p.no(/says nothing about refund/, ...check('criterion 1 seen, checkout: bought one'))
  p.ok(...check('criterion 1 seen, checkout: bought one, refund: got 200'))
  p.ok('merge', 'a')
  p.summary()
  assert.match(readFileSync(p.files('report.md'), 'utf8'), /could break[^]*checkout, refund: still work \(carol\)/)
})

test('without a map, the feature files give the names, and "none" needs a reason', (t) => {
  const p = project(t)
  const features = join(p.dir, '.claude', 'skills', 'verify-shop', 'features')
  mkdirSync(features, { recursive: true })
  for (const f of ['README.md', 'login.md']) writeFileSync(join(features, f), '# x\n')
  const plan = (line) => {
    writeFileSync(p.files('tickets', 'a.md'), `${line}\n\n- [ ] It works.\n`)
    return ['plan', p.json('plan.json', [{ id: 'a', title: 'A list', kind: 'feature', blockedBy: [] }])]
  }
  p.no(/does not have: README/, ...plan('**Could break:** README'))
  p.no(/does not have: none/, ...plan('**Could break:** none'))
  p.ok(...plan('**Could break:** none: a new page that nothing uses'))
})

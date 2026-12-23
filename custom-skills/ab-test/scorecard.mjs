// Keeps an A/B test fair: criteria before versions, evidence for each score, and a pick before a build. Node 18+, no packages.
//
//   new <dir> --kind ui|logic --question <text>
//   direction <dir> --reference <source> [--reference ...] --direction <what the user picked> --by user|setup
//   criteria <dir> <file.json>               3 to 6 of { "id", "what", "weight" (1-3, optional) }
//   version <dir> <A> --name <text> --structure <how its structure differs> --open <file or URL>
//   page <dir>                               index.html: one page that switches between the versions
//   score <dir> <A> <file.json> --by <name>  { "<criterion id>": { "score": 1-5, "evidence": "..." } }
//   table <dir>                              the scorecard and the recommendation
//   pick <dir> --base <A|none> [--mix "B: the header"] --by user|setup --answer <words>
//   build <dir> --versions <A,B> --by user|setup
//   status <dir>                             what is done, and the next step
//
// <dir> is ab-test/<name> in the project. An error says what to do next.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'

class Refusal extends Error {}
const refuse = (message) => { throw new Refusal(message) }
const requireText = (value, flag) => (value?.trim() ? value.trim() : refuse(`Add ${flag} with text.`))
const same = (a, b) => a.toLowerCase().replace(/\W+/g, ' ').trim() === b.toLowerCase().replace(/\W+/g, ' ').trim()
const isUrl = (open) => /^https?:\/\//.test(open)

function readJson(path) {
  if (!existsSync(path)) refuse(`${path} does not exist.`)
  try {
    return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
  } catch (e) {
    return refuse(`${path} is not correct JSON: ${e.message}`)
  }
}

const load = (dir) => {
  const file = join(dir ?? refuse('Name the folder of the test, for example ab-test/settings-page.'), 'test.json')
  return existsSync(file) ? readJson(file) : refuse(`There is no test in ${dir}. Run first: new ${dir} --kind ui|logic --question <text>`)
}
const save = (dir, test) => {
  const temporary = join(dir, `test.json.${process.pid}.tmp`)
  writeFileSync(temporary, `${JSON.stringify(test, null, 2)}\n`)
  renameSync(temporary, join(dir, 'test.json'))
}

const version = (test, id) => test.versions.find((v) => v.id === id) ?? refuse(`There is no version "${id}". Versions: ${test.versions.map((v) => v.id).join(', ') || 'none'}.`)
const unscored = (test) => test.versions.filter((v) => !v.scores).map((v) => v.id)

function whoPicked(by) {
  if (!['user', 'setup'].includes(by)) refuse('Add --by user, or --by setup if the user let a factory run take the recommendation. An agent does not pick.')
  return by
}

function ranking(test) {
  const weights = test.criteria.reduce((n, c) => n + c.weight, 0)
  return test.versions
    .map((v) => ({ ...v, total: Math.round((test.criteria.reduce((n, c) => n + c.weight * v.scores[c.id].score, 0) / weights) * 100) / 100 }))
    .sort((a, b) => b.total - a.total)
}

function nextStep(test) {
  if (!test.direction) return 'Find references, let the user pick a direction, then: direction'
  if (!test.criteria) return 'Agree on the criteria, then: criteria'
  if (test.versions.length < 2) return 'Make the versions, then: version (at least 2)'
  if (unscored(test).length) return `Show the versions, and score: ${unscored(test).join(', ')}`
  if (!test.pick) return 'Show the table, let the user pick, then: pick'
  if (test.pick.base === 'none') return 'No version is good enough. Ask what was missing, then start a new test'
  if (!test.build) return 'Ask how many versions to build, then: build'
  return `Build ${test.build.versions.join(', ')} properly. The prototype code is not used.`
}

function tableText(test) {
  const missing = unscored(test)
  if (test.versions.length < 2) refuse('A test needs at least 2 versions.')
  if (missing.length) refuse(`Score these versions first: ${missing.join(', ')}`)
  const ranked = ranking(test)
  const cell = (s) => String(s).replaceAll('|', '\\|').replace(/\s*\n\s*/g, ' ')
  const row = (cells) => `| ${cells.map(cell).join(' | ')} |`
  const [first, second] = ranked
  return [
    row(['Criterion (weight)', ...ranked.map((v) => `${v.id}: ${v.name}`)]),
    row(['---', ...ranked.map(() => '---')]),
    ...test.criteria.map((c) => row([`${c.what} (${c.weight})`, ...ranked.map((v) => `${v.scores[c.id].score}: ${v.scores[c.id].evidence}`)])),
    row(['**Total of 5**', ...ranked.map((v) => `**${v.total}**`)]), '',
    first.total === second.total
      ? `${ranked.filter((v) => v.total === first.total).map((v) => v.id).join(' and ')} have the same total. Recommend one, and say which criterion decides it.`
      : `Recommended: ${first.id} (${first.name}), ${first.total} against ${second.total}.${first.total - second.total < 0.3 ? ' The difference is small: say so.' : ''}`,
  ].join('\n')
}

// Shows each version in a frame of the same page, so that the user compares them at the same size.
function pageHtml(test) {
  const data = JSON.stringify({
    question: test.question,
    versions: test.versions.filter((v) => isUrl(v.open) || /\.html?($|[?#])/i.test(v.open)).map((v) => ({ id: v.id, name: v.name, structure: v.structure, src: isUrl(v.open) ? v.open : v.open.split('/').map(encodeURIComponent).join('/') })),
  }).replaceAll('<', '\\u003c')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>A/B test</title>
<style>
  * { box-sizing: border-box } body { margin: 0; height: 100vh; display: flex; flex-direction: column; background: #d9d9d9; font: 14px/1.4 system-ui, sans-serif }
  main { flex: 1; min-height: 0; display: flex; justify-content: center } iframe { width: 100%; height: 100%; border: 0; background: #fff }
  body.phone main { padding: 16px } body.phone iframe { width: 390px; max-height: 844px; border-radius: 12px }
  nav { display: flex; gap: 8px; align-items: center; justify-content: center; flex-wrap: wrap; padding: 8px 12px; background: #111; color: #fff }
  button { font: inherit; padding: 6px 12px; border: 1px solid #666; border-radius: 6px; background: #111; color: #fff; cursor: pointer }
  button[aria-pressed=true] { background: #fff; color: #111 } button:focus-visible { outline: 2px solid #6af; outline-offset: 2px } #about { flex-basis: 100%; text-align: center; color: #ccc }
</style></head><body>
<main><iframe title="Version"></iframe></main>
<nav aria-label="Versions"><span id="list"></span><button id="size" aria-pressed="false">Phone width</button><a id="open" style="color:#9cf" target="_blank" rel="noopener">Open alone</a><div id="about" role="status"></div></nav>
<script>
  const { question, versions } = ${data}
  const $ = (s) => document.querySelector(s)
  let now = Math.max(0, versions.findIndex((v) => v.id === location.hash.slice(1)))
  const buttons = versions.map((v, i) => { const b = document.createElement('button'); b.textContent = v.id + ': ' + v.name; b.onclick = () => show(i); $('#list').append(b, ' '); return b })
  function show(i) {
    now = (i + versions.length) % versions.length
    const v = versions[now]
    $('iframe').src = v.src; $('#open').href = v.src; history.replaceState(null, '', '#' + v.id)
    $('#about').textContent = question + ' | ' + v.structure
    buttons.forEach((b, n) => b.setAttribute('aria-pressed', n === now))
  }
  $('#size').onclick = () => $('#size').setAttribute('aria-pressed', document.body.classList.toggle('phone'))
  addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') show(now + 1); if (e.key === 'ArrowLeft') show(now - 1) })
  show(now)
</script></body></html>
`
}

const commands = {
  new([dir], o) {
    if (!dir) refuse('Name the folder: new ab-test/<name>')
    if (existsSync(join(dir, 'test.json'))) refuse(`${dir} has a test. Continue it (status ${dir}), or use a different name.`)
    if (!['ui', 'logic'].includes(o.kind)) refuse('Add --kind ui or --kind logic.')
    const question = requireText(o.question, '--question')
    mkdirSync(dir, { recursive: true })
    // The folder ignores itself, because the versions are throwaway code.
    writeFileSync(join(dir, '.gitignore'), '*\n')
    const test = { question, kind: o.kind, direction: null, criteria: null, versions: [], pick: null, build: null }
    save(dir, test)
    return `${dir} is ready. Git ignores this folder.\nNext: ${nextStep(test)}`
  },

  direction([dir], o) {
    const test = load(dir)
    if (test.versions.length) refuse('Versions exist already, and they follow the old direction. For a new direction, start a new test.')
    if (!o.reference?.length) refuse('Name each reference that the user saw: --reference <URL, file or library>. If the search found none, use --reference "none found: <what you searched>".')
    test.direction = { references: o.reference, text: requireText(o.direction, '--direction'), by: whoPicked(o.by) }
    save(dir, test)
    return `Recorded. Next: ${nextStep(test)}`
  },

  criteria([dir, file]) {
    const test = load(dir)
    if (!test.direction) refuse(`The user has not picked a direction. Next: ${nextStep(test)}`)
    if (test.versions.length) refuse('The criteria cannot change after a version exists. Start a new test, and tell the user why.')
    const list = readJson(file ?? refuse('Name the file: criteria <dir> <file.json>'))
    if (!Array.isArray(list) || list.length < 3 || list.length > 6) refuse('Give 3 to 6 criteria.')
    const criteria = list.map(({ id, what, weight = 1 }) => {
      if (!/^[a-z][a-z0-9-]*$/.test(id ?? '')) refuse(`"${id}" is not an id. Use small letters, for example "speed".`)
      if (!Number.isInteger(weight) || weight < 1 || weight > 3) refuse(`The weight of "${id}" must be 1, 2 or 3.`)
      return { id, what: requireText(what, `"what" to criterion "${id}"`), weight }
    })
    if (new Set(criteria.map((c) => c.id)).size !== criteria.length) refuse('Two criteria have the same id.')
    test.criteria = criteria
    save(dir, test)
    return `The criteria are fixed. Next: ${nextStep(test)}`
  },

  version([dir, id], o) {
    const test = load(dir)
    if (!test.criteria) refuse(`Fix the criteria before a version exists. Next: ${nextStep(test)}`)
    if (!/^[A-Z]$/.test(id ?? '')) refuse('Name a version with one capital letter: A, B, C.')
    if (test.pick) refuse('The user has picked already. Start a new test for more versions.')
    const structure = requireText(o.structure, '--structure')
    const twin = test.versions.find((v) => v.id !== id && same(v.structure, structure))
    if (twin) refuse(`Version ${twin.id} has the same structure. Change the layout, flow, model or interface of ${id}, not only its colour or words.`)
    let open = requireText(o.open, '--open <file or URL>')
    if (!isUrl(open)) {
      const full = [resolve(open), resolve(dir, open)].find((p) => existsSync(p)) ?? refuse(`${open} does not exist.`)
      const path = relative(resolve(dir), full)
      if (isAbsolute(path) || path.split(sep)[0] === '..') refuse(`Put the version in its own folder in ${dir}, or give its URL.`)
      open = path.split(sep).join('/')
    }
    const old = test.versions.findIndex((v) => v.id === id)
    const entry = { id, name: requireText(o.name, '--name'), structure, open, scores: null }
    if (old >= 0) test.versions[old] = entry
    else test.versions.push(entry)
    save(dir, test)
    return `Version ${id} is recorded. Next: ${nextStep(test)}`
  },

  page([dir]) {
    const test = load(dir)
    if (test.versions.length < 2) refuse('Record at least 2 versions first.')
    const html = pageHtml(test)
    const hidden = test.versions.filter((v) => !isUrl(v.open) && !/\.html?$/i.test(v.open))
    if (test.versions.length - hidden.length < 2) refuse(`A browser can show only HTML files and URLs. Run these versions by hand: ${hidden.map((v) => `${v.id} (${v.open})`).join(', ')}`)
    writeFileSync(join(dir, 'index.html'), html)
    return `${resolve(dir, 'index.html')}${hidden.length ? `\nNot on the page: ${hidden.map((v) => v.id).join(', ')}` : ''}`
  },

  score([dir, id, file], o) {
    const test = load(dir)
    if (test.versions.length < 2) refuse('Record all the versions first. A version is scored next to the others.')
    if (test.pick) refuse('The user has picked already. The scores do not change after the pick.')
    const v = version(test, id)
    const by = requireText(o.by, '--by <name of the scorer>')
    const given = readJson(file ?? refuse('Name the file: score <dir> <A> <file.json>'))
    const ids = test.criteria.map((c) => c.id)
    const extra = Object.keys(given).filter((k) => !ids.includes(k))
    if (extra.length) refuse(`These are not criteria of this test: ${extra.join(', ')}. Use: ${ids.join(', ')}`)
    for (const c of ids) {
      if (!Number.isInteger(given[c]?.score) || given[c].score < 1 || given[c].score > 5) refuse(`"${c}" needs a score from 1 to 5.`)
      requireText(given[c].evidence, `"evidence" to "${c}": what you saw in version ${id}`)
    }
    Object.assign(v, { scores: given, scoredBy: by })
    save(dir, test)
    return `Version ${id} is scored. Next: ${nextStep(test)}`
  },

  table: ([dir]) => tableText(load(dir)),

  pick([dir], o) {
    const test = load(dir)
    tableText(test)
    const by = whoPicked(o.by)
    if (o.base !== 'none') version(test, o.base ?? refuse('Add --base <version>, or --base none.'))
    const mix = (o.mix ?? []).map((m) => {
      const [, from, part] = m.match(/^([A-Z]):\s*(\S.*)$/) ?? refuse(`Write each mix as "B: the header", not "${m}".`)
      if (version(test, from).id === o.base) refuse(`"${m}" is from the base. A mix comes from a different version.`)
      return { from, part }
    })
    test.pick = { base: o.base, mix, by, answer: requireText(o.answer, '--answer <words>') }
    test.build = null
    save(dir, test)
    return `Recorded. Next: ${nextStep(test)}`
  },

  build([dir], o) {
    const test = load(dir)
    if (!test.pick || test.pick.base === 'none') refuse(`There is no picked version to build. Next: ${nextStep(test)}`)
    const versions = requireText(o.versions, '--versions <A,B>').split(',').map((v) => version(test, v.trim()).id)
    if (!versions.includes(test.pick.base)) refuse(`The list must have the picked version ${test.pick.base}.`)
    test.build = { versions, by: whoPicked(o.by) }
    save(dir, test)
    return `Recorded. Next: ${nextStep(test)}`
  },

  status([dir]) {
    const test = load(dir)
    return [
      `Question (${test.kind}): ${test.question}`,
      ...(test.direction ? [`Direction: ${test.direction.text} (${test.direction.references.join(', ')})`] : []),
      ...(test.criteria ? [`Criteria: ${test.criteria.map((c) => `${c.id} x${c.weight}: ${c.what}`).join('; ')}`] : []),
      ...test.versions.map((v) => `Version ${v.id}: ${v.name}. ${v.structure}. ${isUrl(v.open) ? v.open : resolve(dir, v.open)}${v.scores ? ` (scored by ${v.scoredBy})` : ''}`),
      ...(test.pick ? [`Pick (${test.pick.by}): ${test.pick.base}${test.pick.mix.map((m) => ` + ${m.part} of ${m.from}`).join('')}. "${test.pick.answer}"`] : []),
      `Next: ${nextStep(test)}`,
    ].join('\n')
  },
}

const text = { type: 'string' }
const many = { type: 'string', multiple: true }
try {
  const { values, positionals: [name, ...rest] } = parseArgs({ allowPositionals: true, options: { kind: text, question: text, reference: many, direction: text, by: text, name: text, structure: text, open: text, base: text, mix: many, answer: text, versions: text } })
  const command = Object.hasOwn(commands, name ?? '') ? commands[name] : refuse(`Use one of these commands: ${Object.keys(commands).join(', ')}`)
  console.log(command(rest, values))
} catch (e) {
  if (!(e instanceof Refusal) && !e.code?.startsWith?.('ERR_PARSE_ARGS')) throw e
  console.error(`REFUSED: ${e.message}`)
  process.exitCode = 1
}

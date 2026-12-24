// Holds the state of a software-factory run and refuses a step that breaks a rule. Node 18+ and git, no packages.
//
//   settings                                  show the saved settings and their confirm code
//   settings save <file.json>                 check the settings, then save them
//   settings apply --confirm <code>           use the saved settings in the active run
//   guard show | guard install --answer <the user's words> | guard remove
//                                             the hook that checks each tool call during a run
//   start <run> --idea <text> --base <branch> --confirm <code>
//   status                                    the run, its tickets and the next step
//   topics <name> ... | none --answer <the user's words>
//                                             the crafts to research. If the factory decides: --evidence <reason>
//   model tools                               can this machine check a TLA+ model, and what does it download?
//   model check --by <writer>                 check model/spec.tla with TLC, also without the protection for each rule
//   plan <tickets.json>                       add tickets: [{ "id", "title", "kind": "feature"|"fix", "blockedBy": [] }]
//   approve plan|design|scenarios|finish|incomplete --answer <the user's words>
//   approve merge|retry <ticket> --answer <the user's words>
//                                             the setting "mode" says which of these the user decides
//   revise <ticket> --answer <the user's words>
//                                             the user wants a change before the merge: not a failed try
//   allow <ticket> <file or glob> --answer <the user's words>
//                                             let one ticket change a protected file or add a dependency
//   allow <ticket> workaround --answer <the user's words>
//                                             let one ticket hide a symptom, because its cause stays
//   agent check|research|prototype|verify|other <name>
//                                             open a place for one subagent, before you start it
//   agent done <name>                         the subagent returned: its place is free
//   control <ticket> --builder <name>         build the ticket a second time, without its craft rules
//   compare <ticket>  |  compare <ticket> --none <reason>
//                                             give the two builds the names A and B, in a random order, for the user
//   pick <ticket> A|B|tie|change --answer <the user's words> --evidence <what differs>
//                                             the user judges the two builds, and the next builders read why
//   ready                                     tickets that can start now
//   take <ticket> --builder <name>            make the worktree and branch for one try
//   built <ticket>                            the builder committed: lock that commit for the checks
//   test <ticket>                             run the project checks on it
//   check <ticket> --by <name> --kind accept,cause,craft,model,review (--pass | --fail <reason>) --evidence <text>
//   fail <ticket> --reason <text>             the builder could not finish: counts as a try
//   release <ticket> --reason <text>          the builder stopped for an outside cause: not a try
//   merge <ticket>                            merge into the run branch, and run the checks again
//   park <ticket> --reason <text>  |  unpark <ticket> --answer <the user's words>
//   stage model --result pass --by <checker> --evidence <text>
//   stage testCheck --result pass|skipped --evidence <text>
//                                             tests.md lists old tests that earn no place. The run deletes none
//   stage grilling|abTest|review|verify|selfImprove --result pass|fail|skipped --evidence <text> [--method skill|hand]
//   report                                    write report.md from summary.md and the recorded facts
//   gate                                      may the run be delivered?
//   finish --result <branch, PR link or merge commit>  |  abandon --answer <the user's words>
//
// Run it in the project, not in a ticket worktree. An error says what to do next.
import { spawnSync } from 'node:child_process'
import { createHash, randomInt } from 'node:crypto'
import { appendFileSync, closeSync, copyFileSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { checkerTools } from './checker.mjs'
import { checkModel, modelHash } from './model.mjs'
import { drawPlan } from './plan-map.mjs'
import { lookProblems, readBrief, readLook } from '../../craft-research/check.mjs'
import { hidingSigns, noteProblems, readNote } from '../../root-cause/check.mjs'
import { addedLines } from '../../comment-rules/check.mjs'
import { DEPENDENCY_CHOICES, diffProblems, globMatch, GUARD, isRunNote, MATCHER, sessionsDir, TEST_FILE } from './guard.mjs'
import { changeProblems, prProblems, prTemplate, readLivePr, samePr, textProblems, WRITING } from './writing.mjs'

const SWITCHES = { grilling: 'Grilling', research: 'Craft research', abTest: 'A/B test of design questions', model: 'Formal check of the design', review: 'Code review', verify: 'Verify and QA', testCheck: 'Check of the old tests near the change', selfImprove: 'Self-improve' }
const GRILLING_MODES = ['off', 'plain', 'docs']
const RESEARCH_MODES = ['off', 'gaps', 'all']
const MAX_TOPICS = 3
const DIAGRAMS = ['text', 'mermaid', 'excalidraw', 'drawio', 'off']
const IMPROVE_MODES = ['off', 'propose', 'ask', 'edit']
const MODES = ['autonomous', 'mixed', 'manual']
// The points where the user can decide. In "mixed", "approvals" names the ones that the user keeps.
const APPROVALS = { crafts: 'the crafts to research', design: 'the design', scenarios: 'the hidden scenarios', plan: 'the plan', retry: 'each new try after a failure', merge: 'each ticket before its merge', finish: 'the end' }
const stopsAt = (settings, point) => settings.mode === 'manual' || (settings.mode !== 'autonomous' && settings.approvals.includes(point))
const pointsOf = (settings) => Object.keys(APPROVALS).filter((p) => ({ crafts: isOn(settings, 'research'), design: isOn(settings, 'abTest'), scenarios: isOn(settings, 'verify') })[p] ?? true)
const KINDS = ['feature', 'fix']
const AGENT_KINDS = ['check', 'research', 'prototype', 'verify', 'other']
const PICKS = ['A', 'B', 'tie', 'change']
const MAX_AGENTS = 200
const ENDS = ['branch', 'pull-request', 'merged']
const NAME = /^[a-z0-9][a-z0-9-]{0,40}$/

class Refusal extends Error {}
const refuse = (message) => { throw new Refusal(message) }
const now = () => new Date().toISOString()
const isOn = (settings, name) => ![undefined, false, 'off'].includes(settings.stages[name])
const maxTries = (run) => run.settings.limits.triesPerTicket

// ---------- rules without files or git ----------

function settingsProblems(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return ['The settings must be one JSON object.']
  const problems = []
  const onlyKnown = (value, known, prefix = '') => {
    for (const key of Object.keys(value)) if (!known.includes(key)) problems.push(`"${prefix}${key}" is not a setting. Use: ${known.join(', ')}.`)
  }
  onlyKnown(s, ['mode', 'stages', 'approvals', 'end', 'subagents', 'limits', 'guard', 'writing', 'diagrams', 'watch', 'controlBuilds', 'checks', 'prepare'])
  const [stages, limits, guard] = ['stages', 'limits', 'guard'].map((k) => (s[k] && typeof s[k] === 'object' ? s[k] : {}))
  onlyKnown(stages, Object.keys(SWITCHES), 'stages.')
  onlyKnown(limits, ['triesPerTicket', 'maxTickets', 'maxAgents'], 'limits.')
  onlyKnown(guard, ['hook', 'protectedFiles', 'blockedCommands', 'newDependencies', 'workarounds'], 'guard.')
  for (const key of ['abTest', 'review', 'verify']) if (typeof stages[key] !== 'boolean') problems.push(`"stages.${key}" must be true or false.`)
  for (const [key, most] of [['triesPerTicket', 10], ['maxTickets', 100], ['maxAgents', MAX_AGENTS]]) if (!Number.isInteger(limits[key]) || limits[key] < 1 || limits[key] > most) problems.push(`"limits.${key}" must be a whole number from 1 to ${most}.`)
  // Settings from before these stages existed do not have them, and then they are off.
  for (const key of ['model', 'testCheck']) if (stages[key] !== undefined && typeof stages[key] !== 'boolean') problems.push(`"stages.${key}" must be true or false.`)
  if (s.watch !== undefined && typeof s.watch !== 'boolean') problems.push('"watch" must be true or false.')
  if (s.controlBuilds !== undefined && typeof s.controlBuilds !== 'boolean') problems.push('"controlBuilds" must be true or false.')
  if (s.controlBuilds && !['gaps', 'all'].includes(stages.research)) problems.push('"controlBuilds" compares a build with and without craft rules, so "stages.research" must be on.')
  if (typeof guard.hook !== 'boolean') problems.push('"guard.hook" must be true or false.')
  for (const key of ['protectedFiles', 'blockedCommands']) if (!Array.isArray(guard[key]) || guard[key].some((x) => typeof x !== 'string' || !x.trim())) problems.push(`"guard.${key}" must be a list of texts. Use [] for none.`)
  for (const key of ['newDependencies', 'workarounds']) if (!DEPENDENCY_CHOICES.includes(guard[key])) problems.push(`"guard.${key}" must be one of: ${DEPENDENCY_CHOICES.join(', ')}.`)
  if (!MODES.includes(s.mode)) problems.push(`"mode" must be one of: ${MODES.join(', ')}.`)
  // "autonomous" never waits for an answer, and "manual" never decides alone. So each must agree with the other settings.
  const against = { autonomous: ['ask', 'an autonomous run waits for nobody'], manual: ['allow', 'a manual run asks the user first'] }[s.mode]
  if (against) {
    for (const key of ['newDependencies', 'workarounds']) if (guard[key] === against[0]) problems.push(`"guard.${key}" cannot be "${against[0]}": ${against[1]}. Use another value, or the mode "mixed".`)
    if (stages.selfImprove === { autonomous: 'ask', manual: 'edit' }[s.mode]) problems.push(`"stages.selfImprove" cannot be "${stages.selfImprove}": ${against[1]}.`)
    if (s.approvals?.length) problems.push(`"approvals" is only for the mode "mixed". Remove it: "${s.mode}" sets all the points.`)
  }
  if (s.mode === 'autonomous' && s.controlBuilds) problems.push('"controlBuilds" needs the user, because only the user judges the two builds. Turn it off, or use the mode "mixed".')
  for (const [name, value, choices] of [['stages.grilling', stages.grilling, GRILLING_MODES], ['stages.research', stages.research, RESEARCH_MODES], ['writing', s.writing, WRITING], ['diagrams', s.diagrams, DIAGRAMS]]) if (!choices.includes(value)) problems.push(`"${name}" must be one of: ${choices.join(', ')}.`)
  if (!IMPROVE_MODES.includes(stages.selfImprove)) problems.push(`"stages.selfImprove" must be one of: ${IMPROVE_MODES.join(', ')}.`)
  if (s.mode === 'mixed' && (!Array.isArray(s.approvals) || s.approvals.some((a) => !Object.hasOwn(APPROVALS, a)))) problems.push(`"approvals" must be a list from: ${Object.keys(APPROVALS).join(', ')}. Use [] for none.`)
  if (!ENDS.includes(s.end)) problems.push(`"end" must be one of: ${ENDS.join(', ')}.`)
  if (!Array.isArray(s.checks) || !s.checks.length || s.checks.some((c) => typeof c !== 'string' || !c.trim())) problems.push('"checks" must list at least one command, for example ["npm test"]. Build with tests always runs.')
  if (s.prepare !== undefined && typeof s.prepare !== 'string') problems.push('"prepare" must be one command as text, for example "npm ci".')
  const counts = s.subagents ?? {}
  const needed = ['build', 'check', ...(['gaps', 'all'].includes(stages.research) ? ['research'] : []), ...(stages.abTest ? ['prototype'] : []), ...(stages.verify ? ['verify'] : []), ...(s.controlBuilds ? ['control'] : [])]
  for (const key of needed) if (!Number.isInteger(counts[key]) || counts[key] < 0 || counts[key] > 10) problems.push(`"subagents.${key}" must be a whole number from 0 to 10. 0 means that the main session does it.`)
  if (s.controlBuilds && counts.control === 0) problems.push('"subagents.control" must be 1 or more: the main session knows the craft rules, so it cannot make the control build.')
  if (counts.build === 0 && counts.check === 0) problems.push('"subagents.build" and "subagents.check" cannot both be 0: the builder would be the only checker. Set one of them to 1 or more.')
  return problems
}

const confirmCode = (settings) => createHash('sha256').update(JSON.stringify(settings)).digest('hex').slice(0, 6)

function planProblems(existing, added) {
  if (!Array.isArray(added) || !added.length) return ['The plan must be a list with at least one ticket.']
  const problems = []
  const all = [...existing, ...added]
  const byId = new Map()
  for (const t of all) {
    if (!NAME.test(t?.id ?? '')) problems.push(`"${t?.id}" is not a ticket id. Use small letters, digits and "-", for example "01-login".`)
    else if (byId.has(t.id)) problems.push(`Ticket "${t.id}" exists two times. Give each ticket its own id.`)
    else byId.set(t.id, t)
    if (typeof t?.title !== 'string' || !t.title.trim()) problems.push(`Ticket "${t?.id}" has no title.`)
    if (t?.id?.includes?.('--')) problems.push(`Ticket "${t.id}": do not use "--" in an id. The factory adds it to names of its own.`)
    if (!KINDS.includes(t?.kind)) problems.push(`Ticket "${t?.id}" needs "kind": "fix" if it corrects wrong behaviour, or "feature" if it adds or changes behaviour.`)
    if (!Array.isArray(t?.blockedBy)) problems.push(`Ticket "${t?.id}" needs "blockedBy". Use [] if nothing blocks it.`)
  }
  for (const t of byId.values()) for (const b of t.blockedBy ?? []) if (!byId.has(b)) problems.push(`Ticket "${t.id}" is blocked by "${b}", which does not exist. Add it, or remove the link.`)
  if (problems.length) return problems
  const seen = new Map()
  const walk = (id, path) => {
    if (seen.get(id) === 'done') return
    if (seen.get(id) === 'open') return void problems.push(`These tickets block each other: ${[...path.slice(path.indexOf(id)), id].join(' -> ')}. Remove one link.`)
    seen.set(id, 'open')
    for (const b of byId.get(id).blockedBy) walk(b, [...path, id])
    seen.set(id, 'done')
  }
  for (const id of byId.keys()) walk(id, [])
  return problems
}

function readyTickets(tickets) {
  const state = new Map(tickets.map((t) => [t.id, t.state]))
  return tickets.filter((t) => t.state === 'todo' && t.blockedBy.every((b) => state.get(b) === 'done'))
}

// Tickets that cannot start because a parked ticket is somewhere before them.
function stuckTickets(tickets) {
  const byId = new Map(tickets.map((t) => [t.id, t]))
  const blocked = (t) => t.blockedBy.some((b) => byId.get(b).state === 'parked' || blocked(byId.get(b)))
  return tickets.filter((t) => t.state === 'todo' && blocked(t))
}

// A bug, and each new try after a failure, needs a proven cause before its fix counts.
const needsCause = (t) => t.kind === 'fix' || t.failures.length > 0
const missingChecks = (run, t) => ['tests', 'accept', ...(needsCause(t) ? ['cause'] : []), ...(t.craft?.length ? ['craft'] : []), ...(t.model?.length ? ['model'] : []), ...(run.settings.stages.review ? ['review'] : []), ...(t.control ? ['compare'] : [])].filter((k) => (k === 'compare' ? !t.control.winner : !t.checks[k]))
// The user sees two exact commits. A new commit needs a new comparison.
const waitsForPick = (t) => t.state === 'built' && Boolean(t.control?.shown) && t.control.shown.commit === t.commit && !t.control.winner
const needsRetryApproval = (run, t) => t.state === 'todo' && stopsAt(run.settings, 'retry') && t.failures.length > (t.retryOk ?? 0)
const needsMergeApproval = (run, t) => t.state === 'built' && stopsAt(run.settings, 'merge') && t.mergeOk !== t.commit
const needsPlanApproval = (run, t) => stopsAt(run.settings, 'plan') && !(run.approvals.plan?.tickets ?? []).includes(t.id)

// ---------- places for subagents ----------

const sameName = (a, b) => a.toLowerCase() === b.toLowerCase()
const openAgents = (run, kind) => (run.agents ?? []).filter((a) => a.open && (!kind || a.kind === kind))

// Returns "new", or "known" for a subagent that ran already: a message continues it, so it does not count again.
function addAgent(run, kind, name) {
  const all = (run.agents ??= [])
  const known = all.find((a) => a.kind === kind && sameName(a.name, name))
  if (known?.open) refuse(`"${name}" has an open place already.`)
  if (known) { known.open = true; return 'known' }
  const most = run.settings.limits.maxAgents
  if (all.length >= most) refuse(`This run used all of its ${most} subagents. Ask the user for a higher limit. Then save the settings and run: settings apply. Or finish with what is done.`)
  const other = all.find((a) => sameName(a.name, name) && a.kind !== kind)
  if (other) refuse(`"${name}" is a subagent for "${other.kind}" in this run. Give this one a different name.`)
  all.push({ name, kind, open: true })
  return 'new'
}

function closeAgent(run, name) {
  for (const a of run.agents ?? []) if (name && sameName(a.name, name)) a.open = false
}

// A checker needs a place, so that nobody can check more than the settings allow. With 0 checkers, the main session checks.
function requireChecker(run, name) {
  if (run.settings.subagents.check > 0 && !(run.agents ?? []).some((a) => a.kind === 'check' && sameName(a.name, name))) refuse(`No checker has the name "${name}". Before you start one, run: agent check ${name}`)
}

function countTry(run, t, kind, by, reason) {
  closeAgent(run, t.builder)
  t.tries += 1
  t.failures.push({ try: t.tries, kind, by, reason, commit: t.commit })
  t.checks = {}
  t.builder = t.commit = null
  const most = maxTries(run)
  t.state = t.tries >= most ? 'parked' : 'todo'
  if (t.state === 'parked') t.reason = `${most} tries failed. Last: ${kind}: ${reason}`
  return t.state === 'parked'
    ? `${t.id}: try ${t.tries} of ${most} failed. The ticket is parked. Read its cause notes: if each try found a different cause, the design is probably wrong. Say so in summary.md. Continue with: ready`
    : needsRetryApproval(run, t) ? `${t.id}: try ${t.tries} of ${most} failed. Tell the user the reason, and ask how to continue: approve retry ${t.id} --answer <words>, or park ${t.id} --reason <text>`
    : `${t.id}: try ${t.tries} of ${most} failed. Give the reason to the next builder: take ${t.id} --builder <name>`
}

const STAGE_ROUNDS = 3
const failedStages = (run) => ['review', 'verify'].filter((n) => isOn(run.settings, n) && run.stages[n]?.result === 'fail')
const openStages = (run) => ['review', 'verify', 'testCheck', 'selfImprove'].filter((n) => isOn(run.settings, n) && !run.stages[n])

function modelStep(run) {
  const { model } = run
  const pass = 'a different agent compares the model with spec.md, then: stage model --result pass --by <checker> --evidence <each rule, and what it saw>'
  if (!model) return 'Write model/spec.tla, spec.cfg and rules.md from spec.md, then: model check --by <writer>. If the idea has no risky state: stage model --result skipped --evidence <reason>'
  if (model.broken.length) return `Correct the design in spec.md and then the model, because ${model.broken.join(', ')} breaks. Then: model check --by <writer>`
  if (model.idle.length) return `Correct the model, because ${model.idle.join(', ')} cannot break. Then: model check --by <writer>`
  return modelHash(modelDir(run)) === model.hash ? `Now ${pass}` : 'The model changed after its last check. Run: model check --by <writer>'
}

function nextStep(run) {
  const { settings, tickets, stages } = run
  const list = (ts) => ts.map((t) => t.id).join(', ')
  if (isOn(settings, 'grilling') && !stages.grilling) return `Grill the user${settings.stages.grilling === 'docs' ? ', write the terms and ADRs in the run worktree and commit them' : ''}. Write spec.md, then: stage grilling --result pass --evidence <path>`
  if (isOn(settings, 'research') && !stages.research) return !run.topics ? `Name the crafts that the result depends on${stopsAt(settings, 'crafts') ? ', and ask the user. Then: topics <name> ... --answer <words>, or: topics none --answer <words>' : '. You decide. Then: topics <name> ... --evidence <reason>, or: topics none --evidence <reason>'}` : run.topics.length ? `Write ${run.topics.map((n) => `craft/${n}.md`).join(', ')} as ../craft-research/SKILL.md says, then: stage research --result pass --evidence <text>` : 'stage research --result skipped --evidence <reason>'
  if (settings.stages.abTest && !stages.abTest) return 'Test the open design questions with ab-test, or skip it if there are none, then: stage abTest --result pass|skipped --evidence <pick or reason>'
  if (isOn(settings, 'model') && !stages.model) return modelStep(run)
  if (!tickets.length) return `Write ${settings.stages.verify ? `hidden/scenarios.md${stopsAt(settings, 'scenarios') && !run.approvals.scenarios ? ', show it to the user, approve scenarios --answer <words>,' : ''} and ` : ''}the ticket files, then: plan <tickets.json>`
  const open = tickets.filter((t) => ['todo', 'building', 'built'].includes(t.state))
  const waiting = open.filter((t) => needsPlanApproval(run, t))
  if (waiting.length) return `Show the user the plan (${list(waiting)}), then: approve plan --answer <words>`
  // These wait for the user, so the other tickets continue.
  const picks = tickets.filter(waitsForPick)
  const merges = tickets.filter((t) => !picks.includes(t) && needsMergeApproval(run, t) && !missingChecks(run, t).length)
  const retries = tickets.filter((t) => needsRetryApproval(run, t))
  const ask = [
    ...(picks.length ? [`Show the user A and B of ${list(picks)}. After their answer: pick <ticket> ${PICKS.join('|')} --answer <words> --evidence <what differs>. `] : []),
    ...(merges.length ? [`Show the user the result of ${list(merges)}. After their yes: approve merge <ticket> --answer <words>. For a change: revise <ticket> --answer <words>. `] : []),
    ...(retries.length ? [`Tell the user why ${list(retries)} failed, and ask how to continue. Then: approve retry <ticket> --answer <words>. `] : []),
  ].join('')
  const built = tickets.filter((t) => t.state === 'built' && !picks.includes(t) && !merges.includes(t))
  if (built.length) return ask + built.map((t) => (missingChecks(run, t).length ? `${t.id}: still needs ${missingChecks(run, t).join(', ')}` : `merge ${t.id}`)).join('; ')
  const ready = readyTickets(tickets).filter((t) => !retries.includes(t))
  const building = tickets.filter((t) => t.state === 'building')
  if (ready.length && building.length < Math.max(1, settings.subagents.build)) return `${ask}Start: ${list(ready)}`
  if (building.length) return `${ask}Wait for the builders of: ${list(building)}. If this session did not start them: release <ticket> --reason "the session stopped"`
  if (ask) return ask.trim()
  const stages_ = openStages(run)
  if (stages_.length) return `Do these stages, in this order: ${stages_.join(', ')}`
  const failed = failedStages(run).filter((n) => (stages[n].rounds ?? 1) < STAGE_ROUNDS)
  if (failed.length) {
    const head = git(root.path, 'rev-parse', run.branch).out
    const again = failed.filter((n) => stages[n].commit !== head)
    if (again.length) return `The run branch changed after ${again.join(' and ')} failed. Do ${again.length > 1 ? 'these stages' : 'this stage'} again, and record the result: stage ${again[0]} --result <pass|fail> --evidence <text>`
    return `${failed.join(' and ')} failed. Write a ticket of the kind "fix" for each problem, then: plan <file>. Do the stage again after the merge, at most ${STAGE_ROUNDS} rounds. If a ticket cannot fix it, say why in summary.md${settings.diagrams === 'off' ? '' : ', write map.md'}, then: report, ${settings.end === 'branch' ? '' : 'pr.md, '}gate`
  }
  return `Write summary.md${settings.diagrams === 'off' ? '' : ' and map.md'}, then: report, ${settings.end === 'branch' ? '' : 'pr.md, '}gate, deliver, finish`
}

// ---------- files and git ----------

function git(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true, maxBuffer: 256 * 1024 * 1024 })
  if (r.error) refuse('git did not start. Install git, or keep the run by hand (see "Without Node or git" in SKILL.md).')
  return { ok: r.status === 0, raw: r.stdout, out: r.stdout.trim(), err: (r.stderr || r.stdout).trim() }
}
const must = (cwd, ...args) => {
  const r = git(cwd, ...args)
  return r.ok ? r.out : refuse(`git ${args.join(' ')} failed: ${r.err}`)
}

function projectRoot() {
  const cwd = process.cwd().replaceAll('\\', '/')
  const inside = cwd.indexOf('/.factory/worktrees/')
  if (inside >= 0) refuse(`You are in a ticket worktree. Run this command in ${cwd.slice(0, inside)}`)
  const top = git(cwd, 'rev-parse', '--show-toplevel')
  return top.ok ? top.out : refuse('This folder is not in a git repository. Run: git init, then make one commit.')
}

const root = { get path() { return (this.cached ??= projectRoot()) } }
const at = (...parts) => join(root.path, '.factory', ...parts)
const runDir = (run, ...parts) => at('runs', run.id, ...parts)
const treeOf = (run, name) => at('worktrees', run.id, name)
const branchOf = (run, ticket) => (ticket ? `${run.branch}-${ticket.id}` : run.branch)

function readJson(path) {
  if (!existsSync(path)) refuse(`${path} does not exist.`)
  try {
    return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
  } catch (e) {
    return refuse(`${path} is not correct JSON: ${e.message}`)
  }
}

// Windows refuses to replace a file while another process reads it, so try again for up to one second
function replaceFile(from, to) {
  for (let left = 40; ; left--) {
    try {
      return renameSync(from, to)
    } catch (e) {
      if (!left || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25)
    }
  }
}

function writeJson(path, value) {
  const temporary = `${path}.${process.pid}.tmp`
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`)
  replaceFile(temporary, path)
}

function ignoreRuns() {
  mkdirSync(at('runs'), { recursive: true })
  if (!existsSync(at('.gitignore'))) writeFileSync(at('.gitignore'), 'runs/\nworktrees/\n')
}

function savedSettings() {
  if (!existsSync(at('settings.json'))) return null
  const s = readJson(at('settings.json'))
  const problems = settingsProblems(s)
  return problems.length ? refuse(`.factory/settings.json is not correct:\n- ${problems.join('\n- ')}`) : s
}

function activeRun() {
  if (!existsSync(at('runs'))) return null
  for (const d of readdirSync(at('runs'))) {
    const file = at('runs', d, 'run.json')
    if (!existsSync(file)) continue
    const run = readJson(file)
    if (!run.finished) return run
  }
  return null
}
const currentRun = () => activeRun() ?? refuse('There is no active run. Run: settings, then start.')
const ticketOf = (run, id) => run.tickets.find((t) => t.id === id) ?? refuse(`Ticket "${id}" does not exist. Tickets: ${run.tickets.map((t) => t.id).join(', ') || 'none'}.`)

const alive = (pid) => {
  try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' }
}

function withLock(name, wait, work) {
  const file = at('runs', `${name}.lock`)
  const end = Date.now() + wait
  for (;;) {
    try {
      const fd = openSync(file, 'wx')
      writeFileSync(fd, String(process.pid))
      closeSync(fd)
      break
    } catch (e) {
      // Windows reports EPERM for a moment while another process removes the file.
      if (e.code !== 'EEXIST' && e.code !== 'EPERM') throw e
      let owner = NaN
      try { owner = Number(readFileSync(file, 'utf8')) } catch {}
      if (owner && !alive(owner)) { rmSync(file, { force: true }); continue }
      if (Date.now() > end) refuse(`Another "${name}" command runs now. Wait for it, then try again. If nothing runs, delete ${file}`)
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)
    }
  }
  try { return work() } finally { rmSync(file, { force: true }) }
}

// Reads the run again inside the lock, so that two commands at the same time do not lose a change.
const change = (work) => currentRun() && withLock('state', 5000, () => {
  const run = currentRun()
  const message = work(run)
  run.log.push(`${now()} ${process.argv.slice(2).join(' ')}`.slice(0, 400))
  writeJson(runDir(run, 'run.json'), run)
  return message
})

function runCommands(cwd, commands, logFile) {
  mkdirSync(join(logFile, '..'), { recursive: true })
  const fd = openSync(logFile, 'w')
  try {
    for (const command of commands) {
      writeFileSync(fd, `$ ${command}\n`)
      const r = spawnSync(command, { cwd, shell: true, stdio: ['ignore', fd, fd], windowsHide: true })
      if (r.status !== 0) {
        const tail = readFileSync(logFile, 'utf8').trimEnd().split('\n').slice(-15).join('\n')
        return { ok: false, reason: `"${command}" ended with ${r.status ?? r.signal ?? r.error?.code}. Log: ${logFile}`, tail }
      }
    }
    return { ok: true }
  } finally { closeSync(fd) }
}
// The builder of a control build sees this name, so the name does not say what it is.
const controlName = (t) => `${t.id}--2`
// The picks of the user in all runs of this project. Each builder reads them.
const tasteFile = () => at('taste.md')
const tasteLine = () => (existsSync(tasteFile()) ? [`What the user picked before, and why: ${tasteFile()}`] : [])
const oneLine = (text) => text.replace(/\s*\n\s*/g, ' ')

function saveTaste(run, t, picked, answer, evidence) {
  if (!existsSync(tasteFile())) writeFileSync(tasteFile(), '# What the user picked\n\nEach entry is a choice between two versions that the user saw without labels. The words in quotes are theirs.\n')
  appendFileSync(tasteFile(), `\n## ${now().slice(0, 10)}: ${t.title}\n\n- **Result:** ${picked}\n- **The user said:** "${oneLine(answer)}"\n- **What differs:** ${oneLine(evidence)}\n`)
}

const projectChecks = (run) => [...(run.settings.prepare ? [run.settings.prepare] : []), ...run.settings.checks]

function addTree(run, name, branch, from) {
  const path = treeOf(run, name)
  if (existsSync(path)) return path
  must(root.path, 'worktree', 'prune')
  const exists = git(root.path, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`).ok
  must(root.path, 'worktree', 'add', ...(exists ? [path, branch] : ['-b', branch, path, from]))
  return path
}

const runTree = (run) => addTree(run, 'run', run.branch)

function dropTree(run, name) {
  const path = treeOf(run, name)
  if (!existsSync(path)) return ''
  const r = git(root.path, 'worktree', 'remove', path)
  return r.ok ? '' : `\nThe worktree ${path} stays, because git did not remove it: ${r.err}`
}

function sameCommit(run, t) {
  if (t.state !== 'built') refuse(`Ticket "${t.id}" is "${t.state}", not "built". ${t.state === 'building' ? `When the builder has committed, run: built ${t.id}` : `Run: status`}`)
  if (must(root.path, 'rev-parse', branchOf(run, t)) !== t.commit) refuse(`Branch ${branchOf(run, t)} changed after "built". Run: built ${t.id}, then do the checks again.`)
}

// ---------- writing ----------

// "block" refuses a text that breaks a writing rule. "warn" lets it through, and the report counts it.
function checkWriting(run, problems, how) {
  if (!problems.length || run.settings.writing === 'off') return ''
  const list = `- ${problems.slice(0, 15).join('\n- ')}${problems.length > 15 ? `\n- and ${problems.length - 15} more` : ''}`
  if (run.settings.writing === 'block') refuse(`The writing rules stop this:\n${list}\n${how}`)
  run.writingNotes.push(...problems.filter((p) => !run.writingNotes.includes(p)))
  return `\nWARNING: the writing rules find:\n${list}`
}

const runTextProblems = (run, ...names) => names.map((n) => [n, runDir(run, n)]).filter(([, path]) => existsSync(path)).flatMap(([name, path]) => textProblems(name, readFileSync(path, 'utf8')))

const AMEND = 'The builder corrects the text and commits. For a message: git commit --amend, or git reset --soft to the start of the ticket and one new commit. This is not a failed try.'
const ticketWriting = (run, t, commit) => changeProblems((...args) => must(root.path, ...args), run.branch, commit, (path) => t.allowed.some((g) => globMatch(g, path)))

// A pull request exists only if the run ends beyond a local branch, and there is a remote.
const needsPr = (run) => run.settings.end !== 'branch' && git(root.path, 'remote').out !== ''

function pullRequestProblems(run) {
  const file = runDir(run, 'pr.md')
  if (!existsSync(file)) return [`Write ${file}. SKILL.md, step 7, says what goes in it.`]
  if (run.settings.writing === 'off') return []
  const notDone = run.tickets.filter((t) => t.state !== 'done').map((t) => t.id)
  return prProblems(readFileSync(file, 'utf8'), { template: prTemplate(runTree(run)), notDone })
}

// ---------- causes ----------

const causeFile = (run, t) => runDir(run, 'evidence', `cause-${t.id}-try${t.failures.length + 1}.md`)
const diffOf = (from, to, ...paths) => must(root.path, '-c', 'core.quotePath=false', 'diff', '--no-ext-diff', '--no-color', '--no-renames', '--src-prefix=a/', '--dst-prefix=b/', '-U0', from, to, ...paths)
const testFiles = (from, to) => must(root.path, 'diff', '--no-renames', '--name-only', '--diff-filter=AM', '-z', from, to).split('\0').filter((f) => TEST_FILE.test(f))

// Refuses a fix with no proven cause, a hidden workaround, and a bug with no test. Returns the facts for the checker.
function checkCause(run, t, commit) {
  const from = must(root.path, 'merge-base', run.branch, commit)
  const signs = hidingSigns(addedLines(diffOf(from, commit)))
  const seen = signs.map((s) => `${s.path}:${s.line} adds ${s.what}`)
  if (!needsCause(t)) return { cause: null, signs: seen }
  const file = causeFile(run, t)
  const why = t.failures.length ? `its last try failed: ${t.failures.at(-1).reason}` : 'it is a bug'
  const how = 'The builder writes it, as root-cause/references/cause-note.md says. This is not a failed try.'
  if (!existsSync(file)) refuse(`Ticket "${t.id}" needs a cause note, because ${why}\nWrite ${file}. ${how}`)
  const text = readFileSync(file, 'utf8')
  const note = readNote(text)
  const problems = noteProblems(text, signs)
  const exists = (rev) => git(root.path, 'cat-file', '-e', `${rev}:${note.place.path}`).ok
  if (note.place && !exists(from) && !exists(commit)) problems.push(`"Cause" names ${note.place.path}, which is not in the project. Use the path from the project folder`)
  const tests = testFiles(from, commit)
  if (t.kind === 'fix' && !note.noTest && !tests.some((f) => note.fields.Test?.includes(f))) problems.push('"Test" must name a test file that this ticket adds or changes. If no test can catch the bug, write "none:" and the reason')
  if (problems.length) refuse(`The cause note of "${t.id}" is not complete:\n- ${problems.join('\n- ')}\nCorrect ${file}. ${how}`)
  if (note.workaround && run.settings.guard.workarounds !== 'allow' && !t.allowed.includes('workaround')) {
    refuse(`Ticket "${t.id}" is a workaround: ${note.fields.Fix}\n${run.settings.guard.workarounds === 'block' ? 'The settings do not allow one. Fix the cause, or park the ticket.' : `Fix the cause. If that is not possible, ask the user, then run: allow ${t.id} workaround --answer <words>. If the user is away, park the ticket.`}`)
  }
  return { cause: { file, text: note.fields.Cause, damage: /^none:/i.test(note.fields.Damage) ? null : note.fields.Damage, workaround: note.workaround ? note.fields.Fix : null, noTest: t.kind === 'fix' && note.noTest ? note.fields.Test : null }, signs: seen }
}

const lookFile = (run, t) => runDir(run, 'evidence', `look-${t.id}.md`)

// The builder of a ticket with craft rules must look at its whole result one time, and make the weakest part better.
function checkLook(run, t) {
  if (!t.craft?.length) return null
  const file = lookFile(run, t)
  const how = 'The builder writes it, as "Look note" in craft-research/references/brief.md says. This is not a failed try.'
  if (!existsSync(file)) refuse(`Ticket "${t.id}" names craft rules, so it needs a look note.\nWrite ${file}. ${how}`)
  const text = readFileSync(file, 'utf8')
  const problems = lookProblems(text, runDir(run, 'evidence'))
  if (problems.length) refuse(`The look note of "${t.id}" is not complete:\n- ${problems.join('\n- ')}\nCorrect ${file}. ${how}`)
  const { Weakest: weakest, Changed: changed } = readLook(text)
  return { weakest, changed }
}

// Runs the project checks on the old code with only the new tests. They must fail there, or they do not catch the bug.
function testsCatchBug(run, t, logFile) {
  const from = must(root.path, 'merge-base', run.branch, t.commit)
  const name = `${t.id}-before`
  const path = treeOf(run, name)
  const remove = () => { if (existsSync(path)) git(root.path, 'worktree', 'remove', '--force', path) }
  remove()
  must(root.path, 'worktree', 'prune')
  must(root.path, 'worktree', 'add', '--detach', path, from)
  try {
    must(path, 'checkout', t.commit, '--', ...testFiles(from, t.commit).map((f) => `:(literal)${f}`))
    const { prepare, checks } = run.settings
    if (prepare) {
      const ready = runCommands(path, [prepare], logFile)
      if (!ready.ok) refuse(`The old code of "${t.id}" could not be prepared: ${ready.reason}`)
    }
    return !runCommands(path, checks, logFile).ok
  } finally { remove() }
}

// ---------- crafts ----------

const CRAFT_CHECK = fileURLToPath(new URL('../../craft-research/check.mjs', import.meta.url))
const briefFile = (run, topic) => runDir(run, 'craft', `${topic}.md`)

function requireBriefs(run) {
  const files = run.topics.map((n) => briefFile(run, n))
  const missing = files.filter((f) => !existsSync(f))
  if (missing.length) refuse(`Write ${missing.join(', ')} first, as craft-research/references/brief.md says.`)
  const r = spawnSync(process.execPath, [CRAFT_CHECK, ...files, '--links'], { encoding: 'utf8', windowsHide: true })
  if (r.status !== 0) refuse(`A craft brief is not correct:\n${(r.stdout || r.stderr).trim()}\nThe agent that wrote it corrects it.`)
}

// "**Craft rules:** charts-1, charts-3", or "**Craft rules:** none: <reason>".
const craftLine = (run, name, text) => ruleLine('Craft rules', run.craft.map((r) => r.id), name, text)
// "**Model rules:** OneCharge", or "**Model rules:** none: <reason>".
const modelLine = (run, name, text) => ruleLine('Model rules', modelRules(run).map((r) => r.name), name, text)

function ruleLine(title, known, name, text) {
  const line = text.match(new RegExp(`^\\*\\*${title}:\\*\\*[ \\t]*(.*)$`, 'm'))?.[1].trim()
  if (!line) return { ids: [], problem: `${name} has no line "**${title}:**". Name the rules that this ticket must meet, or write "none:" and the reason. Rules: ${known.join(', ')}` }
  if (/^none:\s*\S/i.test(line)) return { ids: [] }
  const ids = [...new Set(line.split(/[\s,]+/).map((x) => x.replace(/[`.]/g, '')).filter(Boolean))]
  const wrong = ids.filter((id) => !known.includes(id))
  return { ids, problem: wrong.length ? `${name} names ${title.toLowerCase()} that do not exist: ${wrong.join(', ')}. Rules: ${known.join(', ')}` : null }
}

// ---------- feature map ----------

// The features that the verify-<app> skills of the project know. A map gives the source files and the commit of the last check.
function featureMap(run) {
  const items = new Map()
  const paths = []
  for (const skills of [join(runTree(run), '.claude', 'skills'), join(root.path, '.claude', 'skills')]) {
    for (const name of paths.length || !existsSync(skills) ? [] : readdirSync(skills).filter((d) => d.startsWith('verify-'))) {
      const features = join(skills, name, 'features')
      const inventory = join(skills, name, 'map', 'inventory.md')
      if (existsSync(features)) {
        const found = readdirSync(features).filter((f) => f.endsWith('.md') && f !== 'README.md')
        for (const f of found) items.set(f.slice(0, -3), { files: [], checked: null })
        if (found.length) paths.push(features)
      }
      if (!existsSync(inventory)) continue
      paths.push(join(skills, name, 'map'))
      for (const row of readFileSync(inventory, 'utf8').split(/\r?\n/)) {
        const cells = row.split(/(?<!\\)\|/).map((c) => c.trim())
        const id = cells[1]?.match(/^`([\w-]+)`$/)?.[1]
        if (id && cells.length >= 9) items.set(id, { files: [...cells[5].matchAll(/`([^`]+?)(?::\d+)?`/g)].map((m) => m[1]), checked: cells[7].replaceAll('`', '') })
      }
    }
  }
  return { items, paths }
}

// "**Could break:** checkout, refund", or "**Could break:** none: <reason>".
function breakLine(name, text, map) {
  const line = text.match(/^\*\*Could break:\*\*[ \t]*(.*)$/m)?.[1].trim()
  const where = `Look in ${map.paths.join(' and ')}`
  if (!line) return { ids: [], problem: `${name} has no line "**Could break:**". Name the features that this ticket can break, or write "none:" and the reason. ${where}` }
  if (/^none:\s*\S/i.test(line)) return { ids: [] }
  const ids = [...new Set(line.split(/[\s,]+/).map((x) => x.replace(/[`.]/g, '')).filter(Boolean))]
  const wrong = ids.filter((id) => !map.items.has(id))
  return { ids, problem: wrong.length ? `${name} names features that the map does not have: ${wrong.join(', ')}. ${where}` : null }
}

// A row is old if its files changed after its last check. A row with no commit cannot say.
function isOldRow(run, { files, checked }) {
  if (!checked) return false
  if (!/^[0-9a-f]{7,40}$/.test(checked)) return true
  const r = git(root.path, 'diff', '--name-only', checked, run.branch, '--', ...files.map((f) => `:(literal)${f}`))
  return !r.ok || (files.length > 0 && r.out !== '')
}

// ---------- model ----------

const modelDir = (run) => runDir(run, 'model')
// The rules that the design keeps, and that the code must keep too.
const modelRules = (run) => (run.stages.model?.result === 'pass' ? run.model.passed.rules : [])
const unownedRules = (run, owned) => modelRules(run).filter((r) => !owned.includes(r.name)).map((r) => r.name)
const names = (text, name) => new RegExp(`(^|[^\\w-])${name}(?![\\w-])`).test(text)

// Each rule of the model needs a test that has its name, so that a person can find the test of a rule.
function requireModelTests(run, t, commit) {
  if (!t.model?.length) return
  const from = must(root.path, 'merge-base', run.branch, commit)
  const tests = testFiles(from, commit).map((f) => must(root.path, 'show', `${commit}:${f}`))
  const missing = t.model.filter((name) => !tests.some((text) => new RegExp(`(?<![A-Za-z0-9])${name}(?![A-Za-z0-9])`).test(text)))
  if (missing.length) refuse(`Ticket "${t.id}" has no test for these rules of the model: ${missing.join(', ')}. The builder adds a test that tries to break the rule, with the name of the rule in its title. This is not a failed try.`)
}

function acceptModel(run, o, evidence) {
  const { model } = run
  if (!model) refuse('The model has no check. Run first: model check --by <writer>')
  if (model.hash !== modelHash(modelDir(run))) refuse('The model changed after its last check. Run: model check --by <writer>')
  if (model.broken.length || model.idle.length) refuse(modelStep(run))
  const by = requireText(o.by, '--by <the agent that compared the model with spec.md>')
  if (sameName(by, model.by)) refuse(`"${by}" wrote the model, so "${by}" cannot check it. Use a different agent.`)
  requireChecker(run, by)
  const silent = model.rules.filter((r) => !names(evidence, r.name)).map((r) => r.name)
  if (silent.length) refuse(`The evidence says nothing about ${silent.join(', ')}. For each rule, write its name and what the checker saw.`)
  const lost = [...new Set(run.tickets.flatMap((t) => t.model ?? []))].filter((n) => !model.rules.some((r) => r.name === n))
  if (lost.length) refuse(`Tickets of this run must keep ${lost.join(', ')}, but the model does not have it now. Put the rule back.`)
  closeAgent(run, by)
  model.passed = { hash: model.hash, rules: model.rules, left: model.left, out: model.out, by }
}

const modelLines = (run, t) => (t.model?.length ? [`Rules that the code must keep, each with a test that has its name. The design is in ${modelDir(run)}:`, ...modelRules(run).filter((r) => t.model.includes(r.name)).map((r) => `  ${r.name}: ${r.text}`)] : [])

function modelReport(run) {
  const { model, tickets } = run
  if (!model) return []
  const users = (name) => tickets.filter((t) => t.model?.includes(name)).map((t) => `${t.id}: ${t.checks.model ? `pass (${t.checks.model.by})` : 'not checked'}`).join(', ')
  return ['## Formal check of the design', '',
    `- TLC checked the model ${model.checks.length} times. ${model.checks.some((c) => c.broken.length) ? `It found these broken rules before any code: ${[...new Set(model.checks.flatMap((c) => c.broken))].join(', ')}.` : 'It found no broken rule.'}`,
    ...(modelRules(run).length ? modelRules(run).map((r) => `- **${r.name}**: ${r.text} In the code: ${users(r.name) || '**no ticket**'}`) : ['- **The design did not pass this check**, so no ticket had to keep its rules.']),
    `- The check cannot see: ${oneLine(model.passed?.left ?? model.left)}`,
    `- Files: ${model.passed?.out ?? model.out}`, '']
}

const unusedRules = (run) => run.craft.filter((r) => !run.tickets.some((t) => t.craft?.includes(r.id)))

// ---------- guard ----------

// The same rules as the hook, on what the ticket really changed.
function guardProblems(run, t, commit) {
  const base = must(root.path, 'merge-base', run.branch, commit)
  return diffProblems((...args) => must(root.path, ...args), run.settings, base, commit, t.allowed)
}

function refuseGuardProblems(run, t, commit) {
  const problems = guardProblems(run, t, commit)
  if (problems.length) refuse(`Ticket "${t.id}" changes something that needs the user:\n- ${problems.map((p) => p.what).join('\n- ')}\nIf the ticket does not need it, the builder removes it. If it does, ask the user, then run: allow ${t.id} <file> --answer <words>. If the user is away, park the ticket.`)
}

// Code reaches the run branch only through "merge". Notes and project skills can be committed directly.
function directChanges(run) {
  const merged = run.tickets.filter((t) => t.state === 'done').map((t) => t.commit)
  const commits = must(root.path, 'rev-list', '--first-parent', '--parents', `${run.baseCommit}..${run.branch}`).split('\n').filter(Boolean).map((l) => l.split(' '))
  return commits.filter(([, , second]) => !second || !merged.includes(second)).flatMap(([commit, first]) => changedFiles(first, commit).filter((f) => !isRunNote(run.settings, f)).map((f) => `${f} (${commit.slice(0, 8)})`))
}
const changedFiles = (from, to) => must(root.path, 'diff', '--no-renames', '--name-only', '-z', from, to).split('\0').filter(Boolean)

const claudeSettings = () => join(root.path, '.claude', 'settings.local.json')
const guardEntry = () => ({ matcher: MATCHER, hooks: [{ type: 'command', command: 'node', args: [GUARD, root.path], timeout: 20, onFailure: 'block' }] })
const isGuard = (group) => group?.hooks?.some((h) => h.args?.some((a) => /software-factory[\\/](scripts[\\/])?guard\.mjs$/.test(a)))

// A shell command can change the user's checkout in a way that no rule can read. This finds the result.
function checkoutState() {
  const listed = git(root.path, 'status', '--porcelain', '-uall', '-z', '--no-renames').raw.split('\0').filter(Boolean).map((l) => l.slice(3))
  const files = listed.filter((f) => !/^\.factory\/|^\.claude\/settings\.local\.json$/.test(f))
  const stamp = (f) => { try { return createHash('sha256').update(readFileSync(join(root.path, f))).digest('hex').slice(0, 16) } catch { return 'gone' } }
  return Object.fromEntries([['HEAD', must(root.path, 'rev-parse', 'HEAD')], ...files.map((f) => [f, stamp(f)])])
}

// The user can work in the checkout too, so a change does not stop the run. The report names it.
function checkoutWarning(run) {
  const state = checkoutState()
  const changed = [...new Set([...Object.keys(state), ...Object.keys(run.checkout)])].filter((f) => state[f] !== run.checkout[f])
  run.checkout = state
  if (!changed.length) return ''
  run.checkoutChanges.push(...changed)
  return `\nWARNING: the user's checkout changed: ${changed.slice(0, 8).join(', ')}. If an agent did it, tell the user, and do not undo it yourself.`
}

function setGuard(install) {
  const file = claudeSettings()
  if (!install && !existsSync(file)) return
  const value = existsSync(file) ? readJson(file) : {}
  const others = (value.hooks?.PreToolUse ?? []).filter((g) => !isGuard(g))
  if (!install && others.length === (value.hooks?.PreToolUse ?? []).length) return
  value.hooks = { ...value.hooks, PreToolUse: install ? [...others, guardEntry()] : others }
  if (!value.hooks.PreToolUse.length) delete value.hooks.PreToolUse
  if (!Object.keys(value.hooks).length) delete value.hooks
  if (!Object.keys(value).length) return rmSync(file)
  mkdirSync(join(file, '..'), { recursive: true })
  writeJson(file, value)
}

// The hook leaves a mark before each command of this script. No new mark means that Claude Code does not run it.
function requireGuard(settings) {
  if (!settings.guard.hook) return
  const marks = existsSync(sessionsDir(root.path)) ? readdirSync(sessionsDir(root.path)).map((f) => statSync(join(sessionsDir(root.path), f)).mtimeMs) : []
  if (Math.max(0, ...marks) > Date.now() - 10 * 60_000) return
  refuse(existsSync(claudeSettings()) && readJson(claudeSettings()).hooks?.PreToolUse?.some(isGuard)
    ? 'The guard hook is installed, but it did not run. Ask the user to look at /hooks, or to start Claude Code again and use /software-factory resume.'
    : "The settings say that the guard hook is on, but it is not installed. Show the user: guard show. After their yes: guard install --answer <words>. If they say no, save the settings with \"hook\": false.")
}

// ---------- commands ----------

// Who decides at each point that these settings have.
function decides(s) {
  const [user, factory] = [true, false].map((x) => pointsOf(s).filter((p) => stopsAt(s, p) === x).map((p) => APPROVALS[p]))
  return [`You decide: ${[...user, ...(s.controlBuilds ? ['which of two builds is better'] : [])].join(', ') || 'nothing after the setup and the grilling'}`, `The factory decides alone: ${factory.join(', ') || 'nothing'}`]
}

const label = (s) => [
  `Mode: ${s.mode}`,
  ...decides(s),
  ...Object.entries(SWITCHES).map(([k, name]) => `${name}: ${typeof s.stages[k] === 'string' ? s.stages[k] : s.stages[k] ? 'on' : 'off'}`),
  `Ends at: ${s.end}`,
  `Subagents: ${Object.entries(s.subagents).map(([k, v]) => `${k} ${v}`).join(', ')}`,
  `Limits: ${s.limits.triesPerTicket} tries for each ticket, ${s.limits.maxTickets} tickets, ${s.limits.maxAgents} subagents in total`,
  `Control builds (a second build without craft rules): ${s.controlBuilds ? 'on' : 'off'}`,
  `Guard hook on each tool call: ${s.guard.hook ? 'on' : 'off (only the check before each merge. Without the ask-first hook, NOTHING blocks a force-push or a skipped git hook)'}`,
  `Protected files: ${s.guard.protectedFiles.join(', ') || 'only the fixed ones'}`,
  `Blocked commands: ${s.guard.blockedCommands.join(' ; ') || 'only the fixed ones'}`,
  `New dependencies: ${s.guard.newDependencies}`,
  `Writing rules (STE, comments, commits, pull request): ${s.writing}`,
  `Diagrams: ${s.diagrams}`,
  `Watch the agents live in the browser: ${s.watch ? 'on' : 'off'}`,
  `A fix that only hides a symptom: ${s.guard.workarounds}`,
  `Checks: ${s.checks.join(' ; ')}`,
  `Prepare a worktree with: ${s.prepare || 'nothing'}`,
].join('\n')

const WATCH = fileURLToPath(new URL('../../visualize-work/work.mjs', import.meta.url))

// After the start, the guard lets nobody write the world into the user's checkout.
function requireWorld(settings) {
  if (!settings.watch) return
  if (!existsSync(WATCH)) refuse(`"watch" is on, but the visualize-work skill is not installed: there is no ${WATCH}. Install it, or ask the user to set "watch" to false.`)
  if (!existsSync(join(root.path, '.visualize-work', 'world.json'))) refuse('"watch" is on, but this project has no world yet. Follow visualize-work/SKILL.md, steps 1 to 4, and then start again.')
}

function requireText(value, flag) {
  return value?.trim() ? value.trim() : refuse(`Add ${flag} with text.`)
}

function deliveryProblems(run) {
  const { settings, tickets, stages, approvals } = run
  const problems = []
  const unfinished = tickets.filter((t) => ['building', 'built'].includes(t.state) || (t.state === 'todo' && !stuckTickets(tickets).includes(t)))
  if (!tickets.length) problems.push('There is no plan. Run: plan <tickets.json>')
  if (unfinished.length) problems.push(`These tickets are not finished: ${unfinished.map((t) => t.id).join(', ')}. Run: status`)
  for (const n of openStages(run)) problems.push(`Stage ${n} is on, but has no result. Do it, then run: stage ${n} --result <pass|fail|skipped> --evidence <text>`)
  if (stages.model?.result === 'pass') {
    if (run.model.passed.hash !== modelHash(modelDir(run))) problems.push('The model changed after its stage passed. Run: model check --by <writer>, and then stage model again.')
    const unowned = unownedRules(run, tickets.flatMap((t) => t.model ?? []))
    if (unowned.length) problems.push(`No ticket keeps these rules of the model: ${unowned.join(', ')}. Plan a ticket for them.`)
  }
  const head = git(root.path, 'rev-parse', run.branch).out
  if (stages.verify?.result === 'pass' && stages.verify.commit !== head && changedFiles(stages.verify.commit, head).some((f) => !isRunNote(settings, f))) problems.push('The run branch changed after verify. Verify the change, then run: stage verify again.')
  const lost = tickets.filter((t) => t.state === 'done' && !git(root.path, 'merge-base', '--is-ancestor', t.commit, run.branch).ok)
  if (lost.length) problems.push(`These tickets are "done", but their commits are not in the run branch: ${lost.map((t) => `${t.id} (${t.commit.slice(0, 8)})`).join(', ')}. In the run worktree, merge that commit and run the checks.`)
  const direct = lost.length ? [] : directChanges(run)
  if (direct.length) problems.push(`These files reached the run branch without a ticket and its checks: ${direct.slice(0, 8).join(', ')}. Undo those commits with git revert, and make a ticket.`)
  const incomplete = tickets.some((t) => t.state !== 'done') || Object.values(stages).some((s) => s.result === 'fail')
  if (!tickets.some((t) => t.state === 'done') && settings.end !== 'branch') problems.push('No ticket is done, so there is nothing to deliver. Tell the user, then run: abandon')
  if (settings.end === 'merged' && incomplete && !approvals.incomplete) problems.push('A ticket is not done or a stage failed. Do not merge. Ask the user, then run: approve incomplete --answer <words>')
  if (stopsAt(settings, 'finish') && !approvals.finish) problems.push('The user wants to approve the end. Show the report, then run: approve finish --answer <words>')
  if (approvals.finish && approvals.finish.commit !== head) problems.push('The run branch changed after the user approved the end. Show the new report, then run: approve finish again.')
  if (!existsSync(runDir(run, 'report.md'))) problems.push('There is no report. Write summary.md, then run: report')
  if (needsPr(run) && (settings.writing === 'block' || !existsSync(runDir(run, 'pr.md')))) problems.push(...pullRequestProblems(run))
  return problems
}

function reportText(run) {
  const { settings, tickets, stages } = run
  const off = Object.keys(SWITCHES).filter((k) => !isOn(settings, k))
  const row = (...cells) => `| ${cells.map((c) => String(c ?? '').replaceAll('|', '\\|').replace(/\s*\n\s*/g, ' ')).join(' | ')} |`
  const pass = (t, k) => (t.checks[k] ? `pass (${t.checks[k].by})` : k === 'review' && !settings.stages.review ? 'OFF' : '-')
  const failures = tickets.flatMap((t) => t.failures.map((f) => `- ${t.id}, try ${f.try}, ${f.kind} (${f.by}): ${f.reason}`))
  const left = tickets.filter((t) => t.state !== 'done')
  const denials = existsSync(runDir(run, 'guard.log')) ? readFileSync(runDir(run, 'guard.log'), 'utf8').trim().split('\n') : []
  return [
    `# Factory report: ${run.idea}`, '',
    `Run \`${run.id}\`. Branch \`${run.branch}\`, from \`${run.base}\` at \`${run.baseCommit.slice(0, 8)}\`. Result: ${run.finished?.result ?? 'not delivered yet'}.`, '',
    ...(off.length ? ['## Switched off: these did not run', '', ...off.map((k) => `- **${SWITCHES[k]}**`), ''] : []),
    readFileSync(runDir(run, 'summary.md'), 'utf8').trim(), '',
    '## Who decided', '', `- Mode: **${settings.mode}**`, ...decides(settings).map((l) => `- ${l}`), ...(run.choices ?? []).map((c) => `- The factory chose ${c}`), '',
    ...(existsSync(runDir(run, 'map.md')) ? ['## Map of what was built', '', readFileSync(runDir(run, 'map.md'), 'utf8').trim(), ''] : []),
    ...(settings.diagrams === 'off' ? [] : ['## Map of the tickets', '', drawPlan(tickets, settings.diagrams), '']),
    '## Tickets', '', row('Ticket', 'State', 'Failed tries', 'Tests', 'Acceptance', 'Review'), row('---', '---', '---', '---', '---', '---'),
    ...tickets.map((t) => row(`${t.id}: ${t.title}`, t.state, t.tries, pass(t, 'tests'), pass(t, 'accept'), pass(t, 'review'))), '',
    ...(left.length ? ['## Not done', '', ...left.map((t) => `- **${t.id}**: ${t.reason ?? `waits for ${t.blockedBy.join(', ')}`}`), ''] : []),
    ...(tickets.some((t) => t.untested) ? ['## Tickets with no new test', '', ...tickets.filter((t) => t.untested).map((t) => `- **${t.id}**: ${t.checks.accept ? t.checks.accept.evidence : 'not checked'}`), ''] : []),
    ...(tickets.some((t) => t.cause) ? ['## Causes', '', ...tickets.filter((t) => t.cause).map((t) => `- **${t.id}**: ${t.cause.text.replace(/\s*\n\s*/g, ' ')}${t.cause.workaround ? ` **WORKAROUND, the cause stays:** ${t.cause.workaround.replace(/\s*\n\s*/g, ' ')}` : ''}${t.cause.damage ? ` **Already damaged:** ${t.cause.damage.replace(/\s*\n\s*/g, ' ')}` : ''}${t.cause.noTest ? ` **No test catches it:** ${t.cause.noTest}` : ''}`), ''] : []),
    ...(run.craft?.length ? ['## Craft rules', '', ...run.craft.map((r) => {
      const users = tickets.filter((t) => t.craft?.includes(r.id)).map((t) => `${t.id}: ${t.checks.craft ? `pass (${t.checks.craft.by})` : 'not checked'}`)
      return `- **${r.id}**: ${r.rule} ${users.length ? users.join(', ') : '**No ticket used it.**'}`
    }), ''] : []),
    ...modelReport(run),
    ...(tickets.some((t) => t.breaks?.length) ? ['## Old features that a ticket could break', '', ...tickets.filter((t) => t.breaks?.length).map((t) => `- **${t.id}**: ${t.breaks.join(', ')}: ${t.checks.accept ? `still work (${t.checks.accept.by})` : 'not checked'}`), ''] : []),
    ...(tickets.some((t) => t.look) ? ['## What the builders saw in their results', '', ...tickets.filter((t) => t.look).map((t) => `- **${t.id}**: weakest: ${t.look.weakest.replace(/\s*\n\s*/g, ' ')} Changed: ${t.look.changed.replace(/\s*\n\s*/g, ' ')}`), ''] : []),
    ...(tickets.some((t) => t.control) ? ['## Control builds', '', ...tickets.filter((t) => t.control).map((t) => `- **${t.id}**: ${{ brief: 'you picked the build with craft rules', control: '**you picked the build without craft rules**', tie: 'you saw no clear difference, so the build with craft rules stays' }[t.control.winner] ?? '**you did not compare the builds**'}. ${(t.control.picks ?? []).map((x) => `You said: "${oneLine(x.answer)}" `).join('')}${t.control.evidence ?? ''}${t.control.commit ? ` Branch \`${run.branch}-${controlName(t)}\`.` : ''}`), ''] : []),
    ...(failures.length ? ['## Failed tries', '', ...failures, ''] : []),
    ...(stages.testCheck?.result === 'pass' ? ['## Old tests near the change', '', 'This run deleted none of them. You decide.', '', readFileSync(runDir(run, 'tests.md'), 'utf8').replace(/^# .*\n+/, '').trim(), ''] : []),
    '## Stages', '', ...(Object.keys(stages).length ? Object.entries(stages).map(([k, s]) => `- ${SWITCHES[k]}: **${s.result}**${s.method === 'hand' ? ', **by hand**: there was no `verify-<app>` skill, so this proof is weaker' : ''}. ${s.evidence}`) : ['- None recorded.']), '',
    '## Subagents', '', `- ${(run.agents ?? []).length} of at most ${settings.limits.maxAgents}: ${['build', 'control', ...AGENT_KINDS].map((k) => [k, (run.agents ?? []).filter((a) => a.kind === k).length]).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}.`, '',
    '## Guard', '',
    `- Hook on each tool call: **${settings.guard.hook ? 'on' : 'off'}**. Check of each ticket before its merge: **on**.`,
    `- New dependencies: ${settings.guard.newDependencies}.`,
    ...run.exceptions.map((e) => `- You allowed \`${e.path}\` in ${e.ticket}: "${e.answer}"`),
    ...(run.checkoutChanges.length ? [`- **Your checkout changed during the run:** ${[...new Set(run.checkoutChanges)].join(', ')}. If you did not do this, an agent did.`] : []),
    ...(denials.length ? [`- The hook stopped ${denials.length} tool calls. The last ones:`, ...denials.slice(-5).map((d) => `  - ${d}`)] : []), '',
    '## Writing rules', '', `- **${settings.writing}**${settings.writing === 'off' ? ': nothing checked the text' : ''}.`, ...run.writingNotes.slice(0, 20).map((n) => `- ${n}`), ...(run.writingNotes.length > 20 ? [`- and ${run.writingNotes.length - 20} more`] : []), '',
    '## Your answers', '', ...(Object.keys(run.approvals).length ? Object.entries(run.approvals).map(([k, a]) => `- ${k}: "${a.answer}"`) : ['- None.']), '',
  ].join('\n')
}

function writeReport(run) {
  if (!existsSync(runDir(run, 'summary.md'))) refuse(`Write ${runDir(run, 'summary.md')} first. SKILL.md, step 7, says what goes in it.`)
  writeFileSync(runDir(run, 'report.md'), reportText(run))
  return runDir(run, 'report.md')
}

function requireSpec(run) {
  if (!existsSync(runDir(run, 'spec.md'))) refuse(`Write ${runDir(run, 'spec.md')} first.`)
  if (run.settings.stages.grilling !== 'docs') return ''
  const tree = runTree(run)
  if (must(tree, 'status', '--porcelain', '--', '*.md')) refuse(`Commit the glossary and the ADRs in the run worktree first: ${tree}`)
  if (!existsSync(join(tree, 'GLOSSARY.md')) && !existsSync(join(tree, 'docs', 'adr'))) refuse(`The user chose grilling with docs, but there is no GLOSSARY.md and no docs/adr/ in ${tree}. Write the agreed terms, as the domain-modeling skill says, and commit them.`)
  return checkWriting(run, changeProblems((...args) => must(root.path, ...args), run.baseCommit, run.branch), 'Correct the files in the run worktree. Then: git reset --soft to the base commit, and one new commit.')
}

function scenariosHash(run) {
  const file = runDir(run, 'hidden', 'scenarios.md')
  const text = existsSync(file) ? readFileSync(file, 'utf8').replaceAll('\r\n', '\n').trim() : ''
  return text ? createHash('sha256').update(text).digest('hex') : null
}

const TEST_KINDS = ['tautology', 'near-duplicate', 'implementation detail', 'glue code or a library']

function requireTestList(run) {
  const file = runDir(run, 'tests.md')
  if (!existsSync(file)) refuse(`Write ${file} first, as "Test check brief" in references/briefs.md says. If no test is near the change, record --result skipped with that reason.`)
  const [top, ...entries] = readFileSync(file, 'utf8').replaceAll('\r\n', '\n').split(/^### /m)
  const field = (text, name) => text.match(new RegExp(`^\\*\\*${name}:\\*\\*[ \\t]*(\\S.*)$`, 'm'))?.[1].trim()
  const problems = ['Looked at', 'Not looked at'].filter((name) => !field(top, name)).map((name) => `The top needs a line "**${name}:**".`)
  if (!entries.length && !/^No test to remove\.$/m.test(top)) problems.push('List each test under "### ", or write the line "No test to remove."')
  for (const entry of entries) {
    const title = entry.split('\n')[0].trim()
    if (!TEST_KINDS.includes(field(entry, 'Kind'))) problems.push(`"${title}" needs "**Kind:**" with one of: ${TEST_KINDS.join(', ')}.`)
    if (!field(entry, 'Proof')) problems.push(`"${title}" needs "**Proof:**": what you changed in the copy, and what the test did.`)
    if (!/^(delete|correct)\b/.test(field(entry, 'Do') ?? '')) problems.push(`"${title}" needs "**Do:** delete" or "**Do:** correct", and the reason.`)
  }
  if (problems.length) refuse(`tests.md is not complete:\n- ${problems.join('\n- ')}`)
  return checkWriting(run, runTextProblems(run, 'tests.md'), 'Correct tests.md, then run this again.')
}

const wrongCode = 'The confirm code is wrong or missing. Run: settings. Show the result to the user, and use the new code after their yes.'

const commands = {
  settings([action, file], o) {
    if (action === 'save') {
      const s = readJson(file ?? refuse('Name the file: settings save <file.json>'))
      const problems = settingsProblems(s)
      if (problems.length) refuse(`The settings are not saved:\n- ${problems.join('\n- ')}`)
      ignoreRuns()
      writeJson(at('settings.json'), s)
    } else if (action === 'apply') {
      const s = savedSettings() ?? refuse('There are no saved settings.')
      if (o.confirm !== confirmCode(s)) refuse(wrongCode)
      return change((run) => {
        run.settings = s
        return `The run uses the saved settings now. Next: ${nextStep(run)}`
      })
    } else if (action) refuse('Use: settings, settings save <file.json>, or settings apply --confirm <code>')
    const s = savedSettings()
    return s ? `${label(s)}\n\nShow this to the user. After their yes: start <run> --confirm ${confirmCode(s)}` : 'There are no saved settings. Do the setup, then run: settings save <file.json>'
  },

  guard([action], o) {
    if (action === 'show') return `This goes into ${claudeSettings()} for the time of the run. "finish" and "abandon" remove it.\n${JSON.stringify({ hooks: { PreToolUse: [guardEntry()] } }, null, 2)}`
    if (action === 'install') {
      requireText(o.answer, "--answer <the user's clear yes to this change of their settings file>")
      ignoreRuns()
      if (existsSync(claudeSettings())) copyFileSync(claudeSettings(), at('runs', 'claude-settings.before.json'))
      setGuard(true)
      return `The guard is installed in ${claudeSettings()}. Next: start`
    }
    if (action !== 'remove') refuse('Use: guard show, guard install or guard remove')
    const run = activeRun()
    if (run?.settings.guard.hook) refuse(`Run "${run.id}" is active, and its settings say that the guard is on. The user can change the settings, or end the run.`)
    setGuard(false)
    return 'The guard is removed.'
  },

  start([id], o) {
    if (!NAME.test(id ?? '')) refuse('Give the run a short name with small letters, digits and "-": start <run>')
    const settings = savedSettings() ?? refuse('There are no saved settings. Do the setup first.')
    if (o.confirm !== confirmCode(settings)) refuse(wrongCode)
    requireGuard(settings)
    requireWorld(settings)
    const active = activeRun()
    if (active) refuse(`Run "${active.id}" is active. Continue it (status), or end it (abandon --answer <words>).`)
    if (existsSync(at('runs', id))) refuse(`Run "${id}" exists. Use a different name.`)
    const base = requireText(o.base, '--base <branch>')
    const commit = git(root.path, 'rev-parse', '--verify', '--quiet', `${base}^{commit}`)
    if (!commit.ok) refuse(`"${base}" is not a commit. Name a branch that exists. A new repository needs one commit first.`)
    const run = { id, idea: requireText(o.idea, '--idea'), branch: `factory/${id}`, base, baseCommit: commit.out, started: now(), finished: null, settings, approvals: {}, stages: {}, tickets: [], exceptions: [], choices: [], writingNotes: [], checkout: checkoutState(), checkoutChanges: [], topics: null, craft: [], model: null, agents: [], gate: null, scenarios: null, log: [] }
    if (git(root.path, 'rev-parse', '--verify', '--quiet', `refs/heads/${run.branch}`).ok) refuse(`Branch ${run.branch} exists. Use a different run name.`)
    ignoreRuns()
    const tree = addTree(run, 'run', run.branch, commit.out)
    for (const folder of ['tickets', 'evidence', 'hidden', 'craft', 'model']) mkdirSync(runDir(run, folder), { recursive: true })
    writeJson(runDir(run, 'run.json'), run)
    const dirty = git(root.path, 'status', '--porcelain', '--untracked-files=no').out
    return `Run ${id} started.\nRun branch: ${run.branch}\nRun worktree: ${tree}\nNotes, spec and tickets: ${runDir(run)}${dirty ? '\nWARNING: your checkout has changes that are not committed. The run does not see them. Tell the user.' : ''}${settings.watch ? `\nThe user wants to watch. Run this, and give them the address: node "${WATCH}" serve` : ''}\nNext: ${nextStep(run)}`
  },

  status() {
    const run = currentRun()
    const tree = runTree(run)
    const lines = run.tickets.map((t) => `  ${t.id.padEnd(24)} ${t.state.padEnd(9)} failed tries ${t.tries}/${maxTries(run)}${t.builder ? `  builder ${t.builder}` : ''}${t.blockedBy.length ? `  after ${t.blockedBy.join(', ')}` : ''}${t.reason ? `\n      ${t.reason}` : ''}`)
    const stages = Object.entries(run.stages).map(([k, s]) => `${k} ${s.result}`).join(', ')
    return [`Run ${run.id}: ${run.idea}`, label(run.settings), `Files: ${runDir(run)}`, `Run worktree: ${tree}`, 'Tickets:', ...(lines.length ? lines : ['  none']), `Stages: ${stages || 'none'}`, `Subagents: ${(run.agents ?? []).length} of ${run.settings.limits.maxAgents} used. Open: ${openAgents(run).map((a) => `${a.name} (${a.kind})`).join(', ') || 'none'}`, `Next: ${nextStep(run)}`].join('\n')
  },

  topics(names, o) {
    const topics = names.length === 1 && names[0] === 'none' ? [] : [...new Set(names)]
    if (!names.length || topics.length > MAX_TOPICS || topics.some((n) => !NAME.test(n) || n === 'none')) refuse(`Name 1 to ${MAX_TOPICS} crafts with small letters, digits and "-", for example: topics line-charts error-text --answer <words>. Or: topics none --answer <words>`)
    return change((run) => {
      if (!isOn(run.settings, 'research')) refuse('Craft research is off in this run.')
      if (run.tickets.length) refuse('The plan exists already, and its tickets use the rules of the first crafts.')
      const asks = stopsAt(run.settings, 'crafts')
      const answer = asks ? requireText(o.answer, "--answer <the user's words>. The user decides the crafts, so") : requireText(o.answer ?? o.evidence, '--evidence <why these crafts>')
      Object.assign(run, { topics, craft: [] })
      delete run.stages.research
      const text = `${topics.join(', ') || 'none'}: ${answer}`
      if (o.answer) run.approvals.crafts = { answer: text, at: now() }
      else (run.choices ??= []).push(`the crafts. ${text}`)
      return `Recorded. Next: ${nextStep(run)}`
    })
  },

  async model([action], o) {
    if (action === 'tools') {
      const { problem, downloads } = checkerTools()
      return problem ? `This machine cannot check a model yet. ${problem}` : downloads.length ? `This machine can check a model. The first check downloads: ${downloads.join(', ')}. Tell the user in the setup.` : 'This machine can check a model. Nothing to download.'
    }
    if (action !== 'check') refuse('Use: model tools, or model check --by <writer>')
    const run = currentRun()
    if (!isOn(run.settings, 'model')) refuse(`${SWITCHES.model} is off in this run.`)
    const by = requireText(o.by, '--by <the agent that wrote the model, or main>')
    checkWriting(run, runTextProblems(run, 'model/rules.md'), 'Correct rules.md, then run this again.')
    const result = await checkModel(modelDir(run))
    if (result.problems) refuse(`The model is not checked:\n- ${result.problems.join('\n- ')}`)
    const { rules, left, hash, out, broken, idle } = result
    return change((fresh) => {
      const facts = { by, rules, left, hash, out, broken: broken.map((b) => b.name), idle }
      closeAgent(fresh, by)
      fresh.model = { ...facts, passed: fresh.model?.passed ?? null, checks: [...(fresh.model?.checks ?? []), { at: now(), broken: facts.broken, idle }] }
      const meaning = (name) => rules.find((r) => r.name === name)?.text ?? 'The system can get stuck in a state with no next step.'
      if (broken.length) return `The design breaks its rules. No code exists yet, so correct the design now.\n${broken.map((b) => `\n${b.name}: ${meaning(b.name)}\n${b.path}`).join('\n')}\n\nDo not make a rule weaker. Report: ${join(out, 'report.md')}\nNext: ${nextStep(fresh)}`
      if (idle.length) return `Each rule holds, but ${idle.join(', ')} also holds without its protection. So the check proves nothing about it. In spec.tla, let Without = "${idle[0]}" remove what protects that rule. If nothing in the design protects it, the model is too simple.\nNext: ${nextStep(fresh)}`
      return `Each rule holds, and each one breaks without its protection: ${rules.map((r) => r.name).join(', ')}. Report: ${join(out, 'report.md')}\nNext: ${nextStep(fresh)}`
    })
  },

  plan([file]) {
    const added = readJson(file ?? refuse('Name the file: plan <tickets.json>'))
    return change((run) => {
      for (const n of ['grilling', 'research', 'abTest', 'model']) if (isOn(run.settings, n) && !run.stages[n]) refuse(`${SWITCHES[n]} is on, but has no result. The plan needs it. Do it, then run: stage ${n} --result pass|skipped --evidence <text>`)
      const problems = planProblems(run.tickets, added)
      const most = run.settings.limits.maxTickets
      const craft = new Map()
      const map = featureMap(run)
      const breaks = new Map()
      const model = new Map()
      if (run.stages.model?.result === 'pass' && run.model.passed.hash !== modelHash(modelDir(run))) problems.push('The model changed after its stage passed. Run: model check --by <writer>, and then stage model again.')
      if (run.tickets.length + (added?.length ?? 0) > most) problems.push(`The limit is ${most} tickets, and this makes ${run.tickets.length + added.length}. Ask the user which part to do first, or for a higher limit.`)
      if (run.settings.stages.verify && !scenariosHash(run)) problems.push(`Write ${runDir(run, 'hidden', 'scenarios.md')} first, from spec.md. The scenarios must exist before the code.`)
      if (run.settings.stages.verify && !run.tickets.length && stopsAt(run.settings, 'scenarios') && (!run.approvals.scenarios || run.scenarios !== scenariosHash(run))) problems.push('The user wants to see the hidden scenarios. Show them, then run: approve scenarios --answer <words>')
      for (const t of problems.length ? [] : added) {
        const path = runDir(run, 'tickets', `${t.id}.md`)
        if (!existsSync(path)) problems.push(`Write ${path} first.`)
        else if (!/^\s*- \[ \] \S/m.test(readFileSync(path, 'utf8'))) problems.push(`${path} has no acceptance criterion. Add lines that start with "- [ ] ".`)
        else if (run.craft?.length) {
          const { ids, problem } = craftLine(run, path, readFileSync(path, 'utf8'))
          if (problem) problems.push(problem)
          craft.set(t.id, ids)
        }
        if (modelRules(run).length && existsSync(path)) {
          const { ids, problem } = modelLine(run, path, readFileSync(path, 'utf8'))
          if (problem) problems.push(problem)
          model.set(t.id, ids)
        }
        if (map.items.size && existsSync(path)) {
          const { ids, problem } = breakLine(path, readFileSync(path, 'utf8'), map)
          if (problem) problems.push(problem)
          breaks.set(t.id, ids)
        }
        if (t.control && !(run.settings.controlBuilds && craft.get(t.id)?.length)) problems.push(`Ticket "${t.id}" has "control", but ${run.settings.controlBuilds ? 'it names no craft rules, so there is nothing to compare' : 'the user did not turn control builds on'}.`)
      }
      const unowned = problems.length ? [] : unownedRules(run, [...run.tickets.flatMap((t) => t.model ?? []), ...[...model.values()].flat()])
      if (unowned.length) problems.push(`No ticket keeps these rules of the model: ${unowned.join(', ')}. Name each one in the "**Model rules:**" line of the ticket that builds it`)
      if (problems.length) refuse(`The plan is not saved:\n- ${problems.join('\n- ')}`)
      const warning = checkWriting(run, runTextProblems(run, 'spec.md', ...added.map((t) => `tickets/${t.id}.md`)), 'Correct these files, then run plan again.')
      for (const t of added) run.tickets.push({ id: t.id, title: t.title.trim(), kind: t.kind, blockedBy: t.blockedBy, state: 'todo', tries: 0, builder: null, commit: null, checks: {}, failures: [], allowed: [], cause: null, craft: craft.get(t.id) ?? [], breaks: breaks.get(t.id) ?? [], model: model.get(t.id) ?? [], control: t.control ? { builder: null } : null })
      run.scenarios ??= scenariosHash(run)
      const old = [...new Set([...breaks.values()].flat())].filter((id) => isOldRow(run, map.items.get(id)))
      const oldRows = old.length ? `\nThe code of these features changed after the map was checked, so read the code too: ${old.join(', ')}. After the run, the user can start /maintain-feature-map.` : ''
      const drawn = run.settings.diagrams === 'off' ? '' : `\n\nMap for the user:\n${drawPlan(run.tickets, run.settings.diagrams)}\n`
      const unused = unusedRules(run)
      const left = unused.length ? `\nNo ticket uses these craft rules. Add each one to a ticket, or tell the user why not:\n- ${unused.map((r) => `${r.id}: ${r.rule}`).join('\n- ')}` : ''
      return `${added.length} tickets added.${drawn}${warning}${left}${oldRows}\nNext: ${nextStep(run)}`
    })
  },

  approve([what, id], o) {
    if (!['plan', 'design', 'scenarios', 'finish', 'incomplete', 'merge', 'retry'].includes(what)) refuse('Use: approve plan|design|scenarios|finish|incomplete, or approve merge|retry <ticket>')
    const answer = requireText(o.answer, "--answer <the user's words>")
    return change((run) => {
      if (what === 'plan' && !run.tickets.length) refuse('There is no plan to approve. Run first: plan <tickets.json>')
      if (what === 'finish' && !existsSync(runDir(run, 'report.md'))) refuse('Show the user the report first. Run: report')
      if (what === 'scenarios') run.scenarios = scenariosHash(run) ?? refuse(`Write ${runDir(run, 'hidden', 'scenarios.md')} first.`)
      if (['merge', 'retry'].includes(what)) {
        const t = ticketOf(run, id)
        if (what === 'merge') {
          sameCommit(run, t)
          const missing = missingChecks(run, t)
          if (missing.length) refuse(`Ticket "${id}" still needs: ${missing.join(', ')}. The user approves a result that passed its checks.`)
          t.mergeOk = t.commit
        } else if (!needsRetryApproval(run, t)) refuse(`Ticket "${id}" does not wait for a yes to a new try.`)
        else t.retryOk = t.failures.length
        run.approvals[`${what} ${id}`] = { answer, at: now() }
        return `Recorded. ${what === 'retry' ? 'Give these words to the next builder. ' : ''}Next: ${nextStep(run)}`
      }
      run.approvals[what] = { answer, at: now(), ...(what === 'plan' ? { tickets: run.tickets.map((t) => t.id) } : {}), ...(what === 'finish' ? { commit: must(root.path, 'rev-parse', run.branch) } : {}) }
      return `Recorded. Next: ${nextStep(run)}`
    })
  },

  revise([id], o) {
    const answer = requireText(o.answer, '--answer <what the user wants to change>')
    return change((run) => {
      const t = ticketOf(run, id)
      if (t.state !== 'built') refuse(`Ticket "${id}" is "${t.state}". The user can ask for a change to a ticket that is built and not merged. For a ticket that is done, plan a new one.`)
      Object.assign(t, { state: 'building', checks: {} })
      run.approvals[`change ${id}, ${now().slice(0, 19)}`] = { answer, at: now() }
      return `${id} goes back to ${t.builder}, with the words of the user. This is not a failed try. If they go against spec.md or the ticket, correct that text first. Then: built ${id}, and all the checks.`
    })
  },

  agent([kind, name]) {
    if (!name || !(kind === 'done' || AGENT_KINDS.includes(kind))) refuse(`Use: agent ${AGENT_KINDS.join('|')} <name>, or agent done <name>. "take" and "control" open the place of a builder.`)
    if (!NAME.test(name)) refuse('Give the subagent a short name with small letters, digits and "-".')
    return change((run) => {
      if (kind === 'done') {
        if (!(run.agents ?? []).some((a) => sameName(a.name, name))) refuse(`No subagent has the name "${name}".`)
        closeAgent(run, name)
        return `The place of ${name} is free.`
      }
      if (openAgents(run).some((a) => sameName(a.name, name))) refuse(`"${name}" has an open place already.`)
      const places = kind === 'other' ? Infinity : run.settings.subagents[kind] ?? 0
      if (!places) refuse(`The settings give no subagent for "${kind}", so the main session does it.`)
      const open = openAgents(run, kind)
      if (open.length >= places) refuse(`All ${places} places for "${kind}" are in use: ${open.map((a) => a.name).join(', ')}. When one returns, run: agent done <name>`)
      if (addAgent(run, kind, name) === 'known') return `${name} has its place again. Resume it with a message. It does not count as a new subagent.`
      return `${name} has a place for "${kind}". Subagent ${run.agents.length} of ${run.settings.limits.maxAgents}. Put "${name}" in the description when you start it.`
    })
  },

  control([id], o) {
    const builder = requireText(o.builder, '--builder <name>')
    return change((run) => {
      const t = ticketOf(run, id)
      if (!t.control) refuse(`Ticket "${id}" has no control build. The plan sets it: "control": true.`)
      if (t.control.builder) refuse(`The control build of "${id}" exists already.`)
      if (!['building', 'built'].includes(t.state)) refuse(`Run first: take ${id} --builder <name>`)
      if (sameName(builder, t.builder)) refuse(`"${builder}" builds this ticket and knows its craft rules. Use a different subagent.`)
      const places = run.settings.subagents.control
      if (openAgents(run, 'control').length >= places) refuse(`All ${places} places for control builds are in use. Wait for one to finish.`)
      addAgent(run, 'control', builder)
      const base = must(root.path, 'merge-base', run.branch, branchOf(run, t))
      const branch = `${run.branch}-${controlName(t)}`
      const tree = addTree(run, controlName(t), branch, base)
      const file = runDir(run, 'tickets', `${controlName(t)}.md`)
      writeFileSync(file, readFileSync(runDir(run, 'tickets', `${id}.md`), 'utf8').replace(/^\*\*Craft rules:\*\*.*\r?\n/m, ''))
      Object.assign(t.control, { builder, base })
      return [`Control build of ${id}, builder ${builder}.`, `Worktree: ${tree}`, `Branch: ${branch}`, `Ticket: ${file}`, ...modelLines(run, t), ...tasteLine(), 'Give it the normal builder brief, without the craft rules and the look note. Do not say that it is a control build.', `Put "${builder}" in the description of the subagent.`].join('\n')
    })
  },

  compare([id], o) {
    return change((run) => {
      const t = ticketOf(run, id)
      if (!t.control) refuse(`Ticket "${id}" has no control build.`)
      if (t.control.winner) refuse(`The builds of "${id}" are compared already.`)
      if (o.none !== undefined) {
        const reason = requireText(o.none, '--none <why there is nothing to compare>')
        if (t.control.shown) refuse(`"${id}" has two builds that the user can see, so the user picks. If the user is away, the ticket waits.`)
        closeAgent(run, t.control.builder)
        Object.assign(t.control, { winner: 'none', evidence: reason })
        return `Recorded. The report says that the user did not compare the builds. Next: ${nextStep(run)}`
      }
      sameCommit(run, t)
      if (!t.control.builder) refuse(`Run first: control ${id} --builder <name>`)
      const missing = missingChecks(run, t).filter((k) => k !== 'compare')
      if (missing.length) refuse(`Ticket "${id}" still needs: ${missing.join(', ')}. The user sees only a result that passed its checks.`)
      const other = treeOf(run, controlName(t))
      if (must(other, 'status', '--porcelain')) refuse(`The control build has changes that are not committed: ${other}`)
      const commit = must(other, 'rev-parse', 'HEAD')
      if (commit === t.control.base) refuse('The control build has no commit. Wait for it. If it could not finish: compare <ticket> --none <reason>')
      closeAgent(run, t.control.builder)
      // The same two commits keep their names, because the user can have seen them already.
      if (t.control.shown?.commit !== t.commit) t.control.shown = { commit: t.commit, control: randomInt(2) ? 'A' : 'B' }
      t.control.commit = commit
      const isControl = (name) => t.control.shown.control === name
      const why = readFileSync(runDir(run, 'tickets', `${id}.md`), 'utf8').match(/^\*\*Why:\*\*[ \t]*(.+)$/m)?.[1].trim()
      return [`The user judges ${id}.`, ...['A', 'B'].map((n) => `${n}: ${isControl(n) ? other : treeOf(run, t.id)}`), ...(why ? [`What the user wants from it: ${why}`] : []),
        `Put the two results in ${runDir(run, 'evidence', `pick-${id}`)}, with the names A and B. Do not show these paths, and do not say how A and B were made.`,
        'Give no opinion before the answer. "User pick" in references/briefs.md says how to ask.', `Next: ${nextStep(run)}`].join('\n')
    })
  },

  pick([id, choice], o) {
    if (!PICKS.includes(choice)) refuse(`Use: pick <ticket> ${PICKS.join('|')}. "change" means that the user wants neither, or a mix.`)
    const answer = requireText(o.answer, "--answer <the user's words: which one, and why>")
    const evidence = requireText(o.evidence, '--evidence <what differs between A and B, as facts>')
    return change((run) => {
      const t = ticketOf(run, id)
      if (!t.control) refuse(`Ticket "${id}" has no control build.`)
      if (t.control.winner) refuse(`The user picked for "${id}" already.`)
      if (!waitsForPick(t)) refuse(`The user has not seen these two results of "${id}". Run first: compare ${id}`)
      sameCommit(run, t)
      const { control } = t.control.shown
      const made = `${control} was made without the craft rules, and ${control === 'A' ? 'B' : 'A'} with them. You can tell the user now.`
      const usesControl = choice === control
      const tree = treeOf(run, t.id)
      if (usesControl && must(tree, 'status', '--porcelain')) refuse(`The worktree has changes that are not committed: ${tree}`)
      ;(t.control.picks ??= []).push({ choice, answer })
      saveTaste(run, t, { change: 'neither version was right', tie: 'no clear difference' }[choice] ?? `the user picked ${choice}`, answer, evidence)
      if (choice === 'change') {
        t.control.shown = null
        Object.assign(t, { state: 'building', checks: {} })
        return `${id} goes back to ${t.builder}, with the words of the user. This is not a failed try. ${t.builder} made ${control === 'A' ? 'B' : 'A'}. The other result is in ${treeOf(run, controlName(t))}. Do not say that it is a control build. Then: built ${id}, all the checks, and compare ${id} again.`
      }
      Object.assign(t.control, { winner: choice === 'tie' ? 'tie' : usesControl ? 'control' : 'brief', evidence })
      if (!usesControl) return `Recorded in ${tasteFile()}. ${made}${dropTree(run, controlName(t))} Next: ${nextStep(run)}`
      const kept = `${branchOf(run, t)}--brief`
      must(root.path, 'branch', kept, t.commit)
      must(tree, 'reset', '--hard', t.control.commit)
      Object.assign(t, { state: 'building', builder: t.control.builder, commit: null, checks: {}, craft: [] })
      return `Recorded in ${tasteFile()}. ${made} ${id} continues with the pick of the user. The first build stays on ${kept}. The craft rules do not apply to it.${dropTree(run, controlName(t))} Next: built ${id}, and then all the checks.`
    })
  },

  ready() {
    const run = currentRun()
    const ready = readyTickets(run.tickets)
    const free = Math.max(1, run.settings.subagents.build) - run.tickets.filter((t) => t.state === 'building').length
    const stuck = stuckTickets(run.tickets)
    return [
      ready.length ? `Ready: ${ready.map((t) => t.id).join(', ')}` : 'No ticket is ready.',
      `Free builder places: ${Math.max(0, free)}`,
      ...(stuck.length ? [`Cannot start, because a ticket before them is parked: ${stuck.map((t) => t.id).join(', ')}`] : []),
      `Next: ${nextStep(run)}`,
    ].join('\n')
  },

  take([id], o) {
    const builder = requireText(o.builder, '--builder <name>')
    return change((run) => {
      requireGuard(run.settings)
      const t = ticketOf(run, id)
      if (needsPlanApproval(run, t)) refuse(`The user has not approved ticket "${id}". Show the plan, then run: approve plan --answer <words>`)
      if (t.state === 'parked') refuse(`Ticket "${id}" is parked: ${t.reason} Only the user can start it again: unpark ${id} --answer <words>`)
      if (t.state !== 'todo') refuse(`Ticket "${id}" is "${t.state}". Run: ready`)
      if (needsRetryApproval(run, t)) refuse(`The user decides about each new try. Tell them the reason: ${t.failures.at(-1).reason}\nThen run: approve retry ${id} --answer <words>`)
      const open = t.blockedBy.filter((b) => ticketOf(run, b).state !== 'done')
      if (open.length) refuse(`Ticket "${id}" waits for ${open.join(', ')}. Run: ready`)
      const places = Math.max(1, run.settings.subagents.build)
      if (run.tickets.filter((x) => x.state === 'building').length >= places) refuse(`All ${places} builder places are in use. Wait for a builder to finish.`)
      const agent = run.settings.subagents.build > 0 ? addAgent(run, 'build', builder) : null
      const tree = addTree(run, t.id, branchOf(run, t), run.branch)
      Object.assign(t, { state: 'building', builder })
      const last = t.failures.at(-1)
      return [`${id}: try ${t.tries + 1} of ${maxTries(run)}, builder ${builder}.`, `Worktree: ${tree}`, `Branch: ${branchOf(run, t)}`, `Ticket: ${runDir(run, 'tickets', `${id}.md`)}`,
        ...(run.settings.prepare ? [`Prepare: ${run.settings.prepare}`] : []), `Checks: ${run.settings.checks.join(' ; ')}`, ...(last ? [`Last failure (${last.kind}): ${last.reason}`] : []), ...(needsCause(t) ? [`Cause note, before the fix: ${causeFile(run, t)}`] : []),
        ...(t.craft?.length ? [`Craft rules, in ${runDir(run, 'craft')}:`, ...run.craft.filter((r) => t.craft.includes(r.id)).map((r) => `  ${r.id}: ${r.rule}`)] : []),
        ...modelLines(run, t),
        ...(t.breaks?.length ? [`Must still work: ${t.breaks.join(', ')}. See ${featureMap(run).paths.join(' and ')}`] : []),
        ...(t.craft?.length ? [`Look note, after the rules pass: ${lookFile(run, t)}`] : []),
        ...tasteLine(),
        ...(agent === 'new' ? [`Put "${builder}" in the description of the subagent.`] : agent ? [`${builder} ran already. Continue it with a message. If it is gone, use a different name for the new builder.`] : []), ...(t.control && !t.control.builder ? [`Then start its control build: control ${id} --builder <other name>`] : [])].join('\n')
    })
  },

  built([id]) {
    return change((run) => {
      const t = ticketOf(run, id)
      if (!['building', 'built'].includes(t.state)) refuse(`Ticket "${id}" is "${t.state}". Run first: take ${id} --builder <name>`)
      const tree = treeOf(run, t.id)
      const dirty = must(tree, 'status', '--porcelain')
      if (dirty) refuse(`The worktree has changes that are not committed. Commit or remove them:\n${dirty}`)
      if (Number(must(tree, 'rev-list', '--count', `${run.branch}..HEAD`)) === 0) refuse(`Branch ${branchOf(run, t)} has no new commit. If the builder could not finish, run: fail ${id} --reason <text>`)
      refuseGuardProblems(run, t, must(tree, 'rev-parse', 'HEAD'))
      const { cause, signs } = checkCause(run, t, must(tree, 'rev-parse', 'HEAD'))
      const look = checkLook(run, t)
      requireModelTests(run, t, must(tree, 'rev-parse', 'HEAD'))
      const untested = t.kind !== 'fix' && !testFiles(must(root.path, 'merge-base', run.branch, must(tree, 'rev-parse', 'HEAD')), must(tree, 'rev-parse', 'HEAD')).length
      const warning = checkWriting(run, ticketWriting(run, t, must(tree, 'rev-parse', 'HEAD')), AMEND) + (untested ? '\nThis ticket adds or changes no test. Add one, or tell the checker to say why it needs none. The report names this ticket.' : '') + (signs.length ? `\nTell the checker to look at these. They can hide a failure:\n- ${signs.join('\n- ')}` : '')
      Object.assign(t, { state: 'built', commit: must(tree, 'rev-parse', 'HEAD'), checks: {}, cause, look, untested })
      closeAgent(run, t.builder)
      return `${id} is built at ${t.commit.slice(0, 8)}. Next: test ${id}${warning}${checkoutWarning(run)}`
    })
  },

  test([id]) {
    const run = currentRun()
    const t = ticketOf(run, id)
    sameCommit(run, t)
    const log = runDir(run, 'logs', `${id}-try${t.tries + 1}.log`)
    const result = runCommands(treeOf(run, t.id), projectChecks(run), log)
    const before = log.replace(/\.log$/, '-old-code.log')
    const tested = result.ok && t.kind === 'fix' && !t.cause.noTest
    const catches = !tested || testsCatchBug(run, t, before)
    return change((fresh) => {
      const f = ticketOf(fresh, id)
      if (f.commit !== t.commit) refuse(`Ticket "${id}" changed during the test. Run: status`)
      if (!catches) return countTry(fresh, f, 'tests', 'factory.mjs', 'The new tests also pass on the old code, so they do not catch the bug. Write a test that fails because of the cause.')
      if (!result.ok) return `${countTry(fresh, f, 'tests', 'factory.mjs', result.reason)}\n\n${result.tail}`
      f.checks.tests = { by: 'factory.mjs', evidence: log }
      return `${id}: the project checks pass.${tested ? ` The new tests fail on the old code. The checker reads ${before}, to see that they fail because of the bug.` : ''} Next: ${nextStep(fresh)}`
    })
  },

  check([id], o) {
    const by = requireText(o.by, '--by <name of the checker>')
    const kinds = (o.kind ?? 'accept').split(',').map((k) => k.trim())
    if (kinds.some((k) => !['accept', 'cause', 'craft', 'model', 'review'].includes(k))) refuse('Use --kind with accept, cause, craft, model and review, for example --kind accept,review. The command "test" records the tests.')
    if (Boolean(o.pass) === (o.fail !== undefined)) refuse('Use one of these: --pass, or --fail <reason>.')
    return change((run) => {
      const t = ticketOf(run, id)
      sameCommit(run, t)
      if (by.toLowerCase() === t.builder.toLowerCase()) refuse(`"${by}" built this ticket, so "${by}" cannot check it. Use a different agent.`)
      if (!t.checks.tests) refuse(`Run the project checks first: test ${id}`)
      requireChecker(run, by)
      closeAgent(run, by)
      if (o.fail !== undefined) return countTry(run, t, kinds.join(', '), by, requireText(o.fail, '--fail <reason>'))
      const evidence = requireText(o.evidence, '--evidence <what the checker saw>')
      const silent = [...(kinds.includes('craft') ? t.craft ?? [] : []), ...(kinds.includes('model') ? t.model ?? [] : []), ...(kinds.includes('accept') ? t.breaks ?? [] : [])].filter((r) => !names(evidence, r))
      if (silent.length) refuse(`The evidence says nothing about ${silent.join(', ')}. For each craft rule, each rule of the model, and each feature under "Could break", write its id and what the checker saw.`)
      for (const k of kinds) t.checks[k] = { by, evidence }
      return `${id}: ${kinds.join(' and ')} pass. Next: ${nextStep(run)}`
    })
  },

  fail([id], o) {
    const reason = requireText(o.reason, '--reason')
    return change((run) => {
      const t = ticketOf(run, id)
      if (!['building', 'built'].includes(t.state)) refuse(`Ticket "${id}" is "${t.state}", so no try can fail. Run: status`)
      return countTry(run, t, 'build', t.builder, reason)
    })
  },

  release([id], o) {
    const reason = requireText(o.reason, '--reason')
    return change((run) => {
      const t = ticketOf(run, id)
      if (t.state !== 'building') refuse(`Ticket "${id}" is "${t.state}". Only a ticket in "building" can be released. A failed check counts as a try: use fail or check --fail.`)
      closeAgent(run, t.builder)
      Object.assign(t, { state: 'todo', builder: null })
      return `${id} is free again (${reason}). Its worktree keeps the work. Next: ${nextStep(run)}`
    })
  },

  merge([id]) {
    return withLock('merge', 0, () => {
      const run = currentRun()
      const t = ticketOf(run, id)
      sameCommit(run, t)
      const missing = missingChecks(run, t)
      if (missing.length) refuse(`Ticket "${id}" still needs: ${missing.join(', ')}. ${missing[0] === 'tests' ? `Run: test ${id}` : missing[0] === 'compare' ? `Run: ${t.control.builder ? '' : `control ${id} --builder <name>, then `}compare ${id}. Then the user picks` : `Run: check ${id} --by <name> --kind ${missing.filter((k) => k !== 'compare').join(',')} ...`}`)
      if (needsMergeApproval(run, t)) refuse(`The user approves each ticket before its merge. Show the result of "${id}", then run: approve merge ${id} --answer <words>. For a change: revise ${id} --answer <words>`)
      refuseGuardProblems(run, t, t.commit)
      const tree = runTree(run)
      const dirty = must(tree, 'status', '--porcelain', '--untracked-files=no')
      if (dirty) refuse(`The run worktree has changes that are not committed. Commit or remove them first:\n${dirty}`)
      // If a session stopped in this step, the last commit is already the merge of this ticket.
      const [head, first, second] = must(tree, 'rev-list', '--parents', '-n', '1', 'HEAD').split(' ')
      const before = second === t.commit ? first : head
      const below = before === head && git(tree, 'merge-base', '--is-ancestor', t.commit, head).ok
      const merged = git(tree, 'merge', '--no-ff', '-m', `Merge ${id}: ${t.title}`, t.commit)
      if (!merged.ok) {
        git(tree, 'merge', '--abort')
        return change((fresh) => {
          Object.assign(ticketOf(fresh, id), { state: 'building', checks: {} })
          return `${id} does not merge: ${merged.err}\nThis is not a failed try. A builder must merge ${run.branch} into ${branchOf(run, t)} in its worktree and solve the conflict. Resume the same builder. If it is gone, run: release ${id} --reason <text>, then take. Then run: built ${id}, and do all checks again.`
        })
      }
      const result = runCommands(tree, projectChecks(run), runDir(run, 'logs', `${id}-merged.log`))
      if (!result.ok && below) refuse(`The checks fail, and the commit of "${id}" is in the run branch below later commits. NOTHING is undone. Undo its merge with git revert, or correct the run branch with a new ticket.\n${result.tail}`)
      if (!result.ok) must(tree, 'reset', '--hard', before)
      return change((fresh) => {
        const f = ticketOf(fresh, id)
        if (!result.ok) return `The checks fail after the merge, so the merge is undone. The next builder must first merge ${run.branch} into its branch.\n${countTry(fresh, f, 'tests after merge', 'factory.mjs', result.reason)}\n\n${result.tail}`
        f.state = 'done'
        return `${id} is done.${dropTree(run, id)}${checkoutWarning(fresh)}\nNext: ${nextStep(fresh)}`
      })
    })
  },

  park([id], o) {
    const reason = requireText(o.reason, '--reason')
    return change((run) => {
      const t = ticketOf(run, id)
      if (['done', 'parked'].includes(t.state)) refuse(`Ticket "${id}" is "${t.state}".`)
      closeAgent(run, t.builder)
      Object.assign(t, { state: 'parked', reason, builder: null })
      return `${id} is parked. Next: ${nextStep(run)}`
    })
  },

  unpark([id], o) {
    const answer = requireText(o.answer, "--answer <the user's words>")
    return change((run) => {
      const t = ticketOf(run, id)
      if (t.state !== 'parked') refuse(`Ticket "${id}" is "${t.state}", not parked.`)
      Object.assign(t, { state: 'todo', tries: 0, reason: undefined, checks: {}, retryOk: t.failures.length })
      return `${id} can start again with ${maxTries(run)} tries ("${answer}"). Next: ${nextStep(run)}`
    })
  },

  allow([id, path], o) {
    const answer = requireText(o.answer, "--answer <the user's words>")
    if (!path || /^[*/.\s]+$/.test(path)) refuse('Name one file or a narrow glob: allow <ticket> <file> --answer <words>')
    if (['.factory/x', '.git/x', '.claude/settings.json', '.claude/settings.local.json'].some((p) => globMatch(path, p)) || /^\.(factory|git)\//.test(path)) refuse(`"${path}" can hold the rules of the run. No ticket changes it.`)
    return change((run) => {
      const t = ticketOf(run, id)
      if (t.state === 'done') refuse(`Ticket "${id}" is done.`)
      t.allowed.push(path)
      run.exceptions.push({ ticket: id, path, answer })
      return `Ticket ${id} may change ${path}. The report names it. Next: ${nextStep(run)}`
    })
  },

  stage([name], o) {
    if (!SWITCHES[name]) refuse(`Use one of these stages: ${Object.keys(SWITCHES).join(', ')}`)
    if (!['pass', 'fail', 'skipped'].includes(o.result)) refuse('Add --result pass, fail or skipped.')
    const evidence = requireText(o.evidence, '--evidence')
    // The link check can be slow, so it runs before the lock.
    if (name === 'research' && o.result === 'pass') {
      const run = currentRun()
      if (!run.topics?.length) refuse('No craft is recorded for this run. Run first: topics <name> ... --answer <words>. If none needs research, record --result skipped.')
      requireBriefs(run)
    }
    return change((run) => {
      if (!isOn(run.settings, name)) refuse(`${SWITCHES[name]} is off in this run. The report says so. Do not record a result.`)
      if (name === 'verify' && o.result !== 'skipped' && !['skill', 'hand'].includes(o.method)) refuse('Add --method skill if you used the verify-<app> skill, or --method hand if there is none.')
      if (name === 'verify' && o.result === 'pass' && (!run.scenarios || run.scenarios !== scenariosHash(run))) refuse('hidden/scenarios.md is missing, or it changed after the plan. Do not change a scenario to make it pass. Put it back, or show the user the change and run: approve scenarios --answer <words>')
      if (name === 'abTest' && o.result === 'pass' && !run.approvals.design) {
        if (stopsAt(run.settings, 'design')) refuse('The user picks the design. Ask as step 4 of ab-test says, then run: approve design --answer <words>')
        ;(run.choices ??= []).push(`the design. ${evidence}`)
      }
      if (name === 'model') {
        if (o.result === 'pass') acceptModel(run, o, evidence)
        else if (run.model?.broken.length) run.approvals.model = { answer: requireText(o.answer, `--answer <the user's words>. The design breaks ${run.model.broken.join(', ')}, and only the user can accept that, so`), at: now() }
      }
      let warning = name === 'grilling' && o.result === 'pass' ? requireSpec(run) : ''
      if (name === 'research') {
        if (run.tickets.length) refuse('The plan exists already, and its tickets use the rules of the first briefs.')
        if (!run.topics) refuse(`Record the crafts first. ${nextStep(run)}`)
        if (o.result === 'skipped' && run.topics.length) refuse(`This run has these crafts: ${run.topics.join(', ')}. Research them, or record fail with the reason.`)
        run.craft = o.result === 'pass' ? run.topics.flatMap((n) => readBrief(readFileSync(briefFile(run, n), 'utf8')).rules.map(({ id, rule }) => ({ id, rule }))) : []
        if (o.result === 'pass') warning = checkWriting(run, runTextProblems(run, ...run.topics.map((n) => `craft/${n}.md`)), 'Correct the briefs, then run this again.')
      }
      if (name === 'testCheck') {
        if (o.result === 'fail') refuse('An old test cannot fail this run. List it in tests.md and record pass, or record skipped with the reason.')
        if (o.result === 'pass') warning = requireTestList(run)
      }
      if (['review', 'verify', 'testCheck'].includes(name) && !run.tickets.some((t) => t.state === 'done') && o.result === 'pass') refuse('No ticket is done, so this stage has nothing to look at.')
      const rounds = o.result === 'fail' ? (run.stages[name]?.rounds ?? 0) + 1 : 0
      run.stages[name] = { result: o.result, evidence, ...(rounds ? { rounds } : {}), ...(o.method ? { method: o.method } : {}), at: now(), commit: must(root.path, 'rev-parse', run.branch) }
      return `Recorded.${warning} Next: ${nextStep(run)}`
    })
  },

  report() {
    return change((run) => {
      if (run.settings.diagrams !== 'off' && !existsSync(runDir(run, 'map.md'))) refuse(`Write ${runDir(run, 'map.md')} first: a diagram of what was built, or a link to its file. SKILL.md, step 7, says how.`)
      const warning = checkWriting(run, runTextProblems(run, 'summary.md', 'map.md'), 'Correct the text, then run report again.') + checkoutWarning(run)
      return `${writeReport(run)}\nNext: ${needsPr(run) ? 'write pr.md, then ' : ''}gate${warning}`
    })
  },

  gate() {
    const run = currentRun()
    const problems = deliveryProblems(run)
    // The guard hook lets a delivery through only for this commit.
    if (!problems.length) change((fresh) => { fresh.gate = { commit: must(root.path, 'rev-parse', fresh.branch), at: now() } })
    if (problems.length) refuse(`Do not deliver yet:\n- ${problems.join('\n- ')}`)
    const warning = needsPr(run) ? change((fresh) => checkWriting(fresh, pullRequestProblems(fresh), '')) : ''
    const failed = failedStages(run)
    const draft = [...(run.tickets.some((t) => t.state !== 'done') ? ['a ticket is not done'] : []), ...failed.map((n) => `${n} failed`)].join(' and ')
    const text = `Use line 1 of ${runDir(run, 'pr.md')} as the title, without "# ", and the other lines as the text.`
    const how = { branch: `Nothing to push. Run: finish --result ${run.branch}`, 'pull-request': `Push ${run.branch} and open a pull request${draft ? ` as a DRAFT, because ${draft}` : ''}. ${text} Then run: finish --result <link>`, merged: `Merge ${run.branch} into ${run.base}.${needsPr(run) ? ` For the pull request: ${text}` : ''} Then run: finish --result <link or merge commit>` }
    return `The run may be delivered.${failed.length ? ` But ${failed.join(' and ')} failed: tell the user first.` : ''} ${how[run.settings.end]}${warning}`
  },

  finish(_, o) {
    const result = requireText(o.result, '--result')
    return change((run) => {
      const problems = deliveryProblems(run)
      if (problems.length) refuse(`The run cannot finish:\n- ${problems.join('\n- ')}`)
      const link = /^https?:\/\/\S+$/.test(result)
      if (run.settings.end === 'pull-request' && !link) refuse('The run ends at a pull request. Give its link: finish --result <link>')
      if (run.settings.end === 'merged' && !link && !git(root.path, 'merge-base', '--is-ancestor', run.branch, run.base).ok) refuse(`${run.branch} is not in ${run.base}. Merge it, or give the link of the merged pull request.`)
      const live = link && needsPr(run) ? readLivePr(result) : null
      if (live && run.settings.writing !== 'off' && !samePr(live, readFileSync(runDir(run, 'pr.md'), 'utf8'))) checkWriting(run, ['the pull request does not have the title and text of pr.md'], 'Update the pull request from pr.md, or correct pr.md and run gate. Then run finish again.')
      if (link && needsPr(run) && !live) run.writingNotes.push('Nobody compared the live pull request with pr.md: the tool "gh" could not read it.')
      run.finished = { at: now(), result }
      setGuard(false)
      return `Run ${run.id} is finished. Report: ${writeReport(run)}${dropTree(run, 'run')}`
    })
  },

  abandon(_, o) {
    const answer = requireText(o.answer, "--answer <the user's words>")
    return change((run) => {
      run.finished = { at: now(), result: `abandoned: ${answer}` }
      setGuard(false)
      return `Run ${run.id} is closed. Its branches and worktrees stay: ${at('worktrees', run.id)}`
    })
  },
}

async function main() {
  const text = { type: 'string' }
  try {
    const { values, positionals: [name, ...rest] } = parseArgs({ allowPositionals: true, options: { idea: text, base: text, confirm: text, answer: text, builder: text, by: text, kind: text, pass: { type: 'boolean' }, fail: text, evidence: text, reason: text, result: text, method: text, none: text } })
    const command = Object.hasOwn(commands, name ?? '') ? commands[name] : refuse(`Use one of these commands: ${Object.keys(commands).join(', ')}`)
    console.log(await command(rest, values))
  } catch (e) {
    if (!(e instanceof Refusal) && !e.code?.startsWith?.('ERR_PARSE_ARGS')) throw e
    console.error(`REFUSED: ${e.message}`)
    process.exitCode = 1
  }
}

await main()

// Holds the state of a software-factory run and refuses a step that breaks a rule. Node 18+ and git, no packages.
//
//   settings                                  show the saved settings and their confirm code
//   settings save <file.json>                 check the settings, then save them
//   settings apply --confirm <code>           use the saved settings in the active run
//   start <run> --idea <text> --base <branch> --confirm <code>
//   status                                    the run, its tickets and the next step
//   plan <tickets.json>                       add tickets: [{ "id", "title", "blockedBy": [] }]
//   approve plan|design|finish|incomplete --answer <the user's words>
//   ready                                     tickets that can start now
//   take <ticket> --builder <name>            make the worktree and branch for one try
//   built <ticket>                            the builder committed: lock that commit for the checks
//   test <ticket>                             run the project checks on it
//   check <ticket> --by <name> --kind accept,review (--pass | --fail <reason>) --evidence <text>
//   fail <ticket> --reason <text>             the builder could not finish: counts as a try
//   release <ticket> --reason <text>          the builder stopped for an outside cause: not a try
//   merge <ticket>                            merge into the run branch, and run the checks again
//   park <ticket> --reason <text>  |  unpark <ticket> --answer <the user's words>
//   stage grilling|abTest|review|verify|selfImprove --result pass|fail|skipped --evidence <text>
//   report                                    write report.md from summary.md and the recorded facts
//   gate                                      may the run be delivered?
//   finish --result <branch, PR link or merge commit>  |  abandon --answer <the user's words>
//
// Run it in the project, not in a ticket worktree. An error says what to do next.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

const MAX_TRIES = 3
const SWITCHES = { grilling: 'Grilling', abTest: 'A/B test of design questions', review: 'Code review', verify: 'Verify and QA', selfImprove: 'Self-improve' }
const IMPROVE_MODES = ['off', 'propose', 'ask', 'edit']
const APPROVALS = ['plan', 'design', 'finish']
const ENDS = ['branch', 'pull-request', 'merged']
const NAME = /^[a-z0-9][a-z0-9-]{0,40}$/

class Refusal extends Error {}
const refuse = (message) => { throw new Refusal(message) }
const now = () => new Date().toISOString()
const isOn = (settings, name) => (name === 'selfImprove' ? settings.selfImprove !== 'off' : settings[name] === true)

// ---------- rules without files or git ----------

function settingsProblems(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return ['The settings must be one JSON object.']
  const problems = []
  const known = [...Object.keys(SWITCHES), 'approvals', 'end', 'subagents', 'checks', 'prepare']
  for (const key of Object.keys(s)) if (!known.includes(key)) problems.push(`"${key}" is not a setting. Use: ${known.join(', ')}.`)
  for (const key of ['grilling', 'abTest', 'review', 'verify']) if (typeof s[key] !== 'boolean') problems.push(`"${key}" must be true or false.`)
  if (!IMPROVE_MODES.includes(s.selfImprove)) problems.push(`"selfImprove" must be one of: ${IMPROVE_MODES.join(', ')}.`)
  if (!Array.isArray(s.approvals) || s.approvals.some((a) => !APPROVALS.includes(a))) problems.push(`"approvals" must be a list from: ${APPROVALS.join(', ')}. Use [] for none.`)
  if (!ENDS.includes(s.end)) problems.push(`"end" must be one of: ${ENDS.join(', ')}.`)
  if (!Array.isArray(s.checks) || !s.checks.length || s.checks.some((c) => typeof c !== 'string' || !c.trim())) problems.push('"checks" must list at least one command, for example ["npm test"]. Build with tests always runs.')
  if (s.prepare !== undefined && typeof s.prepare !== 'string') problems.push('"prepare" must be one command as text, for example "npm ci".')
  const counts = s.subagents ?? {}
  const needed = ['build', 'check', ...(s.abTest ? ['prototype'] : []), ...(s.verify ? ['verify'] : [])]
  for (const key of needed) if (!Number.isInteger(counts[key]) || counts[key] < 0 || counts[key] > 10) problems.push(`"subagents.${key}" must be a whole number from 0 to 10. 0 means that the main session does it.`)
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

const checkKinds = (settings) => ['tests', 'accept', ...(settings.review ? ['review'] : [])]
const missingChecks = (run, t) => checkKinds(run.settings).filter((k) => !t.checks[k])
const needsPlanApproval = (run, t) => run.settings.approvals.includes('plan') && !(run.approvals.plan?.tickets ?? []).includes(t.id)

function countTry(run, t, kind, by, reason) {
  t.tries += 1
  t.failures.push({ try: t.tries, kind, by, reason, commit: t.commit })
  t.checks = {}
  t.builder = t.commit = null
  t.state = t.tries >= MAX_TRIES ? 'parked' : 'todo'
  if (t.state === 'parked') t.reason = `${MAX_TRIES} tries failed. Last: ${kind}: ${reason}`
  return t.state === 'parked'
    ? `${t.id}: try ${t.tries} of ${MAX_TRIES} failed. The ticket is parked. Continue with: ready`
    : `${t.id}: try ${t.tries} of ${MAX_TRIES} failed. Give the reason to the next builder: take ${t.id} --builder <name>`
}

const openStages = (run) => ['review', 'verify', 'selfImprove'].filter((n) => isOn(run.settings, n) && !run.stages[n])

function nextStep(run) {
  const { settings, tickets, stages } = run
  const list = (ts) => ts.map((t) => t.id).join(', ')
  if (settings.grilling && !stages.grilling) return 'Grill the user, write spec.md, then: stage grilling --result pass --evidence <path>'
  if (settings.abTest && !stages.abTest) return 'Test the open design questions with ab-test, or skip it if there are none, then: stage abTest --result pass|skipped --evidence <pick or reason>'
  if (!tickets.length) return 'Write the ticket files, then: plan <tickets.json>'
  const open = tickets.filter((t) => ['todo', 'building', 'built'].includes(t.state))
  const waiting = open.filter((t) => needsPlanApproval(run, t))
  if (waiting.length) return `Show the user the plan (${list(waiting)}), then: approve plan --answer <words>`
  const built = tickets.filter((t) => t.state === 'built')
  if (built.length) return built.map((t) => (missingChecks(run, t).length ? `${t.id}: still needs ${missingChecks(run, t).join(', ')}` : `merge ${t.id}`)).join('; ')
  const ready = readyTickets(tickets)
  const building = tickets.filter((t) => t.state === 'building')
  if (ready.length && building.length < Math.max(1, settings.subagents.build)) return `Start: ${list(ready)}`
  if (building.length) return `Wait for the builders of: ${list(building)}. If this session did not start them: release <ticket> --reason "the session stopped"`
  const stages_ = openStages(run)
  if (stages_.length) return `Do these stages, in this order: ${stages_.join(', ')}`
  return 'Write summary.md, then: report, gate, deliver, finish'
}

// ---------- files and git ----------

function git(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true })
  if (r.error) refuse('git did not start. Install git, or keep the run by hand (see "Without Node or git" in SKILL.md).')
  return { ok: r.status === 0, out: r.stdout.trim(), err: (r.stderr || r.stdout).trim() }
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

function writeJson(path, value) {
  const temporary = `${path}.${process.pid}.tmp`
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`)
  renameSync(temporary, path)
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
const change = (work) => withLock('state', 5000, () => {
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
const projectChecks = (run) => [...(run.settings.prepare ? [run.settings.prepare] : []), ...run.settings.checks]

function addTree(run, name, branch, from) {
  const path = treeOf(run, name)
  if (existsSync(path)) return path
  must(root.path, 'worktree', 'prune')
  const exists = git(root.path, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`).ok
  must(root.path, 'worktree', 'add', ...(exists ? [path, branch] : ['-b', branch, path, from]))
  return path
}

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

// ---------- commands ----------

const label = (s) => [
  ...Object.entries(SWITCHES).map(([k, name]) => `${name}: ${k === 'selfImprove' ? s[k] : s[k] ? 'on' : 'off'}`),
  `Needs your approval: ${s.approvals.join(', ') || 'nothing'}`,
  `Ends at: ${s.end}`,
  `Subagents: ${Object.entries(s.subagents).map(([k, v]) => `${k} ${v}`).join(', ')}`,
  `Checks: ${s.checks.join(' ; ')}`,
  `Prepare a worktree with: ${s.prepare || 'nothing'}`,
].join('\n')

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
  const head = git(root.path, 'rev-parse', run.branch).out
  if (stages.verify?.result === 'pass' && stages.verify.commit !== head) problems.push('The run branch changed after verify. Verify the change, then run: stage verify again.')
  const incomplete = tickets.some((t) => t.state !== 'done') || Object.values(stages).some((s) => s.result === 'fail')
  if (!tickets.some((t) => t.state === 'done') && settings.end !== 'branch') problems.push('No ticket is done, so there is nothing to deliver. Tell the user, then run: abandon')
  if (settings.end === 'merged' && incomplete && !approvals.incomplete) problems.push('A ticket is not done or a stage failed. Do not merge. Ask the user, then run: approve incomplete --answer <words>')
  if (settings.approvals.includes('finish') && !approvals.finish) problems.push('The user wants to approve the end. Show the report, then run: approve finish --answer <words>')
  if (approvals.finish && approvals.finish.commit !== head) problems.push('The run branch changed after the user approved the end. Show the new report, then run: approve finish again.')
  if (!existsSync(runDir(run, 'report.md'))) problems.push('There is no report. Write summary.md, then run: report')
  return problems
}

function reportText(run) {
  const { settings, tickets, stages } = run
  const off = Object.keys(SWITCHES).filter((k) => !isOn(settings, k))
  const row = (...cells) => `| ${cells.map((c) => String(c ?? '').replaceAll('|', '\\|').replace(/\s*\n\s*/g, ' ')).join(' | ')} |`
  const pass = (t, k) => (t.checks[k] ? `pass (${t.checks[k].by})` : k === 'review' && !settings.review ? 'OFF' : '-')
  const failures = tickets.flatMap((t) => t.failures.map((f) => `- ${t.id}, try ${f.try}, ${f.kind} (${f.by}): ${f.reason}`))
  const left = tickets.filter((t) => t.state !== 'done')
  return [
    `# Factory report: ${run.idea}`, '',
    `Run \`${run.id}\`. Branch \`${run.branch}\`, from \`${run.base}\` at \`${run.baseCommit.slice(0, 8)}\`. Result: ${run.finished?.result ?? 'not delivered yet'}.`, '',
    ...(off.length ? ['## Switched off: these did not run', '', ...off.map((k) => `- **${SWITCHES[k]}**`), ''] : []),
    readFileSync(runDir(run, 'summary.md'), 'utf8').trim(), '',
    '## Tickets', '', row('Ticket', 'State', 'Failed tries', 'Tests', 'Acceptance', 'Review'), row('---', '---', '---', '---', '---', '---'),
    ...tickets.map((t) => row(`${t.id}: ${t.title}`, t.state, t.tries, pass(t, 'tests'), pass(t, 'accept'), pass(t, 'review'))), '',
    ...(left.length ? ['## Not done', '', ...left.map((t) => `- **${t.id}**: ${t.reason ?? `waits for ${t.blockedBy.join(', ')}`}`), ''] : []),
    ...(failures.length ? ['## Failed tries', '', ...failures, ''] : []),
    '## Stages', '', ...(Object.keys(stages).length ? Object.entries(stages).map(([k, s]) => `- ${SWITCHES[k]}: **${s.result}**. ${s.evidence}`) : ['- None recorded.']), '',
    '## Your approvals', '', ...(Object.keys(run.approvals).length ? Object.entries(run.approvals).map(([k, a]) => `- ${k}: "${a.answer}"`) : ['- None. The setup did not ask for one, or no answer is recorded.']), '',
  ].join('\n')
}

function writeReport(run) {
  if (!existsSync(runDir(run, 'summary.md'))) refuse(`Write ${runDir(run, 'summary.md')} first. SKILL.md, step 7, says what goes in it.`)
  writeFileSync(runDir(run, 'report.md'), reportText(run))
  return runDir(run, 'report.md')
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

  start([id], o) {
    if (!NAME.test(id ?? '')) refuse('Give the run a short name with small letters, digits and "-": start <run>')
    const settings = savedSettings() ?? refuse('There are no saved settings. Do the setup first.')
    if (o.confirm !== confirmCode(settings)) refuse(wrongCode)
    const active = activeRun()
    if (active) refuse(`Run "${active.id}" is active. Continue it (status), or end it (abandon --answer <words>).`)
    if (existsSync(at('runs', id))) refuse(`Run "${id}" exists. Use a different name.`)
    const base = requireText(o.base, '--base <branch>')
    const commit = git(root.path, 'rev-parse', '--verify', '--quiet', `${base}^{commit}`)
    if (!commit.ok) refuse(`"${base}" is not a commit. Name a branch that exists. A new repository needs one commit first.`)
    const run = { id, idea: requireText(o.idea, '--idea'), branch: `factory/${id}`, base, baseCommit: commit.out, started: now(), finished: null, settings, approvals: {}, stages: {}, tickets: [], log: [] }
    if (git(root.path, 'rev-parse', '--verify', '--quiet', `refs/heads/${run.branch}`).ok) refuse(`Branch ${run.branch} exists. Use a different run name.`)
    ignoreRuns()
    const tree = addTree(run, 'run', run.branch, commit.out)
    mkdirSync(runDir(run, 'tickets'), { recursive: true })
    writeJson(runDir(run, 'run.json'), run)
    const dirty = git(root.path, 'status', '--porcelain', '--untracked-files=no').out
    return `Run ${id} started.\nRun branch: ${run.branch}\nRun worktree: ${tree}\nNotes, spec and tickets: ${runDir(run)}${dirty ? '\nWARNING: your checkout has changes that are not committed. The run does not see them. Tell the user.' : ''}\nNext: ${nextStep(run)}`
  },

  status() {
    const run = currentRun()
    const lines = run.tickets.map((t) => `  ${t.id.padEnd(24)} ${t.state.padEnd(9)} failed tries ${t.tries}/${MAX_TRIES}${t.builder ? `  builder ${t.builder}` : ''}${t.blockedBy.length ? `  after ${t.blockedBy.join(', ')}` : ''}${t.reason ? `\n      ${t.reason}` : ''}`)
    const stages = Object.entries(run.stages).map(([k, s]) => `${k} ${s.result}`).join(', ')
    return [`Run ${run.id}: ${run.idea}`, label(run.settings), `Files: ${runDir(run)}`, `Run worktree: ${treeOf(run, 'run')}`, 'Tickets:', ...(lines.length ? lines : ['  none']), `Stages: ${stages || 'none'}`, `Next: ${nextStep(run)}`].join('\n')
  },

  plan([file]) {
    const added = readJson(file ?? refuse('Name the file: plan <tickets.json>'))
    return change((run) => {
      for (const n of ['grilling', 'abTest']) if (run.settings[n] && !run.stages[n]) refuse(`${SWITCHES[n]} is on, but has no result. The plan needs it. Do it, then run: stage ${n} --result pass|skipped --evidence <text>`)
      const problems = planProblems(run.tickets, added)
      for (const t of problems.length ? [] : added) {
        const path = runDir(run, 'tickets', `${t.id}.md`)
        if (!existsSync(path)) problems.push(`Write ${path} first.`)
        else if (!/^\s*- \[ \] \S/m.test(readFileSync(path, 'utf8'))) problems.push(`${path} has no acceptance criterion. Add lines that start with "- [ ] ".`)
      }
      if (problems.length) refuse(`The plan is not saved:\n- ${problems.join('\n- ')}`)
      for (const t of added) run.tickets.push({ id: t.id, title: t.title.trim(), blockedBy: t.blockedBy, state: 'todo', tries: 0, builder: null, commit: null, checks: {}, failures: [] })
      return `${added.length} tickets added. Next: ${nextStep(run)}`
    })
  },

  approve([what], o) {
    if (![...APPROVALS, 'incomplete'].includes(what)) refuse('Use: approve plan|design|finish|incomplete')
    const answer = requireText(o.answer, "--answer <the user's words>")
    return change((run) => {
      if (what === 'plan' && !run.tickets.length) refuse('There is no plan to approve. Run first: plan <tickets.json>')
      if (what === 'finish' && !existsSync(runDir(run, 'report.md'))) refuse('Show the user the report first. Run: report')
      run.approvals[what] = { answer, at: now(), ...(what === 'plan' ? { tickets: run.tickets.map((t) => t.id) } : {}), ...(what === 'finish' ? { commit: must(root.path, 'rev-parse', run.branch) } : {}) }
      return `Recorded. Next: ${nextStep(run)}`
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
      const t = ticketOf(run, id)
      if (needsPlanApproval(run, t)) refuse(`The user has not approved ticket "${id}". Show the plan, then run: approve plan --answer <words>`)
      if (t.state === 'parked') refuse(`Ticket "${id}" is parked: ${t.reason} Only the user can start it again: unpark ${id} --answer <words>`)
      if (t.state !== 'todo') refuse(`Ticket "${id}" is "${t.state}". Run: ready`)
      const open = t.blockedBy.filter((b) => ticketOf(run, b).state !== 'done')
      if (open.length) refuse(`Ticket "${id}" waits for ${open.join(', ')}. Run: ready`)
      const places = Math.max(1, run.settings.subagents.build)
      if (run.tickets.filter((x) => x.state === 'building').length >= places) refuse(`All ${places} builder places are in use. Wait for a builder to finish.`)
      const tree = addTree(run, t.id, branchOf(run, t), run.branch)
      Object.assign(t, { state: 'building', builder })
      const last = t.failures.at(-1)
      return [`${id}: try ${t.tries + 1} of ${MAX_TRIES}, builder ${builder}.`, `Worktree: ${tree}`, `Branch: ${branchOf(run, t)}`, `Ticket: ${runDir(run, 'tickets', `${id}.md`)}`,
        ...(run.settings.prepare ? [`Prepare: ${run.settings.prepare}`] : []), `Checks: ${run.settings.checks.join(' ; ')}`, ...(last ? [`Last failure (${last.kind}): ${last.reason}`] : [])].join('\n')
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
      Object.assign(t, { state: 'built', commit: must(tree, 'rev-parse', 'HEAD'), checks: {} })
      return `${id} is built at ${t.commit.slice(0, 8)}. Next: test ${id}`
    })
  },

  test([id]) {
    const run = currentRun()
    const t = ticketOf(run, id)
    sameCommit(run, t)
    const log = runDir(run, 'logs', `${id}-try${t.tries + 1}.log`)
    const result = runCommands(treeOf(run, t.id), projectChecks(run), log)
    return change((fresh) => {
      const f = ticketOf(fresh, id)
      if (f.commit !== t.commit) refuse(`Ticket "${id}" changed during the test. Run: status`)
      if (!result.ok) return `${countTry(fresh, f, 'tests', 'factory.mjs', result.reason)}\n\n${result.tail}`
      f.checks.tests = { by: 'factory.mjs', evidence: log }
      return `${id}: the project checks pass. Next: ${nextStep(fresh)}`
    })
  },

  check([id], o) {
    const by = requireText(o.by, '--by <name of the checker>')
    const kinds = (o.kind ?? 'accept').split(',').map((k) => k.trim())
    if (kinds.some((k) => !['accept', 'review'].includes(k))) refuse('Use --kind accept, --kind review, or --kind accept,review. The command "test" records the tests.')
    if (Boolean(o.pass) === (o.fail !== undefined)) refuse('Use one of these: --pass, or --fail <reason>.')
    return change((run) => {
      const t = ticketOf(run, id)
      sameCommit(run, t)
      if (by.toLowerCase() === t.builder.toLowerCase()) refuse(`"${by}" built this ticket, so "${by}" cannot check it. Use a different agent.`)
      if (!t.checks.tests) refuse(`Run the project checks first: test ${id}`)
      if (o.fail !== undefined) return countTry(run, t, kinds.join(', '), by, requireText(o.fail, '--fail <reason>'))
      const evidence = requireText(o.evidence, '--evidence <what the checker saw>')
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
      if (missing.length) refuse(`Ticket "${id}" still needs: ${missing.join(', ')}. ${missing[0] === 'tests' ? `Run: test ${id}` : `Run: check ${id} --by <name> --kind ${missing.join(',')} ...`}`)
      const tree = treeOf(run, 'run')
      const dirty = must(tree, 'status', '--porcelain', '--untracked-files=no')
      if (dirty) refuse(`The run worktree has changes that are not committed. Commit or remove them first:\n${dirty}`)
      const before = must(tree, 'rev-parse', 'HEAD')
      const merged = git(tree, 'merge', '--no-ff', '-m', `Merge ${id}: ${t.title}`, t.commit)
      if (!merged.ok) {
        git(tree, 'merge', '--abort')
        return change((fresh) => {
          Object.assign(ticketOf(fresh, id), { state: 'building', checks: {} })
          return `${id} does not merge: ${merged.err}\nThis is not a failed try. A builder must merge ${run.branch} into ${branchOf(run, t)} in its worktree and solve the conflict. Then run: built ${id}, and do all checks again.`
        })
      }
      const result = runCommands(tree, projectChecks(run), runDir(run, 'logs', `${id}-merged.log`))
      if (!result.ok) must(tree, 'reset', '--hard', before)
      return change((fresh) => {
        const f = ticketOf(fresh, id)
        if (!result.ok) return `The checks fail after the merge, so the merge is undone. The next builder must first merge ${run.branch} into its branch.\n${countTry(fresh, f, 'tests after merge', 'factory.mjs', result.reason)}\n\n${result.tail}`
        f.state = 'done'
        return `${id} is done.${dropTree(run, id)}\nNext: ${nextStep(fresh)}`
      })
    })
  },

  park([id], o) {
    const reason = requireText(o.reason, '--reason')
    return change((run) => {
      const t = ticketOf(run, id)
      if (['done', 'parked'].includes(t.state)) refuse(`Ticket "${id}" is "${t.state}".`)
      Object.assign(t, { state: 'parked', reason, builder: null })
      return `${id} is parked. Next: ${nextStep(run)}`
    })
  },

  unpark([id], o) {
    const answer = requireText(o.answer, "--answer <the user's words>")
    return change((run) => {
      const t = ticketOf(run, id)
      if (t.state !== 'parked') refuse(`Ticket "${id}" is "${t.state}", not parked.`)
      Object.assign(t, { state: 'todo', tries: 0, reason: undefined, checks: {} })
      return `${id} can start again with ${MAX_TRIES} tries ("${answer}"). Next: ${nextStep(run)}`
    })
  },

  stage([name], o) {
    if (!SWITCHES[name]) refuse(`Use one of these stages: ${Object.keys(SWITCHES).join(', ')}`)
    if (!['pass', 'fail', 'skipped'].includes(o.result)) refuse('Add --result pass, fail or skipped.')
    const evidence = requireText(o.evidence, '--evidence')
    return change((run) => {
      if (!isOn(run.settings, name)) refuse(`${SWITCHES[name]} is off in this run. The report says so. Do not record a result.`)
      if (name === 'abTest' && o.result === 'pass' && run.settings.approvals.includes('design') && !run.approvals.design) refuse('The user wants to pick the design. Show the scorecard, then run: approve design --answer <words>')
      if (['review', 'verify'].includes(name) && !run.tickets.some((t) => t.state === 'done') && o.result === 'pass') refuse('No ticket is done, so this stage has nothing to look at.')
      run.stages[name] = { result: o.result, evidence, at: now(), commit: must(root.path, 'rev-parse', run.branch) }
      return `Recorded. Next: ${nextStep(run)}`
    })
  },

  report() {
    return `${writeReport(currentRun())}\nNext: gate`
  },

  gate() {
    const run = currentRun()
    const problems = deliveryProblems(run)
    if (problems.length) refuse(`Do not deliver yet:\n- ${problems.join('\n- ')}`)
    const parked = run.tickets.some((t) => t.state !== 'done')
    const how = { branch: `Nothing to push. Run: finish --result ${run.branch}`, 'pull-request': `Push ${run.branch} and open a pull request${parked ? ' as a DRAFT, because a ticket is not done' : ''}. Then run: finish --result <link>`, merged: `Merge ${run.branch} into ${run.base}. Then run: finish --result <link or merge commit>` }
    return `The run may be delivered. ${how[run.settings.end]}`
  },

  finish(_, o) {
    const result = requireText(o.result, '--result')
    return change((run) => {
      const problems = deliveryProblems(run)
      if (problems.length) refuse(`The run cannot finish:\n- ${problems.join('\n- ')}`)
      const link = /^https?:\/\/\S+$/.test(result)
      if (run.settings.end === 'pull-request' && !link) refuse('The run ends at a pull request. Give its link: finish --result <link>')
      if (run.settings.end === 'merged' && !link && !git(root.path, 'merge-base', '--is-ancestor', run.branch, run.base).ok) refuse(`${run.branch} is not in ${run.base}. Merge it, or give the link of the merged pull request.`)
      run.finished = { at: now(), result }
      return `Run ${run.id} is finished. Report: ${writeReport(run)}${dropTree(run, 'run')}`
    })
  },

  abandon(_, o) {
    const answer = requireText(o.answer, "--answer <the user's words>")
    return change((run) => {
      run.finished = { at: now(), result: `abandoned: ${answer}` }
      return `Run ${run.id} is closed. Its branches and worktrees stay: ${at('worktrees', run.id)}`
    })
  },
}

function main() {
  const text = { type: 'string' }
  try {
    const { values, positionals: [name, ...rest] } = parseArgs({ allowPositionals: true, options: { idea: text, base: text, confirm: text, answer: text, builder: text, by: text, kind: text, pass: { type: 'boolean' }, fail: text, evidence: text, reason: text, result: text } })
    const command = Object.hasOwn(commands, name ?? '') ? commands[name] : refuse(`Use one of these commands: ${Object.keys(commands).join(', ')}`)
    console.log(command(rest, values))
  } catch (e) {
    if (!(e instanceof Refusal) && !e.code?.startsWith?.('ERR_PARSE_ARGS')) throw e
    console.error(`REFUSED: ${e.message}`)
    process.exitCode = 1
  }
}

main()

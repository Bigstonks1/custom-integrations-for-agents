// Finds what goes out of date in this repo: dead links, skills that the README does not show, and rules that two skills repeat. Node 18+, no packages.
//
//   node scripts/check-skills.mjs [repo folder]
import { readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { linkProblems, repeatLine, repeats, skillNames } from '../custom-skills/upkeep/upkeep.mjs'

export function repoProblems(repo) {
  const skillsDir = join(repo, 'custom-skills')
  const problems = []
  const skills = skillNames(skillsDir)
  const readme = readFileSync(join(repo, 'README.md'), 'utf8')
  const rows = new Map([...readme.matchAll(/^\| \[([\w-]+)\]\(custom-skills\/([\w-]+)\/SKILL\.md\)(.*)$/gm)].map((m) => [m[2], { label: m[1], rest: m[3] }]))

  for (const name of skills) {
    const text = readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8')
    const front = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? ''
    if (front.match(/^name:\s*(\S+)/m)?.[1] !== name) problems.push(`custom-skills/${name}/SKILL.md: "name" is not the folder name.`)
    if (!/^description:\s*\S/m.test(front)) problems.push(`custom-skills/${name}/SKILL.md: there is no description.`)
    const row = rows.get(name)
    if (!row) problems.push(`README.md: there is no row for ${name}.`)
    else {
      if (row.label !== name) problems.push(`README.md: the row "${row.label}" links to ${name}.`)
      const userOnly = /^disable-model-invocation:\s*true/m.test(front)
      if (userOnly !== row.rest.includes(`\`/${name}`)) problems.push(`README.md: ${name} is ${userOnly ? '' : 'not '}user-invoked only, but its row says something else.`)
    }
  }

  problems.push(...linkProblems(skillsDir, { extra: [join(repo, 'README.md')], label: (f) => relative(repo, f).replaceAll('\\', '/') }))
  const { exact, unused } = repeats(skillsDir)
  problems.push(...exact.map((r) => `${repeatLine(r)} Give it one home, or keep both on purpose: README.md, "One rule, one home".`))
  problems.push(...unused.map((text) => `custom-skills/upkeep/repeats.json: no skill has this sentence now: "${text}"`))
  return [...new Set(problems)]
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = repoProblems(resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..')))
  console.log(problems.length ? problems.join('\n') : 'Each link works, the README shows each skill, and no rule has two homes.')
  process.exitCode = problems.length ? 1 : 0
}

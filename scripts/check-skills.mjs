// Finds what goes out of date in this repo: dead links, and skills that the README does not show. Node 18+, no packages.
//
//   node scripts/check-skills.mjs [repo folder]
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const FENCE = /^(`{3,}|~{3,}).*?^\1/gms
const markdown = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  if (e.name === 'node_modules' || e.name.startsWith('.')) return []
  const path = join(dir, e.name)
  return e.isDirectory() ? markdown(path) : e.name.endsWith('.md') ? [path] : []
})

// A path in a code block is an example. A path with <...> or * is a pattern.
function linkedPaths(text) {
  const prose = text.replace(FENCE, '')
  const links = [...prose.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]).filter((l) => !/^([a-z]+:|#)/i.test(l))
  const names = [...prose.matchAll(/`((?:\.\.\/[\w-]+|references)\/[\w./-]+\.\w+)`/g)].map((m) => m[1])
  return [...links, ...names].map((l) => l.split('#')[0]).filter((l) => !/[<>*]/.test(l))
}

export function repoProblems(repo) {
  const skillsDir = join(repo, 'custom-skills')
  const problems = []
  const skills = readdirSync(skillsDir).filter((d) => existsSync(join(skillsDir, d, 'SKILL.md')))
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

  // A script path in a skill starts at that skill's folder, or at the named skill's folder.
  for (const file of [...markdown(skillsDir), join(repo, 'README.md')]) {
    const text = readFileSync(file, 'utf8')
    const at = relative(repo, file).replaceAll('\\', '/')
    for (const link of linkedPaths(text)) {
      const target = resolve(dirname(file), link)
      const fromSkill = at.startsWith('custom-skills/') ? resolve(skillsDir, at.split('/')[1], link) : target
      if (!existsSync(target) && !existsSync(fromSkill)) problems.push(`${at}: ${link} does not exist.`)
    }
    for (const [, folder, path] of text.matchAll(/<(this|skills|[\w-]+) folder>\/([\w./-]+\.\w+)/g)) {
      const base = folder === 'skills' ? skillsDir : folder === 'this' ? join(skillsDir, at.split('/')[1]) : join(skillsDir, folder)
      if (existsSync(base) && !existsSync(join(base, path))) problems.push(`${at}: <${folder} folder>/${path} does not exist.`)
    }
  }
  return [...new Set(problems)]
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = repoProblems(resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..')))
  console.log(problems.length ? problems.join('\n') : 'Each link works, and the README shows each skill.')
  process.exitCode = problems.length ? 1 : 0
}

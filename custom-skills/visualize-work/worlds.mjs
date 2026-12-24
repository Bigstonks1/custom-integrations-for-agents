// Three complete worlds. `work.mjs new` writes one as JSON into the project, and the agent then changes it to fit.
const post = (x, y, h, c) => [x, y, 0, 0.12, 0.12, h, c]
const counter = (w, body, top, h = 0.75) => [[0.05, 0.1, 0, w - 0.1, 0.8, h, body], [0, 0.05, h, w, 0.9, 0.1, top]]
const shelf = (w, wood, goods) => [
  [0, 0, 0, w, 0.12, 2, wood], [0, 0.12, 0, 0.1, 0.6, 2, wood], [w - 0.1, 0.12, 0, 0.1, 0.6, 2, wood],
  ...[0.1, 0.75, 1.4].flatMap((z, row) => [[0.1, 0.12, z, w - 0.2, 0.6, 0.08, wood],
    ...Array.from({ length: Math.floor((w - 0.3) / 0.45) }, (_, i) => [0.18 + i * 0.45, 0.22, z + 0.08, 0.34, 0.38, 0.26 + ((i + row) % 3) * 0.08, goods[(i + row * 2) % goods.length]])]),
]
const board = (w, frame, face, notes) => [post(0.1, 0.3, 0.5, frame), post(w - 0.22, 0.3, 0.5, frame), [0, 0.3, 0.5, w, 0.12, 1.4, frame], [0.1, 0.42, 0.6, w - 0.2, 0.05, 1.2, face],
  ...notes.map((c, i) => [0.25 + (i % 3) * ((w - 0.5) / 3), 0.47, 1.3 - Math.floor(i / 3) * 0.5, (w - 0.8) / 3, 0.03, 0.32, c])]
const table = (x, y, top, leg) => [[x + 0.35, y + 0.35, 0, 0.2, 0.2, 0.5, leg], [x, y, 0.5, 0.9, 0.9, 0.08, top]]

function restaurant() {
  const wood = '#a8683f', oak = '#c98d5a', tile = '#efe6d8', steel = '#b9c4c6', red = '#c8452f', green = '#5f8f5a', cream = '#fff6e3', dark = '#3d3a38'
  return {
    title: 'The Kitchen', about: 'Each agent is a cook. An order goes from the pantry to the guest.',
    style: { sky: '#f3dcc0', floor: '#e9c79c', line: '#dcb585', ink: '#3a2418', paper: '#fffaf0', accent: '#c8321e' },
    worker: { name: 'cook', hat: 'chef', hatColour: '#ffffff' },
    show: { agents: 'project', detail: 'work' },
    size: [17, 13], door: [16, 12],
    stations: [
      { id: 'pantry', label: 'Pantry', means: 'Reads or searches the code', at: [1, 1], size: [3, 1], does: ['read'], blocks: shelf(3, wood, [red, green, cream, '#e0a63a']) },
      { id: 'prep', label: 'Prep counter', means: 'Runs a command', at: [5, 1], size: [3, 1], does: ['run'], blocks: [...counter(3, tile, oak), [0.4, 0.3, 0.85, 0.7, 0.45, 0.06, cream], [0.55, 0.4, 0.91, 0.25, 0.25, 0.18, green], [1.7, 0.35, 0.85, 0.3, 0.3, 0.4, red], [2.3, 0.35, 0.85, 0.35, 0.35, 0.25, steel]] },
      { id: 'stove', label: 'Stove', means: 'Changes files', at: [9, 1], size: [3, 1], does: ['edit'], busy: 'steam', blocks: [[0, 0.05, 0, 3, 0.9, 0.85, steel], [0.2, 0.95, 0.15, 1.1, 0.03, 0.5, dark], [1.6, 0.95, 0.15, 1.1, 0.03, 0.5, dark], [0, 0, 0.85, 3, 0.08, 0.9, '#d9e0e0'], [0.35, 0.3, 0.85, 0.6, 0.5, 0.35, red], [1.3, 0.35, 0.85, 0.5, 0.45, 0.12, dark], [2.1, 0.3, 0.85, 0.6, 0.5, 0.45, steel]] },
      { id: 'pass', label: 'The pass', means: 'Runs tests, linters or a build: the head chef tastes it', at: [13, 1], size: [3, 1], does: ['test'], busy: 'blink', blocks: [...counter(3, wood, steel), post(0.1, 0.2, 1.9, dark), post(2.78, 0.2, 1.9, dark), [0, 0.15, 1.9, 3, 0.35, 0.12, dark], [0.4, 0.35, 0.85, 0.5, 0.5, 0.06, cream], [1.25, 0.35, 0.85, 0.5, 0.5, 0.06, cream], [2.1, 0.35, 0.85, 0.5, 0.5, 0.06, cream]] },
      { id: 'menu', label: 'Menu board', means: 'Plans, or loads a skill', at: [1, 5], size: [3, 1], does: ['plan'], blocks: board(3, wood, '#2f4a3f', [cream, '#e0a63a', cream, cream, red, cream]) },
      { id: 'phone', label: 'Market phone', means: 'Searches or opens the web', at: [5, 5], size: [2, 1], does: ['web'], busy: 'blink', blocks: [...counter(2, green, oak), [0.3, 0.3, 0.85, 0.5, 0.4, 0.22, dark], [0.25, 0.42, 1.07, 0.6, 0.15, 0.12, red], [1.2, 0.3, 0.85, 0.5, 0.5, 0.1, cream]] },
      { id: 'desk', label: 'Head chef\'s desk', means: 'Starts or messages another agent', at: [9, 5], size: [2, 1], does: ['delegate'], blocks: [...counter(2, wood, oak), [0.3, 0.3, 0.85, 0.7, 0.5, 0.05, cream], [1.4, 0.35, 0.85, 0.25, 0.25, 0.25, '#e0a63a']] },
      { id: 'bar', label: 'Bar', means: 'Uses another tool, or waits for its own agents', at: [13, 5], size: [3, 1], does: ['tool', 'wait'], blocks: [...counter(3, dark, oak, 0.9), ...[0.3, 0.8, 1.3, 2.2].map((x, i) => [x, 0.35, 1, 0.18, 0.18, 0.5, [green, red, '#e0a63a', '#7aa6b8'][i]])] },
      { id: 'staff', label: 'Staff table', means: 'Finished its turn: you can give it new work', at: [1, 9], size: [3, 2], does: ['rest'], blocks: [...table(0.1, 0.5, oak, wood), ...table(1.6, 0.5, oak, wood), [0.35, 0.8, 0.58, 0.25, 0.25, 0.18, cream]] },
      { id: 'guest', label: 'Your table', means: 'Waits for you: an answer or a permission', at: [6, 9], size: [3, 2], does: ['ask'], busy: 'blink', blocks: [[0, 0, 0, 3, 2, 0.05, red], [0.9, 0.55, 0.05, 1.2, 0.9, 0.65, cream], [0.85, 0.5, 0.7, 1.3, 1, 0.08, '#ffffff'], [1.35, 0.85, 0.78, 0.3, 0.3, 0.2, '#e0a63a'], [0.2, 0.7, 0.05, 0.45, 0.5, 0.45, wood], [0.2, 0.7, 0.5, 0.08, 0.5, 0.6, wood]] },
      { id: 'window', label: 'Serving window', means: 'Commits, pushes or opens a pull request', at: [12, 9], size: [3, 1], does: ['ship'], blocks: [...counter(3, red, cream), post(0.05, 0.15, 2, cream), post(2.83, 0.15, 2, cream), ...Array.from({ length: 6 }, (_, i) => [i * 0.5, 0, 2, 0.5, 0.95, 0.18, i % 2 ? cream : red])] },
    ],
    belts: [['pantry', 'prep'], ['prep', 'stove'], ['stove', 'pass']],
  }
}

function assemblyLine() {
  const steel = '#8fa3ad', blue = '#2f5d7c', yellow = '#f0b429', dark = '#29343b', white = '#f2f5f4', orange = '#e2703a', teal = '#3f8f88'
  const press = (c) => [[0, 0, 0, 3, 1, 0.5, dark], [0.1, 0.05, 0.5, 0.4, 0.9, 1.5, c], [2.5, 0.05, 0.5, 0.4, 0.9, 1.5, c], [0.1, 0.05, 2, 2.8, 0.9, 0.35, c], [1.1, 0.3, 1.35, 0.8, 0.4, 0.65, steel], [1, 0.25, 0.5, 1, 0.5, 0.25, yellow]]
  return {
    title: 'The Line', about: 'Each agent is a worker. A change moves along the line from the parts store to the loading dock.',
    style: { sky: '#cfdcdc', floor: '#b5c6c6', line: '#a3b7b8', ink: '#17252c', paper: '#f7faf8', accent: '#c23f12' },
    worker: { name: 'worker', hat: 'helmet', hatColour: yellow },
    show: { agents: 'project', detail: 'work' },
    size: [21, 12], door: [20, 11],
    stations: [
      { id: 'parts', label: 'Parts store', means: 'Reads or searches the code', at: [1, 5], size: [3, 1], does: ['read'], blocks: shelf(3, blue, [orange, yellow, white, teal]) },
      { id: 'assembly', label: 'Assembly', means: 'Changes files', at: [5, 5], size: [3, 1], does: ['edit'], busy: 'sparks', blocks: press(orange) },
      { id: 'machine', label: 'Machine', means: 'Runs a command', at: [9, 5], size: [3, 1], does: ['run'], busy: 'steam', blocks: [[0, 0, 0, 3, 1, 1.1, teal], [0.2, 0.2, 1.1, 0.5, 0.5, 1.1, steel], [1, 0.15, 1.1, 1.7, 0.6, 0.35, dark], [1.2, 1 - 0.03, 0.4, 1.3, 0.03, 0.45, white]] },
      { id: 'quality', label: 'Quality gate', means: 'Runs tests, linters or a build', at: [13, 5], size: [3, 1], does: ['test'], busy: 'blink', blocks: [[0, 0, 0, 3, 1, 0.5, dark], [0, 0, 0.5, 0.35, 1, 1.9, white], [2.65, 0, 0.5, 0.35, 1, 1.9, white], [0, 0, 2.4, 3, 1, 0.3, blue], [1.3, 0.35, 2.7, 0.35, 0.35, 0.3, yellow]] },
      { id: 'dock', label: 'Loading dock', means: 'Commits, pushes or opens a pull request', at: [17, 5], size: [3, 1], does: ['ship'], blocks: [[0, 0, 0, 3, 1, 0.35, steel], [0.15, 0.1, 0.35, 0.8, 0.8, 0.75, '#c99a5b'], [1.05, 0.1, 0.35, 0.8, 0.8, 0.55, '#c99a5b'], [0.4, 0.2, 1.1, 0.6, 0.6, 0.5, '#d9ad70'], [2, 0.1, 0.35, 0.85, 0.8, 0.9, '#c99a5b']] },
      { id: 'plans', label: 'Drawing board', means: 'Plans, or loads a skill', at: [1, 1], size: [3, 1], does: ['plan'], blocks: board(3, dark, '#31658a', [white, white, yellow, white]) },
      { id: 'radio', label: 'Radio room', means: 'Searches or opens the web', at: [6, 1], size: [2, 1], does: ['web'], busy: 'blink', blocks: [[0, 0, 0, 2, 1, 1.2, white], [0.2, 0.97, 0.5, 0.7, 0.03, 0.45, blue], [0, 0, 1.2, 2, 1, 0.12, blue], [1.4, 0.4, 1.32, 0.1, 0.1, 1.6, dark], [1.1, 0.42, 2.3, 0.7, 0.06, 0.08, dark]] },
      { id: 'foreman', label: 'Shift office', means: 'Starts or messages another agent', at: [11, 1], size: [3, 1], does: ['delegate'], blocks: [...counter(3, blue, white), [0.3, 0.25, 0.85, 0.7, 0.1, 0.5, dark], [1.5, 0.3, 0.85, 0.8, 0.5, 0.06, yellow]] },
      { id: 'tools', label: 'Tool wall', means: 'Uses another tool, or waits for its own agents', at: [17, 1], size: [3, 1], does: ['tool', 'wait'], blocks: board(3, dark, steel, [orange, yellow, orange, teal, orange, yellow]) },
      { id: 'break', label: 'Break area', means: 'Finished its turn: you can give it new work', at: [2, 9], size: [3, 1], does: ['rest'], blocks: [[0, 0.1, 0.35, 3, 0.7, 0.12, orange], [0.2, 0.3, 0, 0.2, 0.3, 0.35, dark], [2.6, 0.3, 0, 0.2, 0.3, 0.35, dark]] },
      { id: 'manager', label: 'Your desk', means: 'Waits for you: an answer or a permission', at: [9, 9], size: [3, 1], does: ['ask'], busy: 'blink', blocks: [...counter(3, '#6b4b3a', '#8d654d'), [1.2, 0.35, 0.85, 0.6, 0.4, 0.3, '#c23f12']] },
    ],
    belts: [['parts', 'assembly'], ['assembly', 'machine'], ['machine', 'quality'], ['quality', 'dock']],
  }
}

const house = (c, roof, h) => [[0.15, 0.15, 0, 2.7, 1.7, h, c], [0, 0, h, 3, 2, 0.18, roof], [0.4, 0.3, h + 0.18, 2.2, 1.4, 0.3, roof], [1.2, 1.85, 0, 0.5, 0.04, 0.75, '#5a3f35'],
  ...(h > 0.9 ? [[0.45, 1.85, 0.4, 0.45, 0.03, 0.4, '#ffe9a8'], [2, 1.85, 0.4, 0.45, 0.03, 0.4, '#ffe9a8']] : [])]

// Each large folder is a house. A house with more files is higher.
function town(folders) {
  const walls = ['#e98a6b', '#7fb3a6', '#f0c566', '#9d9ad0', '#d98fa6', '#8fbf6f', '#76a9d6', '#cfa77e']
  const roofs = ['#8c3b2a', '#2f6157', '#9a6b17', '#4c4a86', '#8a3e57', '#46702f', '#2d5f8e', '#7a5530']
  const most = Math.max(1, ...folders.map((f) => f.files))
  const perRow = 4
  const last = (f) => f.name.split('/').at(-1)
  const label = (f) => f.name === '.' ? 'Top of the repo' : folders.filter((o) => last(o) === last(f)).length > 1 ? f.name : last(f)
  const houses = folders.slice(0, 8).map((f, i) => ({
    id: `code-${f.name.replace(/[^\w-]+/g, '-')}`, label: label(f), means: f.name === '.' ? 'Files at the top of the repo' : `Works in ${f.name}/ (${f.files} files)`,
    at: [1 + (i % perRow) * 5, 5 + Math.floor(i / perRow) * 5], size: [3, 2], does: ['read', 'edit'], code: [f.name], busy: 'steam', blocks: house(walls[i], roofs[i], Number((0.75 + 0.85 * Math.sqrt(f.files / most)).toFixed(2))),
  }))
  const rows = Math.max(1, Math.ceil(houses.length / perRow))
  const y = 5 + rows * 5
  const stone = '#cfc8ba', dark = '#4b4a52', green = '#6fa05a'
  return {
    title: 'The Town', about: 'Each house is a folder of the code. An agent goes to the house where it reads or changes files.',
    style: { sky: '#cfe3d4', floor: '#a9cc95', line: '#9cc087', ink: '#20302a', paper: '#fbfdf7', accent: '#b8361f' },
    worker: { name: 'resident', hat: 'cap', hatColour: '#33475b' },
    show: { agents: 'project', detail: 'work' },
    size: [22, y + 4], door: [20, y + 3],
    stations: [
      ...houses,
      { id: 'hall', label: 'Town hall', means: 'Plans, or starts another agent', at: [1, 1], size: [3, 1], does: ['plan', 'delegate'], blocks: [[0, 0, 0, 3, 1, 0.2, stone], ...[0.15, 0.85, 1.95, 2.65].map((x) => [x, 0.75, 0.2, 0.2, 0.2, 1.2, '#ffffff']), [0.1, 0.05, 0.2, 2.8, 0.65, 1.2, stone], [0, 0, 1.4, 3, 1, 0.2, '#ffffff'], [1.2, 0.2, 1.6, 0.6, 0.6, 0.8, dark]] },
      { id: 'workshop', label: 'Workshop', means: 'Runs a command, or uses another tool', at: [6, 1], size: [3, 1], does: ['run', 'tool'], busy: 'steam', blocks: [[0, 0, 0, 3, 1, 1, '#b07b52'], [0, 0, 1, 3, 1, 0.15, dark], [2.3, 0.2, 1.15, 0.4, 0.4, 0.9, '#93453a'], [0.3, 0.97, 0, 1.1, 0.03, 0.8, dark]] },
      { id: 'inspector', label: 'Inspector', means: 'Runs tests, linters or a build', at: [11, 1], size: [3, 1], does: ['test'], busy: 'blink', blocks: [[0, 0, 0, 3, 1, 1.1, '#ffffff'], [0, 0, 1.1, 3, 1, 0.15, '#2d5f8e'], [1.3, 0.3, 1.25, 0.4, 0.4, 0.4, '#f0c566'], [0.4, 0.97, 0.3, 0.8, 0.03, 0.5, '#2d5f8e']] },
      { id: 'post', label: 'Post office', means: 'Searches or opens the web', at: [16, 1], size: [3, 1], does: ['web'], blocks: [[0, 0, 0, 3, 1, 1, '#e4b04a'], [0, 0, 1, 3, 1, 0.15, '#8c3b2a'], [2.2, 0.3, 1.15, 0.1, 0.1, 1.2, dark], [2.3, 0.32, 1.9, 0.6, 0.05, 0.4, '#b8361f']] },
      { id: 'park', label: 'Park', means: 'Finished its turn, or waits for its own agents', at: [1, y], size: [3, 1], does: ['rest', 'wait'], blocks: [[0, 0.1, 0.35, 1.6, 0.6, 0.1, '#b07b52'], [0.2, 0.25, 0, 0.15, 0.3, 0.35, dark], [1.2, 0.25, 0, 0.15, 0.3, 0.35, dark], [2.3, 0.4, 0, 0.2, 0.2, 0.8, '#7a5530'], [1.95, 0.05, 0.8, 0.95, 0.9, 0.9, green], [2.15, 0.25, 1.7, 0.55, 0.5, 0.45, green]] },
      { id: 'square', label: 'Your bell', means: 'Waits for you: an answer or a permission', at: [8, y], size: [3, 1], does: ['ask'], busy: 'blink', blocks: [[0.6, 0, 0, 1.8, 1, 0.25, stone], [0.8, 0.3, 0.25, 0.2, 0.3, 1.5, '#7a5530'], [2, 0.3, 0.25, 0.2, 0.3, 1.5, '#7a5530'], [0.7, 0.2, 1.75, 1.6, 0.5, 0.15, '#b8361f'], [1.25, 0.25, 1.1, 0.5, 0.4, 0.5, '#e4b04a']] },
      { id: 'harbour', label: 'Harbour', means: 'Commits, pushes or opens a pull request', at: [15, y], size: [3, 1], does: ['ship'], blocks: [[0, 0, 0, 3, 1, 0.08, '#76a9d6'], [0.4, 0.2, 0.08, 1.9, 0.6, 0.35, '#8c3b2a'], [1.2, 0.45, 0.43, 0.1, 0.1, 1.5, dark], [1.3, 0.47, 0.75, 0.75, 0.05, 1, '#ffffff']] },
      { id: 'crossroads', label: 'Crossroads', means: 'Reads or changes files with no house', at: [20, 6], size: [1, 1], does: ['read', 'edit'], blocks: [[0.42, 0.42, 0, 0.16, 0.16, 1.7, '#7a5530'], [0.1, 0.45, 1.3, 0.8, 0.08, 0.25, '#ffffff'], [0.2, 0.45, 0.95, 0.75, 0.08, 0.25, '#f0c566']] },
    ],
    belts: [],
  }
}

export const WORLDS = {
  restaurant: { by: 'step', make: restaurant },
  'assembly-line': { by: 'step', make: assemblyLine },
  town: { by: 'code', make: town },
}

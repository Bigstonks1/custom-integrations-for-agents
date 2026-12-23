// Draws the tickets of a plan and what blocks them, for the approval and the report.

// A round holds the tickets that can run at the same time, after all the rounds before it.
function rounds(tickets) {
  const byId = new Map(tickets.map((t) => [t.id, t]))
  const round = (t) => Math.max(0, ...t.blockedBy.map((b) => 1 + round(byId.get(b))))
  const all = []
  for (const t of tickets) (all[round(t)] ??= []).push(t)
  return all
}

const asText = (tickets) => rounds(tickets).flatMap((group, i) => [
  `Round ${i + 1}${group.length > 1 ? ' (can run at the same time)' : ''}`,
  ...group.map((t) => `  [${t.id}] ${t.title}${t.blockedBy.length ? `\n      <--needs-- ${t.blockedBy.map((b) => `[${b}]`).join(' ')}` : ''}`),
])

const asMermaid = (tickets) => {
  const node = new Map(tickets.map((t, i) => [t.id, `t${i + 1}`]))
  return [
    'flowchart LR',
    ...tickets.map((t) => `  ${node.get(t.id)}["${t.id}: ${t.title.replaceAll('"', '#quot;')}"]`),
    ...tickets.flatMap((t) => t.blockedBy.map((b) => `  ${node.get(b)} -->|blocks| ${node.get(t.id)}`)),
  ]
}

// Excalidraw and draw.io are files that an agent draws, so this map is text for them.
export const drawPlan = (tickets, method) => ['```' + (method === 'mermaid' ? 'mermaid' : 'text'), ...(method === 'mermaid' ? asMermaid(tickets) : asText(tickets)), '```'].join('\n')

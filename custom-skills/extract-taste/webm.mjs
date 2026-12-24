// Writes VP8 chunks that Chrome encoded into a .webm file, so a recording needs no ffmpeg.

const size = (n) => {
  const b = Buffer.alloc(8)
  b.writeBigUInt64BE(BigInt(n))
  b[0] = 1
  return b
}
const box = (id, ...parts) => {
  const body = Buffer.concat(parts)
  return Buffer.concat([Buffer.from(id, 'hex'), size(body.length), body])
}
const uint = (id, n, bytes = 4) => {
  const b = Buffer.alloc(8)
  b.writeBigUInt64BE(BigInt(n))
  return box(id, b.subarray(8 - bytes))
}
const text = (id, s) => box(id, Buffer.from(s))
const float = (id, n) => {
  const b = Buffer.alloc(8)
  b.writeDoubleBE(n)
  return box(id, b)
}

// chunks: [{ ms, key, data: Buffer }] in order, the first one a key frame
export function webm(chunks, { width, height, durationMs }) {
  const head = box('1A45DFA3', uint('4286', 1, 1), uint('42F7', 1, 1), uint('42F2', 4, 1), uint('42F3', 8, 1), text('4282', 'webm'), uint('4287', 2, 1), uint('4285', 2, 1))
  const info = box('1549A966', uint('2AD7B1', 1_000_000), text('4D80', 'extract-taste'), text('5741', 'extract-taste'), float('4489', durationMs))
  const tracks = box('1654AE6B', box('AE', uint('D7', 1, 1), uint('73C5', 1, 1), uint('83', 1, 1), text('86', 'V_VP8'), box('E0', uint('B0', width, 2), uint('BA', height, 2))))
  const clusters = []
  for (const c of chunks) {
    if (c.key) clusters.push({ ms: c.ms, blocks: [] })
    const own = clusters[clusters.length - 1]
    const lead = Buffer.alloc(4)
    lead[0] = 0x81
    lead.writeInt16BE(c.ms - own.ms, 1)
    lead[3] = c.key ? 0x80 : 0
    own.blocks.push(box('A3', lead, c.data))
  }
  const built = clusters.map((c) => ({ ms: c.ms, data: box('1F43B675', uint('E7', c.ms), ...c.blocks) }))
  // The index comes before the pictures, and has a fixed size for each entry, so its own length is known first
  const cues = (first) => {
    let at = first
    return box('1C53BB6B', ...built.map((c) => {
      const cue = box('BB', uint('B3', c.ms), box('B7', uint('F7', 1, 1), uint('F1', at)))
      at += c.data.length
      return cue
    }))
  }
  const index = cues(info.length + tracks.length + cues(0).length)
  return Buffer.concat([head, box('18538067', info, tracks, index, ...built.map((c) => c.data))])
}

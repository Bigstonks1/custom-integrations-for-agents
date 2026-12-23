// Draws a WAV file as one picture: pitch, frequencies and loudness over time. For an agent that cannot listen. Node 18+, no packages.
//
//   node look-sound.mjs <sound.wav> <picture.png>
//
// It shows what is in the sound. It cannot say if the sound is good.
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { deflateSync } from 'node:zlib'

const LOW_NOTE = 36
const HIGH_NOTE = 108
const TOP_HZ = 8000
const FLOOR_DB = -60
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

const db = (value) => 20 * Math.log10(Math.max(value, 1e-9))
const noteName = (n) => `${NOTES[n % 12]}${Math.floor(n / 12) - 1}`

// Returns { rate, samples }, with all the channels mixed to one, from -1 to 1.
export function readWav(b) {
  if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WAVE') throw new Error('This is not a WAV file. Convert it first, for example: ffmpeg -i <file> <out.wav>')
  let format, data
  for (let at = 12; at + 8 <= b.length;) {
    const id = b.toString('latin1', at, at + 4)
    const size = b.readUInt32LE(at + 4)
    const body = b.subarray(at + 8, at + 8 + size)
    if (id === 'fmt ') {
      const tag = body.readUInt16LE(0)
      format = { tag: tag === 0xfffe ? body.readUInt16LE(24) : tag, channels: body.readUInt16LE(2), rate: body.readUInt32LE(4), bits: body.readUInt16LE(14) }
    }
    if (id === 'data') data = body
    at += 8 + size + (size % 2)
  }
  const read = {
    '1/16': (i) => data.readInt16LE(i) / 2 ** 15,
    '1/24': (i) => data.readIntLE(i, 3) / 2 ** 23,
    '1/32': (i) => data.readInt32LE(i) / 2 ** 31,
    '3/32': (i) => data.readFloatLE(i),
  }[`${format?.tag}/${format?.bits}`]
  if (!read || !data) throw new Error('Use a WAV file with PCM of 16, 24 or 32 bits, or with 32-bit float.')
  const { bits, channels, rate } = format
  const width = bits / 8
  const samples = new Float64Array(Math.floor(data.length / width / channels))
  if (!samples.length) throw new Error('The WAV file has no sound data.')
  for (let i = 0; i < samples.length; i++) for (let c = 0; c < channels; c++) samples[i] += read((i * channels + c) * width) / channels
  return { rate, samples }
}

// The strength of each frequency from 0 to half the rate, around the sample `centre`. `size` is a power of 2.
function spectrum(samples, centre, size) {
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  for (let i = 0, j = 0; i < size; i++) {
    re[j] = (samples[centre - size / 2 + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size))
    let bit = size >> 1
    while (j & bit) { j ^= bit; bit >>= 1 }
    j |= bit
  }
  for (let half = 1; half < size; half *= 2) {
    for (let k = 0; k < half; k++) {
      const wr = Math.cos((Math.PI * k) / half)
      const wi = -Math.sin((Math.PI * k) / half)
      for (let a = k; a < size; a += 2 * half) {
        const b = a + half
        const tr = re[b] * wr - im[b] * wi
        const ti = re[b] * wi + im[b] * wr
        re[b] = re[a] - tr
        im[b] = im[a] - ti
        re[a] += tr
        im[a] += ti
      }
    }
  }
  return Float64Array.from({ length: size / 2 }, (_, i) => Math.hypot(re[i], im[i]) / (size / 4))
}

// One column for each step of time. `loudness` is in dB below the loudest moment.
export function analyse({ rate, samples }, columns = 1100) {
  const sizeOf = (seconds) => 2 ** Math.round(Math.log2(rate * seconds))
  const [long, short, half] = [sizeOf(0.18), sizeOf(0.03), Math.round(rate * 0.025)]
  const strongest = (sizes, size, hzFrom, hzTo) => {
    const from = Math.round((hzFrom * size) / rate)
    let most = 0
    for (let i = from; i <= Math.max(from, Math.floor((hzTo * size) / rate)); i++) most = Math.max(most, sizes[i] ?? 0)
    return most
  }
  const hz = (note) => 440 * 2 ** ((note - 69) / 12)
  const pitch = []
  const frequency = []
  const level = []
  for (let x = 0; x < columns; x++) {
    const centre = Math.floor(((x + 0.5) * samples.length) / columns)
    const slow = spectrum(samples, centre, long)
    const quick = spectrum(samples, centre, short)
    pitch.push(Array.from({ length: HIGH_NOTE - LOW_NOTE + 1 }, (_, i) => strongest(slow, long, hz(LOW_NOTE + i - 0.45), hz(LOW_NOTE + i + 0.45))))
    frequency.push(Array.from({ length: 200 }, (_, i) => strongest(quick, short, (i * TOP_HZ) / 200, ((i + 1) * TOP_HZ) / 200)))
    let sum = 0
    for (let i = centre - half; i < centre + half; i++) sum += (samples[i] ?? 0) ** 2
    level.push(Math.sqrt(sum / (2 * half)))
  }
  const loudest = Math.max(...level)
  let peak = 0
  let clipped = 0
  for (const s of samples) {
    peak = Math.max(peak, Math.abs(s))
    if (Math.abs(s) >= 0.999) clipped++
  }
  const loudness = level.map((v) => (loudest ? Math.max(FLOOR_DB, db(v / loudest)) : FLOOR_DB))
  return { seconds: samples.length / rate, peak, clipped, pitch, frequency, loudness }
}

export const strongestNote = (column) => LOW_NOTE + column.indexOf(Math.max(...column))

// ---------- the picture ----------

// Each letter is 3 dots wide and 5 dots high. One digit is one row.
const FONT = {
  0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71222', 8: '75757', 9: '75717',
  A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', L: '44447', M: '57755', N: '65555',
  O: '25552', P: '65644', Q: '25573', R: '65655', S: '34216', T: '72222', U: '55557', W: '55775', Y: '55222', Z: '71247', '-': '00700', '.': '00002', ':': '02020',
}

const crc = (bytes) => {
  let c = ~0
  for (const byte of bytes) {
    c ^= byte
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0)
  }
  return ~c >>> 0
}

function png(width, height, pixels) {
  const number = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b }
  const chunk = (name, body) => {
    const named = Buffer.concat([Buffer.from(name), body])
    return Buffer.concat([number(body.length), named, number(crc(named))])
  }
  const line = width * 3
  const rows = Buffer.alloc(height * (line + 1))
  for (let y = 0; y < height; y++) pixels.copy(rows, y * (line + 1) + 1, y * line, (y + 1) * line)
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', Buffer.concat([number(width), number(height), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

export function draw({ seconds, pitch, frequency, loudness }) {
  const left = 64
  const columns = loudness.length
  const pitchRow = 5
  const pitchArea = { top: 28, high: pitch[0].length * pitchRow }
  const frequencyArea = { top: pitchArea.top + pitchArea.high + 40, high: frequency[0].length }
  const loudArea = { top: frequencyArea.top + frequencyArea.high + 40, high: 150 }
  const width = left + columns + 24
  const height = loudArea.top + loudArea.high + 34
  const pixels = Buffer.alloc(width * height * 3, 16)

  const box = (x, y, w, h, color) => {
    for (let j = Math.max(0, y); j < Math.min(height, y + h); j++) for (let i = Math.max(0, x); i < Math.min(width, x + w); i++) pixels.set(color, (j * width + i) * 3)
  }
  const write = (text, x, y) => [...text.toUpperCase()].forEach((letter, n) => [...(FONT[letter] ?? '00000')].forEach((row, j) => {
    for (let i = 0; i < 3; i++) if (Number(row) & (4 >> i)) box(x + n * 8 + i * 2, y + j * 2, 2, 2, [225, 225, 225])
  }))
  // From black at `floor` dB, through red, to yellow at 0 dB.
  const heat = (value, floor) => {
    const v = Math.min(1, Math.max(0, 1 - value / floor))
    return [255 * Math.min(1, v * 1.5), 255 * Math.max(0, v * 1.4 - 0.4), 90 * Math.sin(Math.PI * v)].map(Math.round)
  }
  const loudestOf = (rows) => rows.reduce((most, row) => Math.max(most, ...row), 1e-9)

  write('Pitch: one row for each semitone', left, 8)
  const pitchMost = loudestOf(pitch)
  const rowOf = (note) => pitchArea.top + pitchArea.high - (note - LOW_NOTE + 1) * pitchRow
  pitch.forEach((column, x) => column.forEach((v, i) => box(left + x, rowOf(LOW_NOTE + i), 1, pitchRow, heat(db(v / pitchMost), -40))))
  for (let note = LOW_NOTE; note <= HIGH_NOTE; note += 12) write(noteName(note), 20, rowOf(note) - 3)

  write('Frequency in Hz', left, frequencyArea.top - 18)
  const frequencyMost = loudestOf(frequency)
  frequency.forEach((column, x) => column.forEach((v, i) => box(left + x, frequencyArea.top + frequencyArea.high - 1 - i, 1, 1, heat(db(v / frequencyMost), -70))))
  for (let hz = 0; hz <= TOP_HZ; hz += 2000) write(String(hz), 20, frequencyArea.top + Math.round((1 - hz / TOP_HZ) * (frequencyArea.high - 10)))

  write('Loudness in dB below the loudest moment', left, loudArea.top - 18)
  const depth = (level) => Math.round((level / FLOOR_DB) * (loudArea.high - 1))
  loudness.forEach((v, x) => box(left + x, loudArea.top + depth(v), 1, loudArea.high - depth(v), [240, 170, 60]))
  for (let level = 0; level >= FLOOR_DB; level -= 12) {
    box(left, loudArea.top + depth(level), columns, 1, [90, 90, 100])
    write(String(level), 20, loudArea.top + depth(level) - 5)
  }

  const step = [0.1, 0.25, 0.5, 1, 2, 5, 10, 30, 60, 300, 600].find((s) => seconds / s <= 24) ?? 3600
  for (let n = 0; n * step <= seconds; n++) {
    const x = left + Math.round(((n * step) / seconds) * (columns - 1))
    for (const { top, high } of [pitchArea, frequencyArea, loudArea]) box(x, top + high, 1, 5, [160, 160, 160])
    write(`${Number((n * step).toFixed(2))}s`, x - 6, loudArea.top + loudArea.high + 10)
  }
  return png(width, height, pixels)
}

export function describe({ seconds, peak, clipped, loudness }) {
  const parts = Math.min(24, Math.max(1, Math.round(seconds)))
  const at = (i) => Math.floor((i * loudness.length) / parts)
  const levels = Array.from({ length: parts }, (_, i) => Math.round(Math.max(...loudness.slice(at(i), at(i + 1)))))
  return [
    `Length: ${seconds.toFixed(2)} s. Peak: ${peak ? `${db(peak).toFixed(1)} dB` : 'none, this is silence'}.${clipped ? ` ${clipped} samples are at the limit, so the sound can be distorted.` : ''}`,
    `Loudest level in each part of ${(seconds / parts).toFixed(1)} s, in dB below the loudest moment: ${levels.join(' ')}`,
  ].join('\n')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [sound, picture] = process.argv.slice(2)
  if (!sound || !picture) { console.error('Use: node look-sound.mjs <sound.wav> <picture.png>'); process.exit(2) }
  try {
    const seen = analyse(readWav(readFileSync(sound)))
    writeFileSync(picture, draw(seen))
    console.log(`${describe(seen)}\nNow open the picture: ${picture}`)
  } catch (error) {
    console.error(`${sound}: ${error.message}`)
    process.exitCode = 1
  }
}

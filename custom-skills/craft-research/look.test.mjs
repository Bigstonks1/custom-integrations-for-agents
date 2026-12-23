import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { inflateSync } from 'node:zlib'
import { analyse, describe, readWav, strongestNote } from './look-sound.mjs'

const RATE = 22050
const tone = (hz, seconds, level) => Array.from({ length: RATE * seconds }, (_, i) => level * Math.sin((2 * Math.PI * hz * i) / RATE))

function wav(samples, { bits = 16, tag = 1, channels = 1 } = {}) {
  const width = bits / 8
  const b = Buffer.alloc(44 + samples.length * width)
  b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16)
  b.writeUInt16LE(tag, 20); b.writeUInt16LE(channels, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * width * channels, 28)
  b.writeUInt16LE(width * channels, 32); b.writeUInt16LE(bits, 34); b.write('data', 36); b.writeUInt32LE(samples.length * width, 40)
  samples.forEach((s, i) => (tag === 3 ? b.writeFloatLE(s, 44 + i * 4) : b.writeIntLE(Math.round(s * (2 ** (bits - 1) - 1)), 44 + i * width, width)))
  return b
}

test('the picture data has the notes and the levels of the sound', () => {
  const seen = analyse(readWav(wav([...tone(440, 1, 0.8), ...tone(261.63, 1, 0.2)])), 40)
  assert.equal(seen.seconds, 2)
  assert.equal(strongestNote(seen.pitch[10]), 69)
  assert.equal(strongestNote(seen.pitch[30]), 60)
  assert.ok(Math.abs(seen.loudness[10]) < 0.5)
  assert.ok(Math.abs(seen.loudness[30] + 12) < 0.5)
  assert.match(describe(seen), /Length: 2\.00 s\. Peak: -1\.9 dB\.\n.*: 0 -12$/)
})

test('it reads the usual WAV formats, and mixes the channels', () => {
  const one = tone(440, 0.5, 0.5)
  const both = one.flatMap((s) => [s, 0])
  for (const format of [{ bits: 24 }, { bits: 32 }, { bits: 32, tag: 3 }]) assert.ok(Math.abs(analyse(readWav(wav(one, format)), 10).peak - 0.5) < 0.01)
  assert.ok(Math.abs(analyse(readWav(wav(both, { channels: 2 })), 10).peak - 0.25) < 0.01)
  assert.match(describe(analyse(readWav(wav(tone(440, 0.5, 1))), 10)), /samples are at the limit/)
  assert.match(describe(analyse(readWav(wav(tone(440, 0.5, 0))), 10)), /silence/)
  assert.throws(() => readWav(Buffer.from('ID3 this is an mp3 file')), /not a WAV file/)
  assert.throws(() => readWav(wav([])), /no sound data/)
})

test('the command writes a PNG that has the size it says', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'look '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(join(dir, 'a.wav'), wav(tone(440, 1, 0.5)))
  const run = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('./look-sound.mjs', import.meta.url)), ...args], { cwd: dir, encoding: 'utf8' })
  assert.match(run('a.wav', 'a.png').stdout, /Now open the picture: a\.png/)
  const png = readFileSync(join(dir, 'a.png'))
  assert.equal(png.toString('latin1', 1, 4), 'PNG')
  const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)]
  const size = png.readUInt32BE(33)
  assert.equal(inflateSync(png.subarray(41, 41 + size)).length, height * (width * 3 + 1))
  writeFileSync(join(dir, 'b.wav'), 'no sound')
  const failed = run('b.wav', 'b.png')
  assert.equal(failed.status, 1)
  assert.match(failed.stderr, /b\.wav: This is not a WAV file/)
})

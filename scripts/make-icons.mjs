import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const CRC = new Int32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c
})
const crc32 = (buf) => {
  let c = -1
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}
const chunk = (type, data) => {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'ascii')
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

const roundRect = (x, y, x0, y0, x1, y1, r) => {
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const qx = Math.abs(x - cx) - ((x1 - x0) / 2 - r)
  const qy = Math.abs(y - cy) - ((y1 - y0) / 2 - r)
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}
const inside = (d) => d <= 0

const PINK = [255, 147, 176]
const BLUE = [134, 204, 255]
const ORANGE = [255, 185, 94]
const GREEN = [151, 224, 140]
const INK = [32, 24, 19]

function sample(x, y, tray) {
  const m = tray ? 0.02 : 0.06
  if (!inside(roundRect(x, y, m, m, 1 - m, 1 - m, 0.22))) return null
  const left = x < 0.5
  const top = y < 0.5
  const [cx, cy] = [left ? 0.28 : 0.72, top ? 0.28 : 0.72]
  const from = Math.hypot(x - cx, y - cy)
  if (top && left) return from < 0.15 && from > 0.045 ? INK : PINK
  if (top) return Math.abs(x - cx) < 0.05 && Math.abs(y - cy) < 0.14 ? INK : BLUE
  if (left) {
    const hand = Math.abs(x - cx) < 0.025 && y > cy - 0.11 && y < cy
    return from < 0.15 && !hand ? INK : ORANGE
  }
  return inside(roundRect(x, y, cx - 0.14, cy - 0.08, cx + 0.14, cy + 0.08, 0.08)) &&
    Math.hypot(x - cx - 0.06, y - cy) > 0.055
    ? INK
    : GREEN
}

function draw(size, tray = false) {
  const out = Buffer.alloc(size * size * 4)
  const ss = 5
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let j = 0; j < ss; j++) {
        for (let i = 0; i < ss; i++) {
          const c = sample((px + (i + 0.5) / ss) / size, (py + (j + 0.5) / ss) / size, tray)
          if (!c) continue
          r += c[0]
          g += c[1]
          b += c[2]
          a++
        }
      }
      const o = (py * size + px) * 4
      if (a) {
        out[o] = Math.round(r / a)
        out[o + 1] = Math.round(g / a)
        out[o + 2] = Math.round(b / a)
      }
      out[o + 3] = Math.round((a / (ss * ss)) * 255)
    }
  }
  return png(size, out)
}

mkdirSync('resources', { recursive: true })
mkdirSync('build', { recursive: true })
writeFileSync('resources/icon.png', draw(512))
writeFileSync('build/icon.png', draw(512))
writeFileSync('resources/tray.png', draw(32, true))
console.log('Wrote resources/icon.png, build/icon.png, resources/tray.png')

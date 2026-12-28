export const HANDS = ['pad', 'shapes', 'numpad', 'wheel', 'edge', 'codes', 'sounds', 'ear'] as const
export type Hand = (typeof HANDS)[number]

export const SHAPES = ['C', 'L', 'O', 'S', 'V', 'Z'] as const
export const FLICKS = ['up', 'right', 'down', 'left'] as const
export type Slot = (typeof SHAPES)[number] | (typeof FLICKS)[number] | 'knock' | 'clap'

/** What a gesture can do. Anything else is the path of a program to open. */
export const DEEDS = {
  toggle: 'Play or pause',
  next: 'Next song',
  prev: 'Previous song',
  mute: 'Mute',
  shot: 'Pin a part of the screen',
  read: 'Copy text from the screen',
  colour: 'Copy a colour',
  focus: 'Hide the other windows',
  desktop: 'Show the desktop',
  clips: 'Clipboard',
  repos: 'Repos',
  panel: 'Tactless',
  lock: 'Lock the PC'
} as const
export type Deed = keyof typeof DEEDS
export const isDeed = (value: string): value is Deed => Object.hasOwn(DEEDS, value)

export const FIRST_SLOTS: Record<Slot, string> = {
  up: 'panel',
  right: 'shot',
  down: 'desktop',
  left: 'clips',
  C: 'clips',
  L: 'lock',
  O: 'focus',
  S: 'shot',
  V: 'mute',
  Z: 'toggle',
  knock: 'toggle',
  clap: 'lock'
}

export const deedName = (deed: string): string =>
  isDeed(deed)
    ? DEEDS[deed]
    : deed
        .split('\\')
        .at(-1)!
        .replace(/\.lnk$/i, '')

const FAR = 40

export function flickOf(x: number, y: number): number | null {
  if (Math.hypot(x, y) < FAR) return null
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? 1 : 3
  return y > 0 ? 2 : 0
}

export type Point = [number, number]
const POINTS = 32
const LEAST_LENGTH = 90
const MOST_DIFFERENT = 0.17

const lengthOf = (line: Point[]): number =>
  line.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - line[i][0], y - line[i][1]), 0)

function even(line: Point[]): Point[] {
  const step = lengthOf(line) / (POINTS - 1)
  const result: Point[] = [line[0]]
  let left = step
  let [x, y] = line[0]
  for (const [nextX, nextY] of line.slice(1)) {
    let far = Math.hypot(nextX - x, nextY - y)
    while (far >= left && far > 0 && result.length < POINTS) {
      x += ((nextX - x) * left) / far
      y += ((nextY - y) * left) / far
      result.push([x, y])
      far = Math.hypot(nextX - x, nextY - y)
      left = step
    }
    left -= far
    x = nextX
    y = nextY
  }
  while (result.length < POINTS) result.push(line.at(-1)!)
  return result
}

function fit(line: Point[]): Point[] {
  const xs = line.map(([x]) => x)
  const ys = line.map(([, y]) => y)
  const [left, top] = [Math.min(...xs), Math.min(...ys)]
  const size = Math.max(Math.max(...xs) - left, Math.max(...ys) - top) || 1
  const middle = line.reduce(([a, b], [x, y]) => [a + x / line.length, b + y / line.length], [0, 0])
  return line.map(([x, y]) => [(x - middle[0]) / size, (y - middle[1]) / size])
}

const arc = (from: number, to: number, x = 0, y = 0, size = 1): Point[] =>
  Array.from({ length: 25 }, (_, i) => {
    const angle = ((from + ((to - from) * i) / 24) * Math.PI) / 180
    return [x + Math.cos(angle) * size, y + Math.sin(angle) * size]
  })

const DRAWN: Record<(typeof SHAPES)[number], Point[][]> = {
  C: [arc(-45, -315)],
  L: [
    [
      [0, 0],
      [0, 3],
      [2, 3]
    ]
  ],
  O: [arc(-90, -450), arc(-90, 270), arc(0, 360), arc(180, -180), arc(180, 540)],
  S: [[...arc(-30, -270, 0, -1), ...arc(-90, 150, 0, 1)]],
  V: [
    [
      [0, 0],
      [1, 2],
      [2, 0]
    ]
  ],
  Z: [
    [
      [0, 0],
      [2, 0],
      [0, 2],
      [2, 2]
    ]
  ]
}
const TEMPLATES = SHAPES.flatMap((name) =>
  DRAWN[name].map((line) => ({ name, line: fit(even(line)) }))
)

export function shapeOf(line: Point[]): (typeof SHAPES)[number] | null {
  if (line.length < 4 || lengthOf(line) < LEAST_LENGTH) return null
  const drawn = fit(even(line))
  const scores = TEMPLATES.map(({ name, line: template }) => {
    const away = (points: Point[]): number =>
      points.reduce((sum, [x, y], i) => {
        const [tx, ty] = template[i]
        return sum + Math.hypot(x - tx, y - ty)
      }, 0) / POINTS
    return { name, away: Math.min(away(drawn), away([...drawn].reverse())) }
  }).sort((a, b) => a.away - b.away)
  return scores[0].away < MOST_DIFFERENT ? scores[0].name : null
}

const KEYS = ['789', '456', '123', '0.\n']
export const digitAt = (x: number, y: number): string =>
  KEYS[Math.min(3, Math.max(0, Math.floor(y * 4)))][Math.min(2, Math.max(0, Math.floor(x * 3)))]

export type Heard = 'knock' | 'clap'
const LOUD = 0.05
const LOUDER_THAN_ROOM = 7
const CLAP_CROSSINGS = 0.12
const FADES_MS = 110
const [CLOSEST_MS, FURTHEST_MS] = [130, 650]
const QUIET_MS = 450

/** Hears two short, sharp sounds of the same kind, with quiet before and after. */
export class Ear {
  private room = 0.005
  private hit: { at: number; peak: number; crossings: number } | null = null
  private hits: { at: number; kind: Heard | null }[] = []

  /** `loud` is the average loudness of a few milliseconds, `crossings` how often the wave changes sides, from 0 to 1. */
  hear(at: number, loud: number, crossings: number): Heard | null {
    if (this.hit) {
      if (loud > this.hit.peak) this.hit = { ...this.hit, peak: loud, crossings }
      const faded = loud < this.hit.peak * 0.3
      if (faded || at - this.hit.at > FADES_MS) {
        const kind = this.hit.crossings > CLAP_CROSSINGS ? 'clap' : 'knock'
        this.hits.push({ at: this.hit.at, kind: faded ? kind : null })
        this.hit = null
      }
      return null
    }
    const last = this.hits.at(-1)
    if (loud > Math.max(LOUD, this.room * LOUDER_THAN_ROOM) && at - (last?.at ?? -1e9) > 80) {
      this.hit = { at, peak: loud, crossings }
      return null
    }
    this.room += (Math.min(loud, 0.1) - this.room) * 0.02
    if (!last || at - last.at < QUIET_MS) return null
    const [first, second] = this.hits
    const two = this.hits.length === 2 && first.kind && first.kind === second.kind
    const apart = two ? second.at - first.at : 0
    if (this.hits.length === 1 && at - last.at < FURTHEST_MS) return null
    this.hits = []
    return two && apart >= CLOSEST_MS && apart <= FURTHEST_MS ? first.kind : null
  }
}

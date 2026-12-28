import { expect, test } from 'vitest'
import { deedName, digitAt, Ear, flickOf, shapeOf, type Heard, type Point } from './hands'

const walk = (corners: Point[], shake = 0): Point[] =>
  corners.slice(1).flatMap(([x, y], i) => {
    const [fromX, fromY] = corners[i]
    return Array.from({ length: 12 }, (_, step): Point => {
      const share = step / 12
      const off = Math.sin((i * 12 + step) * 2.3) * shake
      return [fromX + (x - fromX) * share + off, fromY + (y - fromY) * share - off]
    })
  })
const round = (from: number, to: number, wide = 100, tall = 100): Point[] =>
  Array.from({ length: 30 }, (_, i) => {
    const angle = ((from + ((to - from) * i) / 29) * Math.PI) / 180
    return [Math.cos(angle) * wide, Math.sin(angle) * tall]
  })

test('knows the letters, also when they are shaky, narrow or drawn backwards', () => {
  const L = walk(
    [
      [0, 0],
      [0, 200],
      [130, 200]
    ],
    5
  )
  const V = walk(
    [
      [0, 0],
      [70, 180],
      [150, 0]
    ],
    5
  )
  const Z = walk(
    [
      [0, 0],
      [150, 0],
      [0, 160],
      [150, 160]
    ],
    5
  )
  const S = [
    ...round(-30, -270, 60, 60),
    ...round(-90, 150, 60, 60).map(([x, y]): Point => [x, y + 120])
  ]
  expect([L, V, Z, S].map(shapeOf)).toEqual(['L', 'V', 'Z', 'S'])
  expect(shapeOf([...Z].reverse())).toBe('Z')
  expect(shapeOf(round(-50, -300, 80, 110))).toBe('C')
  expect(shapeOf(round(-90, -440, 100, 90))).toBe('O')
  expect(shapeOf(round(-90, 260, 90, 100))).toBe('O')
})

test('does nothing for a line, a scribble or a twitch', () => {
  expect(
    shapeOf(
      walk([
        [0, 0],
        [300, 0]
      ])
    )
  ).toBe(null)
  expect(
    shapeOf(
      walk([
        [0, 0],
        [100, 10],
        [0, 20],
        [100, 30],
        [0, 40],
        [100, 50],
        [0, 60]
      ])
    )
  ).toBe(null)
  expect(
    shapeOf(
      walk([
        [0, 0],
        [0, 20],
        [10, 20]
      ])
    )
  ).toBe(null)
  expect(shapeOf([])).toBe(null)
})

test('a flick has four ways, and a small move has none', () => {
  expect([
    flickOf(0, -80),
    flickOf(90, 20),
    flickOf(5, 70),
    flickOf(-60, 0),
    flickOf(9, 9)
  ]).toEqual([0, 1, 2, 3, null])
})

test('the touchpad has the keys of a numpad', () => {
  expect([
    digitAt(0.1, 0.1),
    digitAt(0.5, 0.4),
    digitAt(0.9, 0.6),
    digitAt(0, 1),
    digitAt(1, 1)
  ]).toEqual(['7', '5', '3', '0', '\n'])
})

test('names what a gesture does', () => {
  expect(deedName('lock')).toBe('Lock the PC')
  expect(deedName('C:\\Start\\Google Chrome.lnk')).toBe('Google Chrome')
  expect(deedName('constructor')).toBe('constructor')
})

type Sound = { at: number; crossings: number; long?: number }
function listen(sounds: Sound[], room = 0.004): Heard[] {
  const ear = new Ear()
  const heard: Heard[] = []
  for (let at = 0; at < 4000; at += 5) {
    let [loud, crossings] = [room, 0.05]
    for (const sound of sounds) {
      const since = at - sound.at
      if (since < 0 || since > 1500) continue
      const now = 0.4 * Math.exp(-since / (sound.long ?? 18))
      if (now > loud) [loud, crossings] = [now, sound.crossings]
    }
    const got = ear.hear(at, loud, crossings)
    if (got) heard.push(got)
  }
  return heard
}
const [KNOCK, CLAP] = [0.03, 0.3]

test('two knocks or two claps count once', () => {
  expect(
    listen([
      { at: 1000, crossings: KNOCK },
      { at: 1300, crossings: KNOCK }
    ])
  ).toEqual(['knock'])
  expect(
    listen([
      { at: 1000, crossings: CLAP },
      { at: 1450, crossings: CLAP }
    ])
  ).toEqual(['clap'])
})

test('one, three, mixed, slow or long sounds do nothing', () => {
  const at = (...times: number[]): Sound[] => times.map((time) => ({ at: time, crossings: CLAP }))
  expect(listen(at(1000))).toEqual([])
  expect(listen(at(1000, 1250, 1500))).toEqual([])
  expect(listen(at(1000, 2000))).toEqual([])
  expect(
    listen([
      { at: 1000, crossings: KNOCK },
      { at: 1300, crossings: CLAP }
    ])
  ).toEqual([])
  expect(listen(at(1000, 1400).map((sound) => ({ ...sound, long: 300 })))).toEqual([])
  expect(listen(at(1000, 1300), 0.09)).toEqual([])
})

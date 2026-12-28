import { expect, test } from 'vitest'
import { FIRST_SLOTS } from '../shared/hands'
import { HandReader } from './hands'

function reader() {
  const did: string[] = []
  let now = 1000
  let volume = 40
  const hands = new HandReader(
    {
      run: (deed) => did.push(deed),
      volume: () => volume,
      setVolume: (level) => {
        volume = Math.round(level)
      },
      brightness: () => 50,
      send: (command) => did.push(command),
      digit: (digit) => did.push(digit),
      aim: () => {},
      note: (title) => did.push(`note ${title}`),
      slots: () => FIRST_SLOTS
    },
    () => now
  )
  const touch = (x: number, y: number, numpad = false): void =>
    hands.hear({ t: 'touch', x, y, count: 1 }, numpad)
  const lift = (numpad = false): void => hands.hear({ t: 'touch', count: 0, x: 0, y: 0 }, numpad)
  return {
    hands,
    did,
    touch,
    lift,
    hold: (what: string | null) => hands.hear({ t: 'held', what }, false),
    move: (x: number, y: number) => hands.hear({ t: 'moved', x, y }, false),
    volume: () => volume,
    pass: (ms: number) => (now += ms)
  }
}

test('hold the key and move the mouse up for volume, or sideways once for the next song', () => {
  const { hold, move, volume, did } = reader()
  hold('pad')
  move(0, -40)
  move(3, -40)
  expect(volume()).toBe(60)
  hold(null)
  hold('pad')
  for (let i = 0; i < 6; i++) move(60, 0)
  expect(did).toEqual(['next'])
  expect(volume()).toBe(60)
})

test('the left edge of the touchpad is the volume, a tap plays and a swipe skips', () => {
  const { hold, touch, lift, volume, did, pass } = reader()
  hold('pad')
  touch(0.1, 0.8)
  touch(0.1, 0.6)
  expect(volume()).toBe(66)
  lift()
  touch(0.5, 0.5)
  pass(100)
  lift()
  touch(0.7, 0.5)
  touch(0.3, 0.5)
  touch(0.2, 0.5)
  lift()
  expect(did).toEqual(['toggle', 'prev'])
})

test('the numpad types on a tap, and not when the finger moves or rests', () => {
  const { touch, lift, did, pass } = reader()
  touch(0.5, 0.4, true)
  lift(true)
  touch(0.5, 0.4, true)
  touch(0.8, 0.4, true)
  lift(true)
  touch(0.5, 0.4, true)
  pass(600)
  lift(true)
  expect(did).toEqual(['5'])
})

test('a flick on the wheel runs what is there, and letting go in the middle does not', () => {
  const { hold, move, did } = reader()
  hold('wheel')
  move(80, 4)
  hold(null)
  hold('wheel')
  move(5, 5)
  hold(null)
  expect(did).toEqual([FIRST_SLOTS.right])
})

test('a drawn letter runs what it is for', () => {
  const { hold, move, did } = reader()
  hold('shapes')
  for (let i = 0; i < 10; i++) move(0, 20)
  for (let i = 0; i < 10; i++) move(13, 0)
  hold(null)
  expect(did).toEqual(['note L', FIRST_SLOTS.L])
})

test('scrolling at the right edge is the volume, and at the top the desktops', () => {
  const { hands, volume, did } = reader()
  hands.hear({ t: 'edge', side: 'right', by: 2 }, false)
  hands.hear({ t: 'edge', side: 'top', by: -1 }, false)
  expect(volume()).toBe(48)
  expect(did).toEqual(['chord 17+91+39'])
})

import { expect, test } from 'vitest'
import { span } from '../shared/clock'
import { Awake } from './awake'

function at(minutes: number) {
  let now = 1_000_000
  return { awake: new Awake(minutes, () => now), pass: (min: number) => (now += min * 60_000) }
}

test('stays on for the chosen time and ends once', () => {
  const { awake, pass } = at(60)
  awake.turn(true)
  pass(10)
  expect(awake.state).toEqual({ on: true, minutes: 60, left: 50, app: null })
  expect(awake.over()).toBe(false)
  pass(50)
  expect(awake.over()).toBe(true)
  expect(awake.over()).toBe(false)
  expect(awake.state).toEqual({ on: false, minutes: 60, left: null, app: null })
})

test('no limit never ends', () => {
  const { awake, pass } = at(0)
  awake.turn(true)
  pass(100_000)
  expect(awake.over()).toBe(false)
  expect(awake.state.left).toBe(null)
})

test('turning the knob while on starts again, while off it only sets', () => {
  const { awake, pass } = at(30)
  awake.choose(60)
  expect(awake.state).toEqual({ on: false, minutes: 60, left: null, app: null })
  awake.turn(true)
  pass(59)
  awake.choose(120)
  expect(awake.state.left).toBe(120)
  awake.choose(7)
  expect(awake.state.minutes).toBe(120)
})

test('waiting for an app has no time limit, and a mode leaves the knob alone', () => {
  const { awake, pass } = at(15)
  awake.during('python')
  pass(500)
  expect(awake.over()).toBe(false)
  expect(awake.state).toEqual({ on: true, minutes: 0, left: null, app: 'python' })
  awake.turn(true, 0)
  expect(awake.state.app).toBe(null)
  awake.turn(false)
  expect(awake.state.minutes).toBe(15)
})

test('says how long in few words', () => {
  expect([0, 15, 60, 119, 480].map(span)).toEqual(['∞', '15 min', '1 h', '1 h 59', '8 h'])
})

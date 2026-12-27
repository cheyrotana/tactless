import { expect, test } from 'vitest'
import { clock } from '../shared/clock'
import { Countdown } from './timer'

function at() {
  let now = 1_000_000
  return { timer: new Countdown(25, () => now), pass: (seconds: number) => (now += seconds * 1000) }
}

test('counts down, pauses and goes on', () => {
  const { timer, pass } = at()
  expect(clock(timer.state)).toBe('25')
  timer.toggle()
  pass(61)
  expect(clock(timer.state)).toBe('23:59')
  timer.toggle()
  pass(500)
  expect(clock(timer.state)).toBe('23:59')
  timer.toggle()
  pass(1)
  expect(clock(timer.state)).toBe('23:58')
})

test('finishes once, even after the PC slept past the end', () => {
  const { timer, pass } = at()
  timer.set(1)
  timer.toggle()
  pass(59)
  expect(timer.finish()).toBe(false)
  pass(4000)
  expect(timer.finish()).toBe(true)
  expect(timer.finish()).toBe(false)
  expect(timer.state).toEqual({ minutes: 1, left: 60, running: false })
})

test('turning the dial stops the timer and stays between 1 and 60', () => {
  const { timer } = at()
  timer.toggle()
  timer.set(0)
  expect(timer.state).toEqual({ minutes: 1, left: 60, running: false })
  timer.set(99)
  expect(timer.state.minutes).toBe(60)
})

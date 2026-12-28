import { expect, test } from 'vitest'
import { minutesLeft, percentOf, ranLow, strength, wantsDark } from '../shared/power'
import type { Battery } from '../shared/types'
import { Bedtime } from './bedtime'

const battery: Battery = {
  plugged: false,
  charging: false,
  left: 10_000,
  full: 20_000,
  designed: 40_000,
  rate: 5_000,
  volts: 12_000
}
const at = (left: number, plugged = false): Battery => ({ ...battery, left, plugged })

test('says how long the battery lasts, or takes to fill', () => {
  expect(percentOf(battery)).toBe(50)
  expect(minutesLeft(battery)).toBe(120)
  expect(minutesLeft({ ...at(15_000, true), charging: true })).toBe(60)
  expect(minutesLeft(at(20_000, true))).toBe(null)
  expect(minutesLeft({ ...battery, rate: null })).toBe(null)
})

test('warns once when the battery gets low, or when unplugged while low', () => {
  expect(ranLow(at(4_200), at(4_000), 20)).toBe(true)
  expect(ranLow(at(4_000), at(3_900), 20)).toBe(false)
  expect(ranLow(at(3_000, true), at(3_000), 20)).toBe(true)
  expect(ranLow(at(3_000), at(3_000, true), 20)).toBe(false)
})

test('turns off at the chosen time, after one warning', () => {
  let now = new Date(2026, 11, 28, 23, 0).getTime()
  const bed = new Bedtime(1, 0, () => now)
  expect(bed.check()).toBe(null)
  bed.turn(true)
  expect(bed.check()).toBe(null)
  now += (2 * 60 - 1) * 60_000
  expect(bed.check()).toBe('warn')
  expect(bed.check()).toBe(null)
  now += 60_000
  expect(bed.check()).toBe('off')
  expect(bed.state.on).toBe(false)
  expect(bed.check()).toBe(null)
})

test('does not turn off in the morning when the PC slept through it', () => {
  let now = new Date(2026, 11, 28, 23, 0).getTime()
  const bed = new Bedtime(1, 0, () => now)
  bed.turn(true)
  now += 9 * 60 * 60_000
  expect(bed.check()).toBe('missed')
  expect(bed.state.on).toBe(false)
})

test('the clock wheels go round, and moving them while on moves the time', () => {
  let now = new Date(2026, 11, 28, 12, 0).getTime()
  const bed = new Bedtime(23, 55, () => now)
  bed.set(24, 60)
  expect(bed.state).toEqual({ hour: 0, minute: 0, on: false })
  bed.turn(true)
  bed.set(12, -55)
  now += 5 * 60_000
  expect(bed.check()).toBe('off')
})

test('signal and light', () => {
  expect([-120, -100, -61, -50, -30].map(strength)).toEqual([0, 0, 78, 100, 100])
  expect([5, 30, 200].map(wantsDark)).toEqual([true, null, false])
})

import type { Battery } from './types'

export const percentOf = ({ left, full }: Battery): number =>
  full ? Math.min(100, Math.round((left / full) * 100)) : 0

export function minutesLeft({ plugged, charging, left, full, rate }: Battery): number | null {
  if (!rate || (plugged && !charging)) return null
  return Math.round(((charging ? Math.max(0, full - left) : left) / rate) * 60)
}

export const ranLow = (before: Battery, now: Battery, level: number): boolean =>
  !now.plugged && percentOf(now) <= level && (before.plugged || percentOf(before) > level)

export const strength = (dbm: number): number => Math.min(100, Math.max(0, 2 * (dbm + 100)))

const DARK_BELOW = 15
const LIGHT_ABOVE = 60

/** Null in between, so that a passing shadow does not make Windows flicker. */
export const wantsDark = (lux: number): boolean | null =>
  lux < DARK_BELOW ? true : lux > LIGHT_ABOVE ? false : null

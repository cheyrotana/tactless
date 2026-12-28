import type { Battery } from './types'

export const percentOf = ({ left, full }: Battery): number =>
  full ? Math.min(100, Math.round((left / full) * 100)) : 0

export function minutesLeft({ plugged, charging, left, full, rate }: Battery): number | null {
  if (!rate || (plugged && !charging)) return null
  return Math.round(((charging ? Math.max(0, full - left) : left) / rate) * 60)
}

export const ranLow = (before: Battery, now: Battery, level: number): boolean =>
  !now.plugged && percentOf(now) <= level && (before.plugged || percentOf(before) > level)

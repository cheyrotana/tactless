import type { Timer } from './types'

export function clock({ minutes, left, running }: Timer): string {
  if (!running && left === minutes * 60) return String(minutes)
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
}

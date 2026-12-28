import type { Timer } from './types'

export function clock({ minutes, left, running }: Timer): string {
  if (!running && left === minutes * 60) return String(minutes)
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
}

export function span(minutes: number): string {
  if (!minutes) return '∞'
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (!hours) return `${rest} min`
  return rest ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h`
}

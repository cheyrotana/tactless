import type { Mode } from '../shared/types'

export type Plan = {
  /** 'before' is the volume from before the first mode was picked. */
  volume: number | 'before' | 'muted'
  awake: boolean
  minutes?: number
  pause?: true
}

export const PLANS: Record<Mode, Plan> = {
  Everyday: { volume: 'before', awake: false },
  Study: { volume: 30, awake: true, minutes: 25 },
  Class: { volume: 'muted', awake: true },
  Away: { volume: 'muted', awake: true, pause: true },
  Sleep: { volume: 10, awake: false, pause: true }
}

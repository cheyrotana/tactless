import { app } from 'electron'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { FIRST_SLOTS, type Hand, type Slot } from '../shared/hands'
import {
  PINNABLE,
  type Pinnable,
  type Placed,
  type PortSides,
  type Repo,
  type Way
} from '../shared/types'

export type Saved = {
  minutes: number
  system: boolean
  /** What the keep awake knob is set to. */
  awake: number
  widgets: Record<Pinnable, boolean>
  island: { shown: boolean; timer?: boolean; place: [number, number] | null }
  /** Files the user chose to keep, and when. */
  kept: Record<string, number>
  clips: boolean
  repos: Repo[]
  reposAt: number
  way?: Way
  ports: PortSides
  warn: number
  off: [number, number]
  dark: boolean
  spaces: Placed[][]
  calendar: string | null
  away: boolean
  alerts: boolean
  hands: {
    on: Partial<Record<Hand, boolean>>
    slots: Record<Slot, string>
    codes: [string, string][]
  }
  /** What closing the lid did before Tactless changed it, plugged in and on battery. */
  lidWas: [number, number] | null
  places: Partial<Record<Pinnable, [number, number]>>
}

const DEFAULTS: Saved = {
  minutes: 25,
  system: true,
  awake: 0,
  widgets: Object.fromEntries(PINNABLE.map((tool) => [tool, false])) as Saved['widgets'],
  island: { shown: true, place: null },
  kept: {},
  clips: true,
  repos: [],
  reposAt: 0,
  ports: [[], []],
  warn: 20,
  off: [1, 0],
  dark: false,
  spaces: [[], [], []],
  calendar: null,
  away: false,
  alerts: true,
  hands: { on: {}, slots: FIRST_SLOTS, codes: [] },
  lidWas: null,
  places: {}
}

const file = (): string => join(app.getPath('userData'), 'tactless.json')

export function load(): Saved {
  try {
    const defaults = structuredClone(DEFAULTS)
    const saved: Partial<Saved> = JSON.parse(readFileSync(file(), 'utf8'))
    return { ...defaults, ...saved, widgets: { ...defaults.widgets, ...saved.widgets } }
  } catch {
    return structuredClone(DEFAULTS)
  }
}

export function save(saved: Saved): void {
  writeFileSync(file() + '.new', JSON.stringify(saved, null, 2))
  renameSync(file() + '.new', file())
}

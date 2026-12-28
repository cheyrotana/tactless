import { app } from 'electron'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Hand } from '../shared/hands'
import {
  PINNABLE,
  type App,
  type OnIsland,
  type Pinnable,
  type Placed,
  type PortSides,
  type Repo,
  type Way
} from '../shared/types'
import { islandOf, STARTERS } from './island'

export type Saved = {
  minutes: number
  system: boolean
  /** What the keep awake knob is set to. */
  awake: number
  widgets: Record<Pinnable, boolean>
  island: { shown: boolean; tools: OnIsland[]; place: [number, number] | null }
  /** Files the user chose to keep, and when. */
  kept: Record<string, number>
  clips: boolean
  repos: Repo[]
  reposAt: number
  way?: Way
  ports: PortSides
  warn: number
  off: [number, number]
  spaces: Placed[][]
  /** The apps that stay open in Focus. */
  keep: App[]
  calendar: string | null
  away: boolean
  alerts: boolean
  hands: {
    on: Partial<Record<Hand, boolean>>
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
  island: { shown: true, tools: STARTERS, place: null },
  kept: {},
  clips: true,
  repos: [],
  reposAt: 0,
  ports: [[], []],
  warn: 20,
  off: [1, 0],
  spaces: [[], [], []],
  keep: [],
  calendar: null,
  away: false,
  alerts: true,
  hands: { on: {}, codes: [] },
  lidWas: null,
  places: {}
}

const file = (): string => join(app.getPath('userData'), 'tactless.json')

export function load(): Saved {
  try {
    const defaults = structuredClone(DEFAULTS)
    const saved: Partial<Saved> = JSON.parse(readFileSync(file(), 'utf8'))
    return {
      ...defaults,
      ...saved,
      widgets: Object.fromEntries(
        PINNABLE.map((tool) => [tool, saved.widgets?.[tool] ?? false])
      ) as Saved['widgets'],
      island: islandOf(saved.island ?? defaults.island)
    }
  } catch {
    return structuredClone(DEFAULTS)
  }
}

export function save(saved: Saved): void {
  writeFileSync(file() + '.new', JSON.stringify(saved, null, 2))
  renameSync(file() + '.new', file())
}

import { app } from 'electron'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Pinnable, Repo, Way } from '../shared/types'

export type Saved = {
  minutes: number
  system: boolean
  widgets: Record<Pinnable, boolean>
  island: { shown: boolean; timer?: boolean; place: [number, number] | null }
  /** Files the user chose to keep, and when. */
  kept: Record<string, number>
  clips: boolean
  repos: Repo[]
  reposAt: number
  way?: Way
  places: Partial<Record<Pinnable, [number, number]>>
}

const DEFAULTS: Saved = {
  minutes: 25,
  system: true,
  widgets: { music: false, timer: false },
  island: { shown: true, place: null },
  kept: {},
  clips: true,
  repos: [],
  reposAt: 0,
  places: {}
}

const file = (): string => join(app.getPath('userData'), 'tactless.json')

export function load(): Saved {
  try {
    return { ...structuredClone(DEFAULTS), ...JSON.parse(readFileSync(file(), 'utf8')) }
  } catch {
    return structuredClone(DEFAULTS)
  }
}

export function save(saved: Saved): void {
  writeFileSync(file() + '.new', JSON.stringify(saved, null, 2))
  renameSync(file() + '.new', file())
}

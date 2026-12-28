import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, expect, test, vi } from 'vitest'
import { PINNABLE } from '../shared/types'
import { load } from './store'

const folder = vi.hoisted(() => ({ path: '' }))
vi.mock('electron', () => ({ app: { getPath: () => folder.path } }))
folder.path = mkdtempSync(join(tmpdir(), 'tactless-store-'))
afterAll(() => rmSync(folder.path, { recursive: true }))

test('tools that were taken out are forgotten, and the rest is kept', () => {
  const old = {
    minutes: 40,
    widgets: { music: true, mac: true, wheel: true },
    island: { shown: true, tools: ['timer', 'pad', 'wifi'], place: null },
    hands: { on: { edge: true, wheel: true }, slots: { up: 'panel' }, codes: [[';hi', 'Hello']] },
    ports: [['power'], []]
  }
  writeFileSync(join(folder.path, 'tactless.json'), JSON.stringify(old))
  const saved = load()
  expect(saved.minutes).toBe(40)
  expect(Object.keys(saved.widgets)).toEqual([...PINNABLE])
  expect(saved.widgets.music).toBe(true)
  expect(saved.island.tools).toEqual(['timer'])
  expect(saved.hands.on.edge).toBe(true)
  expect(saved.hands.codes).toEqual([[';hi', 'Hello']])
})

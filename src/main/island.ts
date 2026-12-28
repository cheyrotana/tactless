import type { Rectangle } from 'electron'
import { ON_ISLAND, type IslandPlace, type OnIsland } from '../shared/types'

export const ISLAND = { width: 460, height: 420 }
const HALF = 19
const SNAP = 24

/** `middle` is where the user dropped the island, or null for its first place at the top. */
export function placeIsland(
  middle: [number, number] | null,
  area: Rectangle
): { bounds: Rectangle; place: IslandPlace } {
  const { width, height } = ISLAND
  const centre = area.x + area.width / 2
  const clamp = (value: number, low: number, high: number): number =>
    Math.round(Math.min(high, Math.max(low, value)))

  let x = middle ? clamp(middle[0], area.x, area.x + area.width) : centre
  const y = middle ? clamp(middle[1], area.y + HALF, area.y + area.height - HALF) : area.y + HALF
  const glued = y - HALF < area.y + SNAP
  if (glued && Math.abs(x - centre) < SNAP) x = centre
  const low = y > area.y + area.height / 2
  const left = clamp(x - width / 2, area.x, area.x + area.width - width)
  const top = glued ? area.y : low ? y + HALF - height : y - HALF
  return { bounds: { x: left, y: top, width, height }, place: { at: x - left, glued, low } }
}

export const STARTERS: OnIsland[] = ['volume', 'light', 'awake', 'focus', 'shot', 'clips']

type Kept = { shown: boolean; tools: OnIsland[]; place: [number, number] | null }

/** Up to 0.1.1 the timer was the only tool that could be on the island. */
export function islandOf(island: Partial<Kept> & { timer?: boolean }): Kept {
  const { shown = true, place = null, timer = false } = island
  const tools = island.tools ?? (timer ? ['timer', ...STARTERS] : STARTERS)
  return { shown, place, tools: ON_ISLAND.filter((tool) => tools.includes(tool)) }
}

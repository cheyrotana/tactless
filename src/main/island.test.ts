import { expect, test } from 'vitest'
import { ISLAND, islandOf, placeIsland, STARTERS } from './island'

const area = { x: 0, y: 0, width: 1920, height: 1032 }

test('starts at the top, in the middle', () => {
  expect(placeIsland(null, area)).toEqual({
    bounds: { x: 730, y: 0, ...ISLAND },
    place: { at: 230, glued: true, low: false }
  })
})

test('snaps back to the top and the middle when dropped close to them', () => {
  expect(placeIsland([970, 30], area)).toEqual(placeIsland(null, area))
  expect(placeIsland([400, 30], area).place).toEqual({ at: 230, glued: true, low: false })
})

test('opens upwards in the lower half, and never leaves the screen', () => {
  const { bounds, place } = placeIsland([5000, 5000], area)
  expect(place).toEqual({ at: 460, glued: false, low: true })
  expect(bounds).toEqual({ x: 1460, y: 612, ...ISLAND })
})

test('an island saved by an older version gets the first tools, and keeps its timer', () => {
  expect(islandOf({ shown: false, timer: true, place: [5, 6] })).toEqual({
    shown: false,
    place: [5, 6],
    tools: ['timer', ...STARTERS]
  })
  expect(islandOf({ timer: false }).tools).toEqual(STARTERS)
})

test('an island emptied by hand stays empty', () => {
  expect(islandOf({ tools: [] }).tools).toEqual([])
})

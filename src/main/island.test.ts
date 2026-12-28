import { expect, test } from 'vitest'
import { ISLAND, placeIsland } from './island'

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
  expect(bounds).toEqual({ x: 1460, y: 796, ...ISLAND })
})

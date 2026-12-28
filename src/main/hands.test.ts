import { expect, test } from 'vitest'
import { HandReader } from './hands'

test('scrolling at the right edge is the volume, and at the top the desktops', () => {
  const sent: string[] = []
  let volume = 40
  const hands = new HandReader({
    volume: () => volume,
    setVolume: (level) => (volume = level),
    send: (command) => sent.push(command)
  })
  hands.edge('right', 2)
  hands.edge('top', -1)
  expect(volume).toBe(48)
  expect(sent).toEqual(['chord 17+91+39'])
})

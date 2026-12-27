import { expect, test } from 'vitest'
import { Cleaner } from './cleaner'
import type { Offer } from './types'

const offer = (name: string, size: number): Offer => ({
  name,
  path: `D:\\Downloads\\${name}`,
  size,
  length: size,
  files: 1,
  mtimeMs: 0,
  folder: false,
  why: 'old'
})

function make() {
  const binned: string[] = []
  const kept: Record<string, number> = {}
  const changed = new Set<string>()
  const cleaner = new Cleaner({
    scan: async () => [offer('a', 4), offer('b', 3), offer('c', 2), offer('d', 1)],
    stop: () => {},
    safe: async ({ name }) => !changed.has(name),
    trash: async (path) => void binned.push(path.at(-1)!),
    kept,
    changed: () => {}
  })
  const swipe = (name: string, to: 'bin' | 'keep') => cleaner.swipe(offer(name, 0).path, to)
  return { cleaner, binned, kept, changed, swipe }
}

test('nothing moves until the pile is emptied, and undo takes a card back', async () => {
  const { cleaner, binned, swipe } = make()
  await cleaner.scan()
  swipe('a', 'bin')
  swipe('b', 'bin')
  cleaner.undo()
  swipe('b', 'keep')
  expect(binned).toEqual([])
  await cleaner.empty()
  expect(binned).toEqual(['a'])
  expect(cleaner.state.moved).toEqual({ size: 4, count: 1, left: 0 })
  expect(cleaner.state.cards.map((card) => card.name)).toEqual(['c', 'd'])
})

test('a file that changed is left, and only the top card can be swiped', async () => {
  const { cleaner, binned, changed, swipe } = make()
  await cleaner.scan()
  swipe('c', 'bin')
  expect(cleaner.state.choices).toEqual([])
  swipe('a', 'bin')
  swipe('b', 'bin')
  changed.add('a')
  await cleaner.empty()
  expect(binned).toEqual(['b'])
  expect(cleaner.state.moved).toEqual({ size: 3, count: 1, left: 1 })
})

test('a kept file is not offered again for 30 days', async () => {
  const { cleaner, swipe } = make()
  const names = () => cleaner.state.cards.map((card) => card.name).join('')
  await cleaner.scan()
  swipe('a', 'keep')
  await cleaner.scan()
  expect(names()).toBe('bcd')
  await cleaner.scan(Date.now() + 31 * 24 * 60 * 60 * 1000)
  expect(names()).toBe('abcd')
})

import { expect, test } from 'vitest'
import { matches } from '../shared/match'
import { Clips } from './clips'

const texts = (clips: Clips) => clips.list.map((clip) => clip.text).join()

test('newest first, and copying something again moves it up', () => {
  const clips = new Clips()
  for (const text of ['a', 'b', 'c', 'a']) clips.add({ text })
  expect(texts(clips)).toBe('a,c,b')
  expect(clips.add({ text: 'a' })).toBe(false)
  expect(clips.add({ text: '  \n' })).toBe(false)
})

test('gives back the whole text, not the short one in the list', () => {
  const clips = new Clips()
  const text = 'x'.repeat(5000)
  clips.add({ text })
  expect(clips.list[0].text).toHaveLength(300)
  expect(clips.get(clips.list[0].id)).toEqual({ text })
})

test('keeps a limited number, and fewer pictures', () => {
  const clips = new Clips()
  for (let i = 0; i < 20; i++) clips.add({ image: Buffer.alloc(1), key: String(i), size: '1 × 1' })
  expect(clips.list).toHaveLength(10)
  for (let i = 0; i < 200; i++) clips.add({ text: String(i) })
  expect(clips.list).toHaveLength(100)
  clips.clear()
  expect(clips.list).toEqual([])
})

test('files are one entry, found by any of their names', () => {
  const clips = new Clips()
  const files = ['C:\\Work\\report.pdf', 'C:\\Work\\photo.png']
  clips.add({ files })
  expect(clips.add({ files: [...files] })).toBe(false)
  expect(clips.list).toEqual([{ id: 1, kind: 'files', text: 'report.pdf, photo.png' }])
  expect(matches('photo', clips.list[0].text)).toBe(true)
  expect(clips.get(1)).toEqual({ files })
})

test('search takes words in any order', () => {
  expect(matches('hrm mob', 'HRM mobile')).toBe(true)
  expect(matches('mob hrm', 'HRM mobile')).toBe(true)
  expect(matches('hrm api', 'HRM mobile')).toBe(false)
  expect(matches('', 'anything')).toBe(true)
})

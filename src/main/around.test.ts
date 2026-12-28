import { expect, test } from 'vitest'
import { Away } from './away'
import { nextEvent } from './calendar'

const calendar = (...events: string[]): string =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Phnom_Penh',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0700',
    'TZOFFSETTO:+0700',
    'END:STANDARD',
    'END:VTIMEZONE',
    ...events.map((event) => `BEGIN:VEVENT\r\n${event}\r\nEND:VEVENT`),
    'END:VCALENDAR'
  ].join('\r\n')
const now = Date.UTC(2026, 11, 28, 1, 0)

test('finds the first event that has not started', () => {
  const text = calendar(
    'UID:1\r\nSUMMARY:Over\r\nDTSTART:20261228T003000Z',
    'UID:2\r\nSUMMARY:Later\r\nDTSTART:20261228T050000Z',
    'UID:3\r\nSUMMARY:Networking class\r\nDTSTART;TZID=Asia/Phnom_Penh:20261228T083000',
    'UID:4\r\nSUMMARY:Holiday\r\nDTSTART;VALUE=DATE:20261229',
    'UID:5\r\nSUMMARY:Off\r\nSTATUS:CANCELLED\r\nDTSTART:20261228T011000Z'
  )
  expect(nextEvent(text, now)).toEqual({
    title: 'Networking class',
    at: Date.UTC(2026, 11, 28, 1, 30)
  })
})

test('follows a class that repeats, with one day off and one that moved', () => {
  const text = calendar(
    'UID:c\r\nSUMMARY:Class\r\nDTSTART;TZID=Asia/Phnom_Penh:20260907T090000\r\nRRULE:FREQ=DAILY\r\nEXDATE;TZID=Asia/Phnom_Penh:20261228T090000',
    'UID:c\r\nSUMMARY:Class, new room\r\nRECURRENCE-ID;TZID=Asia/Phnom_Penh:20261229T090000\r\nDTSTART;TZID=Asia/Phnom_Penh:20261229T110000'
  )
  expect(nextEvent(text, now)).toEqual({
    title: 'Class, new room',
    at: Date.UTC(2026, 11, 29, 4, 0)
  })
})

test('has nothing to say when nothing is coming', () => {
  expect(nextEvent(calendar('UID:1\r\nSUMMARY:Far\r\nDTSTART:20270401T000000Z'), now)).toBe(null)
})

test('locks half a minute after the face has gone, with one warning', () => {
  let time = 1_000_000
  const away = new Away(() => time)
  const pass = (seconds: number, faces: number, idle = 1e9): (string | null)[] =>
    Array.from({ length: seconds }, () => {
      time += 1000
      return away.look(faces, idle)
    }).filter(Boolean)
  expect(pass(100, 0)).toEqual([])
  expect(pass(3, 1)).toEqual([])
  expect(pass(15, 0)).toEqual([])
  expect(pass(1, 1)).toEqual([])
  expect(pass(60, 0)).toEqual(['warn', 'lock'])
  expect(pass(60, 0)).toEqual([])
})

test('does not lock while the mouse or the keyboard is used', () => {
  let time = 1_000_000
  const away = new Away(() => time)
  away.look(1, 0)
  time += 120_000
  expect(away.look(0, 3000)).toBe(null)
  expect(away.look(0, 25_000)).toBe('warn')
})

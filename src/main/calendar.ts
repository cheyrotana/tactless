import ICAL from 'ical.js'
import type { NextEvent } from '../shared/types'

const MOST_REPEATS = 5000
const AHEAD_MS = 7 * 24 * 60 * 60 * 1000

/** The first event with a time that has not started yet, within a week. */
export function nextEvent(text: string, now = Date.now()): NextEvent | null {
  const calendar = new ICAL.Component(ICAL.parse(text))
  for (const zone of calendar.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(zone)
  const parts = calendar.getAllSubcomponents('vevent')
  const changed = parts.filter((part) => part.hasProperty('recurrence-id'))
  let best: NextEvent | null = null
  const offer = (title: string | null, at: number): void => {
    if (at > now && at < now + AHEAD_MS && (!best || at < best.at))
      best = { title: title || 'Event', at }
  }
  for (const part of parts) {
    if (part.hasProperty('recurrence-id')) continue
    const event = new ICAL.Event(part, {
      exceptions: changed.filter(
        (each) => each.getFirstPropertyValue('uid') === part.getFirstPropertyValue('uid')
      )
    })
    if (!event.startDate || event.startDate.isDate) continue
    if (part.getFirstPropertyValue('status') === 'CANCELLED') continue
    if (!event.isRecurring()) {
      offer(event.summary, event.startDate.toJSDate().getTime())
      continue
    }
    const repeats = event.iterator()
    for (let i = 0; i < MOST_REPEATS; i++) {
      const time = repeats.next()
      if (!time) break
      const { item, startDate } = event.getOccurrenceDetails(time)
      if (item.component.getFirstPropertyValue('status') !== 'CANCELLED')
        offer(item.summary, startDate.toJSDate().getTime())
      if (time.toJSDate().getTime() > now + AHEAD_MS) break
    }
  }
  return best
}

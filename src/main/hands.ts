import { readdirSync } from 'node:fs'
import path from 'node:path'
import { deedName, digitAt, FLICKS, flickOf, shapeOf, type Point } from '../shared/hands'
import type { HandMessage } from './helper'
import type { Saved } from './store'

const TAP_MS = 260
const TAP_FAR = 0.05
const EDGE = 0.22
const SWIPE = 0.28
const FLICK_PX = 140
const BRIGHT_MS = 120
const [CTRL, WIN, LEFT, RIGHT] = [17, 91, 37, 39]

type Touch = { x: number; y: number; at: number; level: number; far: number; done: boolean }

export type HandEvents = {
  run: (deed: string) => void
  volume: () => number | null
  setVolume: (level: number) => void
  brightness: () => number | null
  send: (command: string) => void
  digit: (digit: string) => void
  aim: (aim: number | null, held: string | null) => void
  note: (title: string, value: string) => void
  slots: () => Saved['hands']['slots']
}

/** Turns what the helper feels into what the tools do. */
export class HandReader {
  private held: string | null = null
  private line: Point[] = []
  private x = 0
  private y = 0
  private start = 0
  private done = false
  private touch: Touch | null = null
  private brightAt = 0
  private bright: NodeJS.Timeout | null = null

  constructor(
    private events: HandEvents,
    private now: () => number = Date.now
  ) {}

  hear(message: HandMessage, numpad: boolean): void {
    if (message.t === 'held') this.hold(message.what)
    else if (message.t === 'moved') this.move(message.x, message.y)
    else if (message.t === 'touch') this.feel(message, numpad)
    else if (message.t === 'edge') this.edge(message.side, message.by)
  }

  private hold(what: string | null): void {
    const { held, line, x, y } = this
    this.held = what
    this.line = [[0, 0]]
    this.x = this.y = 0
    this.done = false
    this.touch = null
    if (what === 'pad') this.start = this.events.volume() ?? 0
    if (what === 'wheel') return this.events.aim(null, what)
    if (held === 'wheel') {
      const aim = flickOf(x, y)
      this.events.aim(null, null)
      if (aim !== null) this.events.run(this.events.slots()[FLICKS[aim]])
    } else if (held === 'shapes') {
      const shape = shapeOf(line)
      if (!shape) return line.length > 4 ? this.events.note('?', '') : undefined
      const deed = this.events.slots()[shape]
      this.events.note(shape, deedName(deed))
      this.events.run(deed)
    }
  }

  private move(x: number, y: number): void {
    this.x += x
    this.y += y
    if (this.held === 'shapes') this.line.push([this.x, this.y])
    else if (this.held === 'wheel') this.events.aim(flickOf(this.x, this.y), 'wheel')
    else if (this.held === 'pad' && !this.done) {
      if (Math.abs(this.x) > FLICK_PX && Math.abs(this.x) > Math.abs(this.y) * 2) {
        this.done = true
        this.events.run(this.x > 0 ? 'next' : 'prev')
      } else if (Math.abs(this.y) > 12 && Math.abs(this.y) > Math.abs(this.x))
        this.events.setVolume(this.start - this.y / 4)
    }
  }

  private feel(message: Extract<HandMessage, { t: 'touch' }>, numpad: boolean): void {
    const { touch, now } = this
    if (!message.count) {
      this.touch = null
      if (!touch || touch.done || touch.far > TAP_FAR || now() - touch.at > TAP_MS) return
      if (numpad) this.events.digit(digitAt(touch.x, touch.y))
      else if (this.held === 'pad') this.events.run('toggle')
      return
    }
    const { x, y } = message
    if (!touch) {
      const level = x > 1 - EDGE ? this.events.brightness() : this.events.volume()
      this.touch = { x, y, at: now(), level: level ?? 0, far: 0, done: false }
      return
    }
    touch.far = Math.max(touch.far, Math.hypot(x - touch.x, y - touch.y))
    if (numpad || this.held !== 'pad' || touch.done || touch.far <= TAP_FAR) return
    const level = touch.level + (touch.y - y) * 130
    if (touch.x < EDGE) this.events.setVolume(level)
    else if (touch.x > 1 - EDGE) this.setBrightness(level)
    else if (Math.abs(x - touch.x) > SWIPE) {
      touch.done = true
      this.events.run(x > touch.x ? 'next' : 'prev')
    }
  }

  private edge(side: 'right' | 'top', by: number): void {
    const volume = this.events.volume()
    if (side === 'top') this.events.send(`chord ${CTRL}+${WIN}+${by > 0 ? LEFT : RIGHT}`)
    else if (volume !== null) this.events.setVolume(volume + by * 4)
  }

  /** Windows takes a moment for each change, so only the newest level is sent. */
  private setBrightness(level: number): void {
    const send = (): void => {
      this.bright = null
      this.brightAt = this.now()
      this.events.send(`bright ${Math.round(Math.min(100, Math.max(0, level)))}`)
    }
    if (this.bright) clearTimeout(this.bright)
    this.bright = setTimeout(send, Math.max(0, this.brightAt + BRIGHT_MS - this.now()))
  }
}

const MOST_PROGRAMS = 400

export function findPrograms(): string[] {
  const found: string[] = []
  const look = (folder: string, deep: number): void => {
    let entries
    try {
      entries = readdirSync(folder, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = path.join(folder, entry.name)
      if (entry.isDirectory()) {
        if (deep) look(full, deep - 1)
      } else if (/\.lnk$/i.test(entry.name) && !/uninstall/i.test(entry.name)) found.push(full)
    }
  }
  for (const root of [process.env['ProgramData'], process.env['APPDATA']])
    if (root) look(path.join(root, 'Microsoft/Windows/Start Menu/Programs'), 3)
  const names = new Set<string>()
  return found
    .filter((file) => !names.has(deedName(file)) && names.add(deedName(file)))
    .sort((a, b) => deedName(a).localeCompare(deedName(b)))
    .slice(0, MOST_PROGRAMS)
}

import type { Bedtime as State } from '../shared/types'

const LATE_MS = 2 * 60_000
const WARN_MS = 60_000

export class Bedtime {
  private at = 0
  private warned = false

  constructor(
    private hour: number,
    private minute: number,
    private now: () => number = Date.now
  ) {}

  get state(): State {
    return { hour: this.hour, minute: this.minute, on: this.at > 0 }
  }

  set(hour: number, minute: number): void {
    this.hour = ((hour % 24) + 24) % 24
    this.minute = ((minute % 60) + 60) % 60
    if (this.at) this.turn(true)
  }

  turn(on: boolean): void {
    this.warned = false
    if (!on) return void (this.at = 0)
    const next = new Date(this.now())
    next.setHours(this.hour, this.minute, 0, 0)
    if (next.getTime() <= this.now()) next.setDate(next.getDate() + 1)
    this.at = next.getTime()
  }

  /** After a long sleep the time has passed, and turning off then would be a surprise. */
  check(): 'warn' | 'off' | 'missed' | null {
    if (!this.at) return null
    const past = this.now() - this.at
    if (past >= 0) {
      this.turn(false)
      return past > LATE_MS ? 'missed' : 'off'
    }
    if (this.warned || past < -WARN_MS) return null
    this.warned = true
    return 'warn'
  }
}

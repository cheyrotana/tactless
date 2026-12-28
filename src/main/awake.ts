import { SPANS, type Awake as State } from '../shared/types'

const MINUTE = 60_000

export class Awake {
  private on = false
  private endsAt = 0
  private app: string | null = null
  private minutes: number

  constructor(
    private chosen: number,
    private now: () => number = Date.now
  ) {
    this.minutes = chosen
  }

  get state(): State {
    const { on, minutes, app } = this
    const left = this.endsAt ? Math.max(0, Math.ceil((this.endsAt - this.now()) / MINUTE)) : null
    return { on, minutes, left, app }
  }

  /** Without `minutes` it stays on for what the knob was last set to. 0 is no limit. */
  turn(on: boolean, minutes = this.chosen): void {
    this.on = on
    this.app = null
    this.minutes = on ? minutes : this.chosen
    this.endsAt = on && minutes ? this.now() + minutes * MINUTE : 0
  }

  choose(minutes: number): void {
    if (!SPANS.includes(minutes)) return
    this.chosen = minutes
    this.turn(this.on)
  }

  during(app: string): void {
    this.turn(true, 0)
    this.app = app
  }

  /** True once, when the time is up. */
  over(): boolean {
    if (!this.endsAt || this.now() < this.endsAt) return false
    this.turn(false)
    return true
  }
}

import type { Timer } from '../shared/types'

export class Countdown {
  private endsAt = 0
  private left: number

  constructor(
    private minutes: number,
    private now: () => number = Date.now
  ) {
    this.left = minutes * 60
  }

  get state(): Timer {
    const running = this.endsAt > 0
    const left = running ? Math.max(0, Math.ceil((this.endsAt - this.now()) / 1000)) : this.left
    return { minutes: this.minutes, left, running }
  }

  set(minutes: number): void {
    this.minutes = Math.min(60, Math.max(1, Math.round(minutes)))
    this.left = this.minutes * 60
    this.endsAt = 0
  }

  toggle(): void {
    if (this.endsAt) {
      this.left = this.state.left
      this.endsAt = 0
    } else {
      this.endsAt = this.now() + this.left * 1000
    }
  }

  /** True once, when the time is up. */
  finish(): boolean {
    if (!this.endsAt || this.now() < this.endsAt) return false
    this.set(this.minutes)
    return true
  }
}

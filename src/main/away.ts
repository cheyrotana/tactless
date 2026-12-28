const WARN_MS = 20_000
const LOCK_MS = 30_000

/** Locks only after a face was there, so a dark room or a covered camera never locks anyone out. */
export class Away {
  private seenAt = 0
  private warned = false

  constructor(private now: () => number = Date.now) {}

  get seen(): boolean {
    return this.seenAt > 0
  }

  reset(): void {
    this.seenAt = 0
    this.warned = false
  }

  /** `idle` is how long the mouse and the keyboard have been still. */
  look(faces: number, idle: number): 'warn' | 'lock' | null {
    if (faces) {
      this.seenAt = this.now()
      this.warned = false
      return null
    }
    if (!this.seenAt) return null
    const gone = Math.min(this.now() - this.seenAt, idle)
    if (gone >= LOCK_MS) {
      this.reset()
      return 'lock'
    }
    if (gone < WARN_MS) {
      this.warned = false
      return null
    }
    if (this.warned) return null
    this.warned = true
    return 'warn'
  }
}

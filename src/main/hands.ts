const BRIGHT_MS = 120
const [CTRL, WIN, LEFT, RIGHT] = [17, 91, 37, 39]

export type HandEvents = {
  volume: () => number | null
  setVolume: (level: number) => void
  send: (command: string) => void
}

/** Turns what the helper feels into what the tools do. */
export class HandReader {
  private brightAt = 0
  private bright: NodeJS.Timeout | null = null

  constructor(private events: HandEvents) {}

  edge(side: 'right' | 'top', by: number): void {
    const volume = this.events.volume()
    if (side === 'top') this.events.send(`chord ${CTRL}+${WIN}+${by > 0 ? LEFT : RIGHT}`)
    else if (volume !== null) this.events.setVolume(volume + by * 4)
  }

  /** Windows takes a moment for each change, so only the newest level is sent. */
  setBrightness(level: number): void {
    const send = (): void => {
      this.bright = null
      this.brightAt = Date.now()
      this.events.send(`bright ${Math.round(Math.min(100, Math.max(0, level)))}`)
    }
    if (this.bright) clearTimeout(this.bright)
    this.bright = setTimeout(send, Math.max(0, this.brightAt + BRIGHT_MS - Date.now()))
  }
}

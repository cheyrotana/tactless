import type { Card, Clean } from '../../shared/types'
import type { Offer } from './types'

const DAY = 24 * 60 * 60 * 1000
const KEEP_DAYS = 30

type Tools = {
  /** Resolves to null when it was stopped. */
  scan: (onProgress: (files: number) => void) => Promise<Offer[] | null>
  stop: () => void
  /** Checked right before the move: may go, and is as it was when it was offered. */
  safe: (offer: Offer) => Promise<boolean>
  trash: (path: string) => Promise<void>
  kept: Record<string, number>
  changed: (state: Clean) => void
}

const START: Clean = { phase: 'idle', files: 0, cards: [], choices: [], moved: null }

export class Cleaner {
  state = START
  private offers = new Map<string, Offer>()

  constructor(private tools: Tools) {}

  private set(change: Partial<Clean>): void {
    this.state = { ...this.state, ...change }
    this.tools.changed(this.state)
  }

  has(path: string): boolean {
    return this.offers.has(path)
  }

  async scan(now = Date.now()): Promise<void> {
    if (this.state.phase !== 'idle' && this.state.phase !== 'ready') return
    this.set({ ...START, phase: 'scanning' })
    const { kept } = this.tools
    for (const path in kept) if (now - kept[path] > KEEP_DAYS * DAY) delete kept[path]
    const found = await this.tools.scan((files) => this.set({ files })).catch(() => null)
    if (!found) return this.set(START)
    const offers = found.filter((offer) => !(offer.path in kept))
    this.offers = new Map(offers.map((offer) => [offer.path, offer]))
    const cards = offers.map(({ path, name, folder, size, why, effect }): Card => ({
      path,
      name,
      folder,
      size,
      why,
      effect
    }))
    this.set({ phase: 'ready', cards })
  }

  stop(): void {
    if (this.state.phase === 'scanning') this.tools.stop()
  }

  swipe(path: string, to: 'bin' | 'keep', now = Date.now()): void {
    const { phase, cards, choices } = this.state
    if (phase !== 'ready' || cards[choices.length]?.path !== path) return
    if (to === 'keep') this.tools.kept[path] = now
    this.set({ choices: [...choices, to] })
  }

  undo(): void {
    const { phase, cards, choices } = this.state
    if (phase !== 'ready' || !choices.length) return
    delete this.tools.kept[cards[choices.length - 1].path]
    this.set({ choices: choices.slice(0, -1) })
  }

  /** Moves what was swiped to the bin. The cards after it stay on the deck. */
  async empty(): Promise<void> {
    const { phase, cards, choices } = this.state
    if (phase !== 'ready' || !choices.includes('bin')) return
    const moved = { size: 0, count: 0, left: 0 }
    this.set({ phase: 'binning', moved: { ...moved } })
    for (const [i, choice] of choices.entries()) {
      if (choice === 'keep') continue
      const offer = this.offers.get(cards[i].path)!
      try {
        if (!(await this.tools.safe(offer))) throw new Error('Changed')
        await this.tools.trash(offer.path)
        moved.size += offer.size
        moved.count++
      } catch {
        moved.left++
      }
      this.set({ moved: { ...moved } })
    }
    this.set({ phase: 'ready', cards: cards.slice(choices.length), choices: [] })
  }
}

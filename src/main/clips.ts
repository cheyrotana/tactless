import type { Clip } from '../shared/types'

const MOST = 100
const MOST_IMAGES = 10
const LONGEST = 1_000_000
const PREVIEW = 300

export type Copied = { text: string } | { image: Buffer; key: string; size: string }

/** Kept in memory only: what people copy is often private, so it never reaches the disk. */
export class Clips {
  private all: { id: number; key: string; copied: Copied }[] = []
  private last = 0

  add(copied: Copied): boolean {
    if ('text' in copied && (!copied.text.trim() || copied.text.length > LONGEST)) return false
    const key = 'text' in copied ? `t${copied.text}` : `i${copied.key}`
    if (this.all[0]?.key === key) return false
    const before = this.all.find((clip) => clip.key === key)
    const rest = this.all.filter((clip) => clip !== before)
    this.all = [before ?? { id: ++this.last, key, copied }, ...rest].slice(0, MOST)
    let images = 0
    this.all = this.all.filter(({ copied }) => 'text' in copied || ++images <= MOST_IMAGES)
    return true
  }

  get(id: number): Copied | undefined {
    return this.all.find((clip) => clip.id === id)?.copied
  }

  clear(): void {
    this.all = []
  }

  get list(): Clip[] {
    return this.all.map(({ id, copied }) =>
      'text' in copied
        ? { id, image: false, text: copied.text.trim().slice(0, PREVIEW) }
        : { id, image: true, text: copied.size }
    )
  }
}

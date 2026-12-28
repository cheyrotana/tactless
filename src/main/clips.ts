import path from 'node:path'
import type { Clip } from '../shared/types'

const MOST = 100
const MOST_IMAGES = 10
const LONGEST = 1_000_000
const PREVIEW = 300

export type Copied =
  { text: string } | { image: Buffer; key: string; size: string } | { files: string[] }

const keyOf = (copied: Copied): string =>
  'text' in copied
    ? `t${copied.text}`
    : 'files' in copied
      ? `f${copied.files.join('\n')}`
      : `i${copied.key}`

function faceOf(copied: Copied): Omit<Clip, 'id'> {
  if ('text' in copied) return { kind: 'text', text: copied.text.trim().slice(0, PREVIEW) }
  if ('image' in copied) return { kind: 'image', text: copied.size }
  const names = copied.files.map((file) => path.basename(file) || file)
  return { kind: 'files', text: names.join(', ').slice(0, PREVIEW) }
}

/** Kept in memory only: what people copy is often private, so it never reaches the disk. */
export class Clips {
  private all: { id: number; key: string; copied: Copied }[] = []
  private last = 0

  add(copied: Copied): boolean {
    if ('text' in copied && (!copied.text.trim() || copied.text.length > LONGEST)) return false
    const key = keyOf(copied)
    if (this.all[0]?.key === key) return false
    const before = this.all.find((clip) => clip.key === key)
    const rest = this.all.filter((clip) => clip !== before)
    this.all = [before ?? { id: ++this.last, key, copied }, ...rest].slice(0, MOST)
    let images = 0
    this.all = this.all.filter(({ copied }) => !('image' in copied) || ++images <= MOST_IMAGES)
    return true
  }

  get(id: number): Copied | undefined {
    return this.all.find((clip) => clip.id === id)?.copied
  }

  clear(): void {
    this.all = []
  }

  get list(): Clip[] {
    return this.all.map(({ id, copied }) => ({ id, ...faceOf(copied) }))
  }
}

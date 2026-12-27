import { promises as fs, type Dirent } from 'original-fs'
import path from 'node:path'
import type { Item } from './types'

const WORTH_IT = 5 * 1024 * 1024
const AT_ONCE = 24
const REPORT_MS = 150
const LARGEST_CLUSTER = 2 * 1024 * 1024

export type Folder = Item & { items: Item[] }

// An online-only cloud file takes no space. For tiny files kept in its own index, Windows can
// report a random number of blocks, so an impossible one is not believed.
function onDisk(s: { size: number; blocks: number }): number {
  const taken = s.blocks * 512
  return taken > s.size + LARGEST_CLUSTER ? s.size : taken
}

/** Adds up a folder without following links, so nothing is counted twice or outside it. */
export async function measure(
  root: string,
  onProgress: (files: number) => void = () => {},
  worth: Item[] = [],
  skip: (name: string, entries: string[]) => boolean = () => false
): Promise<Folder> {
  let running = 0
  // Last in, first out: finishes folders it has started, which keeps memory low on big drives.
  const queue: (() => void)[] = []
  const slot = async <T>(job: () => Promise<T>): Promise<T> => {
    if (running >= AT_ONCE) await new Promise<void>((go) => queue.push(go))
    else running++
    try {
      return await job()
    } finally {
      const next = queue.pop()
      if (next) next()
      else running--
    }
  }
  let files = 0
  let told = 0

  const walk = async (dir: string, name: string): Promise<Folder> => {
    const node: Folder = {
      name,
      path: dir,
      size: 0,
      length: 0,
      files: 0,
      mtimeMs: 0,
      folder: true,
      items: []
    }
    const found: Item[] = []
    const dirs = await slot(async () => {
      const entries: Dirent[] = await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
      if (
        dir !== root &&
        skip(
          name,
          entries.map((entry) => entry.name)
        )
      )
        return []
      const plain = entries.filter((entry) => entry.isFile())
      for (let i = 0; i < plain.length; i += 64)
        await Promise.all(
          plain.slice(i, i + 64).map(async (entry) => {
            const file = path.join(dir, entry.name)
            const s = await fs.lstat(file).catch(() => null)
            if (!s) return
            const item: Item = {
              name: entry.name,
              path: file,
              size: onDisk(s),
              length: s.size,
              files: 1,
              mtimeMs: s.mtimeMs,
              folder: false
            }
            found.push(item)
            if (item.size >= WORTH_IT) worth.push(item)
          })
        )
      files += plain.length
      if (Date.now() - told > REPORT_MS) {
        told = Date.now()
        onProgress(files)
      }
      return entries.filter((entry) => entry.isDirectory())
    })
    found.push(...(await Promise.all(dirs.map((d) => walk(path.join(dir, d.name), d.name)))))
    for (const item of found) {
      node.size += item.size
      node.length += item.length
      node.files += item.files
      node.mtimeMs = Math.max(node.mtimeMs, item.mtimeMs)
    }
    if (dir === root) node.items = found
    return node
  }
  const top = await walk(root, root)
  onProgress(files)
  return top
}

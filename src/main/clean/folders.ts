import { promises as fs } from 'original-fs'
import path from 'node:path'
import { inside } from './paths'
import type { Places } from './types'

/** Only what can be offered, and the user's own folders, where the other half of a copy may be. */
export async function foldersToScan(drives: string[], { known, local }: Places): Promise<string[]> {
  const { downloads, desktop, documents, pictures, videos, music } = known
  const wanted = [downloads, desktop, documents, pictures, videos, music]
  if (local) wanted.push(path.join(local, 'CrashDumps'))
  for (const drive of drives)
    for (const name of ['Downloads', 'Download', 'Desktop']) wanted.push(path.join(drive, name))

  const real = new Map<string, string>()
  for (const folder of wanted) {
    if (!(await fs.lstat(folder).catch(() => null))?.isDirectory()) continue
    const full = path.resolve(folder)
    real.set(full.toLowerCase(), full)
  }
  const all = [...real.values()]
  return all.filter((folder) => !all.some((other) => inside(other, folder)))
}

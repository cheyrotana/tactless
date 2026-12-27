import { promises as fs } from 'original-fs'
import path from 'node:path'
import type { Repo } from '../../shared/types'

const DEPTH = 5
const NEVER =
  /^(\..*|\$.*|windows|windows\.old|program files.*|programdata|appdata|node_modules|recovery|system volume information|perflogs|msocache|windowsapps|xboxgames|steamapps|steamlibrary|riot games|epic games|games|vendor|dist|build|out)$/i

async function lastUsed(repo: string): Promise<number> {
  const times = await Promise.all(
    ['.git', '.git/index', '.git/logs/HEAD'].map((file) =>
      fs.stat(path.join(repo, file)).then(
        (s) => s.mtimeMs,
        () => 0
      )
    )
  )
  return Math.max(...times)
}

/** Every git repo a few folders deep, the one worked on last first. */
export async function findRepos(roots: string[]): Promise<Repo[]> {
  const found: string[] = []
  const walk = async (dir: string, depth: number): Promise<void> => {
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
    if (entries.some((entry) => entry.name === '.git')) return void found.push(dir)
    // Package managers keep downloaded repos in folders like this.
    if (depth === 0 || path.basename(dir).toLowerCase() === 'cache') return
    await Promise.all(
      entries
        .filter((entry) => entry.isDirectory() && !NEVER.test(entry.name))
        .map((entry) => walk(path.join(dir, entry.name), depth - 1))
    )
  }
  await Promise.all(roots.map((root) => walk(root, DEPTH)))
  const used = await Promise.all(found.map(lastUsed))
  return found
    .map((dir, i) => ({
      repo: { path: dir, name: path.basename(dir), group: path.basename(path.dirname(dir)) },
      used: used[i]
    }))
    .sort((a, b) => b.used - a.used)
    .map(({ repo }) => repo)
}

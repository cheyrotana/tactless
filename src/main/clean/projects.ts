import { execFile } from 'node:child_process'
import path from 'node:path'
import { promises as fs } from 'original-fs'
import { measure } from './sizes'
import type { Offer } from './types'

const DAY = 24 * 60 * 60 * 1000
const MB = 1024 * 1024
export const UNUSED_DAYS = 60
const DEPTH = 3

/** Folders that a tool makes again, and the file that says it can. */
const MADE: Record<string, { by: string[]; effect: string }> = {
  node_modules: { by: ['package.json'], effect: 'npm install brings it back' },
  '.next': { by: ['package.json'], effect: 'The next build makes it again' },
  dist: { by: ['package.json'], effect: 'The next build makes it again' },
  build: {
    by: ['package.json', 'pubspec.yaml', 'build.gradle', 'build.gradle.kts'],
    effect: 'The next build makes it again'
  },
  target: { by: ['Cargo.toml', 'pom.xml'], effect: 'The next build makes it again' },
  '.dart_tool': { by: ['pubspec.yaml'], effect: 'flutter pub get brings it back' },
  '.venv': { by: ['requirements.txt', 'pyproject.toml'], effect: 'pip install brings it back' }
}

const git = (repo: string, args: string[]): Promise<{ ok: boolean; out: string }> =>
  new Promise((done) =>
    execFile('git', ['-C', repo, ...args], { windowsHide: true }, (error, out) =>
      done({ ok: !error, out })
    )
  )

/** Ignored by git, with nothing in it that git keeps. */
export async function isMade(repo: string, folder: string): Promise<boolean> {
  const name = path.relative(repo, folder)
  if (!(await git(repo, ['check-ignore', '-q', '--', name])).ok) return false
  const tracked = await git(repo, ['ls-files', '--', name])
  return tracked.ok && !tracked.out.trim()
}

export async function lastWorkedOn(repo: string): Promise<number> {
  const times: number[] = []
  const add = async (file: string): Promise<void> => {
    const stats = await fs.stat(file).catch(() => null)
    if (stats) times.push(stats.mtimeMs)
  }
  const walk = async (dir: string, depth: number): Promise<void> => {
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
    await Promise.all(
      entries.map((entry) => {
        const full = path.join(dir, entry.name)
        if (!entry.isDirectory()) return add(full)
        return depth && entry.name !== '.git' && !Object.hasOwn(MADE, entry.name)
          ? walk(full, depth - 1)
          : undefined
      })
    )
  }
  await Promise.all(
    ['index', 'HEAD', 'logs/HEAD'].map((file) => add(path.join(repo, '.git', file)))
  )
  await walk(repo, DEPTH)
  return times.length ? Math.max(...times) : Date.now()
}

export async function oldProjects(
  repos: string[],
  onProgress: (files: number) => void = () => {},
  now = Date.now()
): Promise<Offer[]> {
  const out: Offer[] = []
  for (const repo of repos) {
    if (now - (await lastWorkedOn(repo)) < UNUSED_DAYS * DAY) continue
    const walk = async (dir: string, depth: number): Promise<void> => {
      const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
      const files = new Set(entries.filter((e) => e.isFile()).map((e) => e.name))
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name === '.git') continue
        const full = path.join(dir, entry.name)
        const made = Object.hasOwn(MADE, entry.name) ? MADE[entry.name] : null
        if (!made?.by.some((file) => files.has(file))) {
          if (depth && entry.name !== 'node_modules') await walk(full, depth - 1)
          continue
        }
        if (!(await isMade(repo, full))) continue
        const { size, length, files: count, mtimeMs } = await measure(full, onProgress)
        if (size < 20 * MB) continue
        const name = `${path.basename(repo)} · ${entry.name}`
        const { effect } = made
        out.push({
          name,
          path: full,
          size,
          length,
          files: count,
          mtimeMs,
          folder: true,
          why: 'project',
          effect
        })
      }
    }
    await walk(repo, DEPTH)
  }
  return out
}

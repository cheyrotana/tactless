import { promises as fs, type Stats } from 'original-fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { createReadStream } from 'original-fs'
import { knownCaches } from './caches'
import { installedApp } from './installed'
import { inside, isPlain, keepTogether, mustKeep } from './paths'
import { measure } from './sizes'
import type { Item, Offer, Places } from './types'

const DAY = 24 * 60 * 60 * 1000
const MB = 1024 * 1024
const HEAD = 1024 * 1024
const PARTIAL = /\.(crdownload|part|partial|download|opdownload|!ut|!qb)$/i
const DUMPED = /\.(dmp|mdmp|hprof|stackdump)$/i
const SETUP_ONLY = /\.(msi|msix|msixbundle|appx|appxbundle)$/i
const SETUP_NAME = /set-?up|install/i
const LOOSE = /^(downloads?|desktop)$/i

const added = (s: Stats): number => Math.max(s.mtimeMs, s.birthtimeMs)
const touched = (s: Stats): number => Math.max(added(s), s.ctimeMs, s.atimeMs)

/** "Report final (1).pdf" and "report v2.pdf" are versions of one file. */
function versionKey(name: string): string {
  const { name: base, ext } = path.parse(name)
  const marks =
    /([\s_-]*(\(\d+\)|\[\d+\]|copy( \d+)?|kopie|final( final)*|v\d+(\.\d+)*|version\s*\d+|rev(ised)?\s*\d*|new|latest|edited|updated|draft\s*\d*|old|\d{4}[-_.]\d{2}[-_.]\d{2}|signed))+$/i
  let left = base.trim()
  for (let i = 0; i < 4; i++) left = left.replace(marks, '').trim()
  return `${left.replace(/[\s_-]+/g, ' ')}${ext}`.toLowerCase()
}

async function hashFile(p: string): Promise<string> {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(p)) hash.update(chunk as Buffer)
  return hash.digest('hex')
}

async function headHash(p: string): Promise<string> {
  const file = await fs.open(p)
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(HEAD), 0, HEAD, 0)
    return createHash('sha256').update(buffer.subarray(0, bytesRead)).digest('hex')
  } finally {
    await file.close()
  }
}

async function splitBy<T>(list: T[], of: (x: T) => Promise<string>): Promise<T[][]> {
  const groups = new Map<string, T[]>()
  for (const x of list) {
    const key = await of(x).catch(() => null)
    if (key !== null) groups.set(key, [...(groups.get(key) ?? []), x])
  }
  return [...groups.values()].filter((g) => g.length > 1)
}

/** Files nothing depends on. Anything in, or next to, a program or a code project is left out. */
export async function suggest(
  files: Item[],
  places: Places,
  onProgress: (files: number) => void = () => {},
  now = Date.now()
): Promise<Offer[]> {
  const { known, own, temp, local } = places
  const crashes = local && path.join(local, 'CrashDumps')
  const together = new Map<string, Promise<boolean>>()
  const partOfApp = (dir: string): Promise<boolean> => {
    const cached = together.get(dir)
    if (cached) return cached
    const up = path.dirname(dir)
    const answer = (async () => {
      if (dir === temp || isPlain(dir, known)) return false
      if (await partOfApp(up)) return true
      const entries = await fs.readdir(dir).catch(() => null)
      return !entries || keepTogether(path.basename(dir), entries)
    })()
    together.set(dir, answer)
    return answer
  }
  const loose = (dir: string): boolean =>
    [known.downloads, known.desktop].some((d) => d === dir || inside(d, dir)) ||
    dir.split(path.sep).some((n) => LOOSE.test(n))

  let before = 0
  let counted = 0
  const tell = (files: number): void => {
    if (files < counted) before += counted
    counted = files
    onProgress(before + counted)
  }
  const out: Offer[] = []
  for (const c of await knownCaches(places)) {
    if (!(await fs.lstat(c.path).catch(() => null))?.isDirectory()) continue
    if (c.lock && (await fs.lstat(c.lock).catch(() => null))) continue
    const level = await measure(c.path, tell)
    if (level.size >= 20 * MB)
      out.push({
        name: c.name,
        path: c.path,
        size: level.size,
        length: level.length,
        files: level.files,
        mtimeMs: level.mtimeMs,
        folder: true,
        why: 'cache',
        effect: c.effect,
        lock: c.lock
      })
  }
  for (const item of (await measure(temp, tell)).items) {
    if (item.size < MB || own.some((o) => o === item.path || inside(item.path, o))) continue
    const s = await fs.lstat(item.path).catch(() => null)
    if (!s || now - Math.max(item.mtimeMs, added(s), s.ctimeMs) < 7 * DAY) continue
    if (item.folder && (await partOfApp(item.path))) continue
    out.push({ ...item, why: 'temp' })
  }
  const plain: { file: Item; stats: Stats; loose: boolean }[] = []
  for (const file of files) {
    const dir = path.dirname(file.path)
    const crash = !!crashes && inside(crashes, file.path) && DUMPED.test(file.name)
    if (inside(temp, file.path)) continue
    if (!crash && mustKeep(file.path, known, own)) continue
    if (own.some((o) => inside(o, file.path))) continue
    if (!crash && (await partOfApp(dir))) continue
    const stats = await fs.lstat(file.path).catch(() => null)
    if (!stats?.isFile()) continue
    const age = now - added(stats)
    const add = (why: Offer['why']): void => void out.push({ ...file, why })
    const isLoose = loose(dir)
    if (crash || (DUMPED.test(file.name) && isLoose)) {
      if (age > 7 * DAY) add('crash')
    } else if (PARTIAL.test(file.name)) {
      if (isLoose && age > 30 * DAY) add('partial')
    } else plain.push({ file, stats, loose: isLoose })
  }

  const copied = new Set<string>()
  const bySize = await splitBy(plain, async (x) => String(x.stats.size))
  for (const group of bySize) {
    if (!group.some((x) => x.loose)) continue
    // Two names of one file on the disk: deleting either frees nothing.
    const real: typeof group = []
    const ids = new Set<string>()
    for (const x of group) {
      // Windows file ids are too long for a normal number: rounded, two files can look like one.
      const id = await fs.lstat(x.file.path, { bigint: true }).catch(() => null)
      const key = id && `${id.dev}-${id.ino}`
      if (key && !ids.has(key)) real.push(x)
      else copied.add(x.file.path)
      if (key) ids.add(key)
    }
    for (const alike of await splitBy(real, (x) => headHash(x.file.path)))
      for (const same of await splitBy(
        alike,
        async (x) => versionKey(x.file.name) + (await hashFile(x.file.path))
      )) {
        const [keep, ...rest] = same.sort(
          (a, b) =>
            Number(a.loose) - Number(b.loose) ||
            Number(/\(\d+\)|copy/i.test(a.file.name)) - Number(/\(\d+\)|copy/i.test(b.file.name)) ||
            a.stats.mtimeMs - b.stats.mtimeMs
        )
        copied.add(keep.file.path)
        for (const x of rest) {
          copied.add(x.file.path)
          if (x.loose)
            out.push({
              ...x.file,
              why: 'copy',
              keep: { path: keep.file.path, mtimeMs: keep.stats.mtimeMs }
            })
        }
      }
  }

  for (const { file, stats, loose: isLoose } of plain) {
    if (!isLoose || copied.has(file.path)) continue
    const setup =
      SETUP_ONLY.test(file.name) || (SETUP_NAME.test(file.name) && /\.exe$/i.test(file.name))
    if (setup) {
      const app = installedApp(file.name, places.apps)
      if (app) out.push({ ...file, why: 'installed', effect: `${app} is already installed` })
      else if (now - added(stats) > 30 * DAY) out.push({ ...file, why: 'installer' })
    } else if (file.size >= 100 * MB && now - touched(stats) > 365 * DAY)
      out.push({ ...file, why: 'old' })
  }
  return out.sort((a, b) => b.size - a.size)
}

/** Checked right before deleting: the file, and the copy that stays, are as they were. */
export async function stillFits(s: Offer): Promise<boolean> {
  const now = await fs.lstat(s.path).catch(() => null)
  if (!now) return false
  if (s.why === 'cache')
    return now.isDirectory() && !(s.lock && (await fs.lstat(s.lock).catch(() => null)))
  if (s.folder) {
    if (!now.isDirectory()) return false
    const m = await measure(s.path)
    return m.length === s.length && m.files === s.files && m.mtimeMs === s.mtimeMs
  }
  if (!now.isFile() || now.size !== s.length || now.mtimeMs !== s.mtimeMs) return false
  if (!s.keep) return s.why !== 'copy'
  const kept = await fs.lstat(s.keep.path).catch(() => null)
  return !!kept?.isFile() && kept.size === s.length && kept.mtimeMs === s.keep.mtimeMs
}

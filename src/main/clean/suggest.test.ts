import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { foldersToScan } from './folders'
import { stillFits, suggest } from './suggest'
import type { Item, Places } from './types'

const DAY = 24 * 60 * 60 * 1000
const MB = 1024 * 1024
const BIG = 2 * MB
let D: string
let places: Places
let files: Item[]

const put = (rel: string, data: string | number = rel): string => {
  const p = path.join(D, rel)
  mkdirSync(path.dirname(p), { recursive: true })
  writeFileSync(p, typeof data === 'number' ? Buffer.alloc(data, 1) : data)
  const s = statSync(p)
  const size = rel.includes('huge') ? 200 * MB : s.size
  files.push({
    name: path.basename(p),
    path: p,
    size,
    length: s.size,
    files: 1,
    mtimeMs: s.mtimeMs,
    folder: false
  })
  return p
}
const found = async (days: number): Promise<Record<string, string>> =>
  Object.fromEntries(
    (await suggest(files, places, undefined, Date.now() + days * DAY)).map((s) => [
      path.relative(D, s.path).split(path.sep).join('/'),
      s.why
    ])
  )

beforeEach(() => {
  D = realpathSync.native(mkdtempSync(path.join(tmpdir(), 'tactless-clean-')))
  files = []
  const at = (n: string): string => path.join(D, 'me', n)
  places = {
    known: {
      home: at(''),
      downloads: at('Downloads'),
      desktop: at('Desktop'),
      documents: at('Documents'),
      pictures: at('Pictures'),
      videos: at('Videos'),
      music: at('Music')
    },
    own: [path.join(D, 'TactlessApp')],
    temp: path.join(D, 'T'),
    local: path.join(D, 'Local'),
    roaming: path.join(D, 'Roaming'),
    apps: []
  }
})
afterEach(() => rmSync(D, { recursive: true, force: true }))

describe('installers of apps you have', () => {
  it('says so at once, whatever the age', async () => {
    places = {
      ...places,
      apps: ['Visual Studio Code', 'Google Chrome', 'Mozilla Firefox (x64 en-US)']
    }
    const at = (n: string): string => put(path.join(path.relative(D, places.known.downloads), n))
    at('ChromeSetup.exe')
    at('Firefox Setup 128.0.exe')
    at('VisualStudioSetup.exe')
    const list = await suggest(files, places)
    expect(list.map((s) => [s.name, s.why, s.effect]).sort()).toEqual([
      ['ChromeSetup.exe', 'installed', 'Google Chrome is already installed'],
      ['Firefox Setup 128.0.exe', 'installed', 'Mozilla Firefox (x64 en-US) is already installed']
    ])
  })
})

describe.skipIf(process.platform !== 'win32')('what can be deleted to free up space', () => {
  it('finds leftovers, once they are old enough', async () => {
    put('T/session/deep/leftover.bin', BIG)
    put('T/small.log')
    put('Local/CrashDumps/app.exe.123.dmp')
    put('me/.vscode/settings.json')
    put('me/Downloads/film.mp4.crdownload')
    put('me/Downloads/AppSetup-1.2.exe')
    put('me/Downloads/tool.msi')
    put('me/Downloads/huge film.mkv')
    expect(await found(0)).toEqual({})
    expect(await found(40)).toEqual({
      'T/session': 'temp',
      'Local/CrashDumps/app.exe.123.dmp': 'crash',
      'me/Downloads/film.mp4.crdownload': 'partial',
      'me/Downloads/AppSetup-1.2.exe': 'installer',
      'me/Downloads/tool.msi': 'installer'
    })
    expect((await found(400))['me/Downloads/huge film.mkv']).toBe('old')
  })

  it('leaves programs, games, projects, app data and Tactless alone', async () => {
    put('me/Downloads/Player/player.exe')
    put('me/Downloads/Player/core.dll')
    put('me/Downloads/Player/data/huge setup.msi')
    put('me/Downloads/site/package.json')
    put('me/Downloads/site/assets/huge intro.mp4')
    put('me/Downloads/portable-tool.exe')
    put('T/running/app.exe')
    put('T/running/app.dll')
    put('T/running/lib/data.bin', BIG)
    put('Games/Some Game/Downloads/huge setup.msi')
    put('AppData/Local/Thing/Downloads/huge setup.msi')
    put('TactlessApp/Downloads/huge setup.msi')
    put('Local/CrashDumps/notes.txt')
    expect(await found(900)).toEqual({})
  })

  it('leaves the user’s own files outside Downloads alone', async () => {
    put('me/Documents/huge thesis.zip')
    put('me/Videos/huge wedding.mp4')
    put('me/Documents/Setup guide.msi')
    put('me/Documents/a.bin', 'same')
    put('me/Pictures/b.bin', 'same')
    expect(await found(900)).toEqual({})
  })

  it('offers only known app caches, and not while the app is open', async () => {
    const chrome = 'Local/Google/Chrome/User Data'
    put(`${chrome}/Default/Cache/data_1`, 21 * MB)
    put(`${chrome}/Default/Login Data`, 21 * MB)
    put(`${chrome}/Default/IndexedDB/mail.db`, 21 * MB)
    put('Local/pip/Cache/wheel', 21 * MB)
    put('Local/Yarn/Cache/tiny', 10)
    put('Local/Some App/Cache/data', 21 * MB)
    const cache = `${chrome}/Default/Cache`
    expect(await found(0)).toEqual({ [cache]: 'cache', 'Local/pip/Cache': 'cache' })
    const list = await suggest(files, places)
    const offer = list.find((s) => s.name === 'Chrome cache')!
    expect(await stillFits(offer)).toBe(true)
    put(`${chrome}/lockfile`)
    expect(await stillFits(offer)).toBe(false)
    expect(await found(0)).toEqual({ 'Local/pip/Cache': 'cache' })
  })

  it('offers the caches of Gradle, Dart and NVIDIA, and nothing next to them', async () => {
    put('me/.gradle/caches/8.13/transforms/a.jar', 21 * MB)
    put('me/.gradle/gradle.properties', 21 * MB)
    put('Local/.dartServer/.analysis-driver/a', 21 * MB)
    put('Local/.dartServer/.prompts/a', 21 * MB)
    put('LocalLow/NVIDIA/PerDriverVersion/DXCache/a.nvph', 21 * MB)
    put('LocalLow/Some Game/save.dat', 21 * MB)
    expect(await found(0)).toEqual({
      'me/.gradle/caches': 'cache',
      'Local/.dartServer/.analysis-driver': 'cache',
      'LocalLow/NVIDIA/PerDriverVersion/DXCache': 'cache'
    })
  })

  it('leaves a temp folder that was used again', async () => {
    put('T/session/leftover.bin', BIG)
    const [s] = await suggest(files, places, undefined, Date.now() + 40 * DAY)
    expect(await stillFits(s)).toBe(true)
    put('T/session/deep/new.txt')
    expect(await stillFits(s)).toBe(false)
  })

  it('does not call two builds with different names copies', async () => {
    put('me/Downloads/app-dev-b48-mapping.txt', 'same text')
    put('me/Downloads/app-prod-b47-mapping.txt', 'same text')
    expect(await found(0)).toEqual({})
  })

  it('offers an extra copy only while the one that stays is really there', async () => {
    const keep = put('me/Documents/report.pdf', 'the report')
    const extra = put('me/Downloads/report (1).pdf', 'the report')
    put('me/Downloads/other.pdf', 'a different')
    put('me/Downloads/other2.pdf', 'THE report')
    const list = await suggest(files, places)
    expect(list.map((s) => [s.path, s.why, s.keep?.path])).toEqual([[extra, 'copy', keep]])
    expect(await stillFits(list[0])).toBe(true)
    writeFileSync(keep, 'the REPORT')
    utimesSync(keep, new Date(), new Date(Date.now() + 5000))
    expect(await stillFits(list[0])).toBe(false)
    rmSync(keep)
    expect(await stillFits(list[0])).toBe(false)
  })

  it('never offers every copy, not even as an old installer', async () => {
    for (const n of ['x-setup.exe', 'x-setup (1).exe', 'x-setup (2).exe'])
      put(`me/Downloads/${n}`, 'installer')
    expect(await found(900)).toEqual({
      'me/Downloads/x-setup (1).exe': 'copy',
      'me/Downloads/x-setup (2).exe': 'copy'
    })
  })

  it('does not offer a second name of the same file', async () => {
    const one = put('me/Downloads/tool-setup.exe', 'installer')
    linkSync(one, path.join(path.dirname(one), 'tool-setup (1).exe'))
    files.push({ ...files[0], name: 'tool-setup (1).exe', path: one.replace('.exe', ' (1).exe') })
    expect(Object.values(await found(900))).toEqual(['installer'])
  })

  it('notices a file that changed after it was offered', async () => {
    const p = put('me/Downloads/tool.msi')
    const [s] = await suggest(files, places, undefined, Date.now() + 40 * DAY)
    expect(await stillFits(s)).toBe(true)
    writeFileSync(p, 'now something else')
    expect(await stillFits(s)).toBe(false)
  })
})

describe.runIf(process.platform === 'win32')('where it looks', () => {
  it('takes Downloads and Desktop on any drive, and nothing twice', async () => {
    mkdirSync(path.join(D, 'Downloads/Desktop'), { recursive: true })
    mkdirSync(places.known.documents, { recursive: true })
    places.known.downloads = path.join(D, 'Downloads')
    const found = await foldersToScan([D], places)
    expect(found.sort()).toEqual([places.known.documents, places.known.downloads].sort())
  })
})

import { promises as fs } from 'original-fs'
import path from 'node:path'
import type { Places } from './types'

export interface Cache {
  name: string
  path: string
  effect: string
  /** This file exists while the app is open, and then its cache is left alone. */
  lock?: string
}

const BROWSERS = [
  ['Chrome', 'Google/Chrome/User Data'],
  ['Edge', 'Microsoft/Edge/User Data'],
  ['Brave', 'BraveSoftware/Brave-Browser/User Data']
]
const LOCAL = [
  ['pip', 'pip/Cache'],
  ['npm', 'npm-cache/_cacache'],
  ['Yarn', 'Yarn/Cache'],
  ['Electron', 'electron/Cache'],
  ['Electron Builder', 'electron-builder/Cache']
]

const NVIDIA = ['NVIDIA/DXCache', '../LocalLow/NVIDIA/PerDriverVersion/DXCache']
const DART = '.dartServer/.analysis-driver'

const PROFILE = /^(Default|Profile \d+)$/
const again = (name: string): string => `${name} downloads again when it needs to`
const slower = (name: string): string => `Websites open slower in ${name} the first time`

// Only folders the app itself fills again when it needs them. Never add one that holds
// sign-ins, settings, offline data, or packages that projects link to (pnpm, uv, NuGet).
export async function knownCaches({ local, roaming, known }: Places): Promise<Cache[]> {
  const out: Cache[] = [
    {
      name: 'Gradle cache',
      path: path.join(known.home, '.gradle', 'caches'),
      effect: 'The next Android or Java build is slower and needs internet'
    }
  ]
  if (local)
    out.push({
      name: 'Dart and Flutter code analysis',
      path: path.join(local, DART),
      effect: 'Your editor reads Flutter projects from the start again'
    })
  if (local) {
    for (const [name, rel] of LOCAL)
      out.push({
        name: `${name} cache`,
        path: path.join(local, rel),
        effect: again(name)
      })
    for (const [name, rel] of BROWSERS) {
      const data = path.join(local, rel)
      const profiles = await fs.readdir(data).catch(() => [])
      for (const p of profiles.filter((n) => PROFILE.test(n)))
        for (const kind of ['Cache', 'Code Cache'])
          out.push({
            name: `${name} ${kind.toLowerCase()}`,
            path: path.join(data, p, kind),
            effect: slower(name),
            lock: path.join(data, 'lockfile')
          })
    }
  }
  if (local)
    for (const rel of NVIDIA)
      out.push({
        name: 'NVIDIA graphics cache',
        path: path.join(local, rel),
        effect: 'Games can stutter the first time'
      })
  if (roaming)
    out.push({
      name: 'VS Code extension downloads',
      path: path.join(roaming, 'Code', 'CachedExtensionVSIXs'),
      effect: 'VS Code downloads extensions again to reinstall them'
    })
  return out
}

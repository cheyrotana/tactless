import { app, shell, utilityProcess, type UtilityProcess } from 'electron'
import { promises as fs, mkdirSync } from 'original-fs'
import path from 'node:path'
import type { Clean } from '../../shared/types'
import { Cleaner } from './cleaner'
import { mustKeep } from './paths'
import { stillFits } from './suggest'
import type { KnownFolders, Offer, Places } from './types'
import type { Order, Report } from './worker'
import worker from './worker?modulePath'

export type Computer = { drives: string[]; apps: string[] }

/** Only for tests: Clean then sees this folder instead of the PC, and has its own bin in it. */
const sandbox = app.isPackaged ? undefined : process.env['TACTLESS_SANDBOX']

function knownFolders(): KnownFolders {
  const home = sandbox ?? app.getPath('home')
  // Windows has no answer for a standard folder that was removed.
  const get = (name: Exclude<keyof KnownFolders, 'home'>): string => {
    const usual = path.join(home, name[0].toUpperCase() + name.slice(1))
    if (sandbox) return usual
    try {
      return app.getPath(name)
    } catch {
      return usual
    }
  }
  return {
    home,
    downloads: get('downloads'),
    desktop: get('desktop'),
    documents: get('documents'),
    pictures: get('pictures'),
    videos: get('videos'),
    music: get('music')
  }
}

async function findPlaces(apps: string[]): Promise<Places> {
  const temp = sandbox ? path.join(sandbox, 'Temp') : app.getPath('temp')
  return {
    known: knownFolders(),
    own: [app.getPath('userData'), path.dirname(app.getPath('exe')), app.getAppPath()],
    temp: await fs.realpath(temp).catch(() => temp),
    local: sandbox ? path.join(sandbox, 'Local') : (process.env['LOCALAPPDATA'] ?? null),
    roaming: sandbox ? null : app.getPath('appData'),
    apps: sandbox ? [] : apps
  }
}

async function trash(target: string): Promise<void> {
  if (!sandbox) return shell.trashItem(target)
  mkdirSync(path.join(sandbox, 'Bin'), { recursive: true })
  await fs.rename(target, path.join(sandbox, 'Bin', path.basename(target)))
}

export function startCleaner(
  kept: Record<string, number>,
  computer: () => Promise<Computer>,
  changed: (state: Clean) => void
): Cleaner {
  let child: UtilityProcess | null = null
  let places: Places

  const scan = async (onProgress: (files: number) => void): Promise<Offer[] | null> => {
    const { drives, apps } = await computer()
    places = await findPlaces(apps)
    return new Promise((done) => {
      const running = utilityProcess.fork(worker, [], {
        serviceName: 'Tactless Clean',
        env: { ...process.env, UV_THREADPOOL_SIZE: '16' }
      })
      child = running
      running.on('message', (report: Report) => {
        if ('files' in report) return onProgress(report.files)
        done(report.offers)
        running.kill()
      })
      running.on('exit', () => {
        child = null
        done(null)
      })
      running.postMessage({ drives: sandbox ? [] : drives, places } satisfies Order)
    })
  }

  // Known caches are inside AppData, which is otherwise off limits, and are named one by one.
  const mayGo = (offer: Offer): boolean =>
    offer.why === 'cache' ||
    offer.why === 'crash' ||
    !mustKeep(offer.path, places.known, places.own)

  return new Cleaner({
    scan,
    stop: () => child?.kill(),
    safe: async (offer) => mayGo(offer) && (await stillFits(offer)),
    trash,
    kept,
    changed
  })
}

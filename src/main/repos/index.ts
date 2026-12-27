import { utilityProcess } from 'electron'
import { appendFileSync } from 'node:fs'
import path from 'node:path'
import type { Repo, Repos, Way } from '../../shared/types'
import { sandbox } from '../sandbox'
import { openRepo, waysHere } from './open'
import { statusOf } from './status'
import worker from './worker?modulePath'

const SETTLE_MS = 250

type Tools = {
  drives: () => Promise<string[]>
  found: (list: Repo[]) => void
  changed: (state: Repos) => void
}

export class RepoShelf {
  state: Repos
  private looking = false
  private asked: NodeJS.Timeout | undefined

  constructor(
    list: Repo[],
    way: Way | undefined,
    private tools: Tools
  ) {
    const ways = waysHere()
    this.state = { list, at: 0, ways, way: way && ways.includes(way) ? way : ways[0], status: null }
  }

  private set(change: Partial<Repos>): void {
    this.state = { ...this.state, ...change }
    this.tools.changed(this.state)
  }

  async look(): Promise<void> {
    if (this.looking) return
    this.looking = true
    const drives = sandbox ? [path.join(sandbox, 'Code')] : await this.tools.drives()
    const list = await new Promise<Repo[] | null>((done) => {
      const child = utilityProcess.fork(worker, [], {
        serviceName: 'Tactless Repos',
        env: { ...process.env, UV_THREADPOOL_SIZE: '16' }
      })
      child.on('message', (found: Repo[]) => {
        done(found)
        child.kill()
      })
      child.on('exit', () => done(null))
      child.postMessage(drives)
    })
    this.looking = false
    if (!list?.length) return
    const now = this.state.list[this.state.at]?.path
    this.tools.found(list)
    this.set({
      list,
      at: Math.max(
        0,
        list.findIndex((repo) => repo.path === now)
      )
    })
    this.select(this.state.at)
  }

  select(at: number): void {
    const { list } = this.state
    if (!list.length) return
    const next = ((at % list.length) + list.length) % list.length
    this.set({ at: next, status: next === this.state.at ? this.state.status : null })
    clearTimeout(this.asked)
    this.asked = setTimeout(async () => {
      const { path } = list[next]
      const status = await statusOf(path)
      if (this.state.list[this.state.at]?.path === path) this.set({ status })
    }, SETTLE_MS)
  }

  /** Only opens a repo that was found, never any other path. */
  open(target: string, way: Way): Repo | null {
    const at = this.state.list.findIndex((repo) => repo.path === target)
    if (at < 0 || !this.state.ways.includes(way)) return null
    if (sandbox) appendFileSync(path.join(sandbox, 'opened.txt'), `${way} ${target}\n`)
    else if (!openRepo(target, way)) return null
    this.set({ way })
    this.select(at)
    return this.state.list[at]
  }
}

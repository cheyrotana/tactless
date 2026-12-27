import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import { sandbox } from './sandbox'
import program from '../../resources/helper.exe?asset&asarUnpack'

export type HelperMessage =
  | {
      t: 'music'
      none?: false
      title: string
      artist: string
      art: string | null
      playing: boolean
      progress: number
      canNext: boolean
      canPrev: boolean
    }
  | { t: 'volume'; none?: false; level: number; muted: boolean }
  | { t: 'music' | 'volume'; none: true }
  | { t: 'full'; on: boolean }
  | { t: 'copied'; secret: boolean }
  | { t: 'remembered' }
  | { t: 'places'; drives: string[]; apps: string[] }

const RESTART_MS = 3000

export class Helper {
  private child: ChildProcessWithoutNullStreams | null = null
  private stopped = false

  constructor(private listener: (message: HelperMessage) => void) {
    this.start()
  }

  private start(): void {
    if (this.stopped) return
    const child = spawn(program, { windowsHide: true })
    this.child = child
    createInterface({ input: child.stdout }).on('line', (line) => this.listener(JSON.parse(line)))
    child.stderr.resume()
    child.stdin.on('error', () => {})
    child.on('error', () => {})
    child.on('close', () => {
      this.child = null
      this.listener({ t: 'music', none: true })
      this.listener({ t: 'volume', none: true })
      setTimeout(() => this.start(), RESTART_MS)
    })
  }

  send(command: string): void {
    if (sandbox && !/^(pin|places|remember)/.test(command)) return
    this.child?.stdin.write(command + '\n')
  }

  stop(): void {
    this.stopped = true
    this.child?.stdin.end()
  }
}

import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import type { App, Desk, Placed, Ports } from '../shared/types'
import { sandbox } from './sandbox'
import program from '../../resources/helper.exe?asset&asarUnpack'

export type DeskMessage =
  | { t: 'mixer'; apps: Desk['mixer'] }
  | { t: 'front'; app: string | null; top: boolean; raised: number; hidden: number }
  | { t: 'owner'; port: number; id: number; name: string }
  | { t: 'layout'; list: Placed[] }
  | { t: 'read'; text: string }
  | { t: 'refused'; what: 'top' | 'stop' }

export type AroundMessage =
  | { t: 'drag'; on: boolean; x: number; y: number }
  | { t: 'mic'; app: string | null }
  | { t: 'bluetooth'; list: { name: string; level: number }[] }
  | { t: 'faces'; count: number }

export type HandMessage =
  | { t: 'held'; what: string | null }
  | { t: 'moved'; x: number; y: number }
  | { t: 'touch'; x: number; y: number; count: number }
  | { t: 'edge'; side: 'right' | 'top'; by: number }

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
  | {
      t: 'system'
      none?: false
      gpu: number | null
      network: number
      busiest: { name: string; share: number }
      biggest: { name: string; size: number }
    }
  | { t: 'music' | 'volume' | 'system'; none: true }
  | { t: 'light'; level: number }
  | ({ t: 'ports' } & Ports)
  | DeskMessage
  | HandMessage
  | AroundMessage
  | { t: 'touchpad'; has: boolean }
  | { t: 'numpad-off' }
  | { t: 'key'; down: boolean; big: boolean }
  | { t: 'has'; wifi: boolean; light: boolean }
  | { t: 'wifi'; signal: number | null }
  | { t: 'lux'; lux: number }
  | { t: 'lid'; was: [number, number] | null }
  | { t: 'apps'; list: App[] }
  | { t: 'ended'; name: string }
  | { t: 'full'; on: boolean }
  | { t: 'copied'; secret: boolean; files: string[] }
  | { t: 'remembered' }
  | { t: 'places'; drives: string[]; apps: string[] }

const RESTART_MS = 3000

/** The helper reads its commands as plain ASCII, one on each line. */
export const pack = (text: string): string => Buffer.from(text).toString('base64')

export class Helper {
  private child: ChildProcessWithoutNullStreams | null = null
  private stopped = false
  private standing = new Map<string, string>()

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
    for (const [name, value] of this.standing) this.send(`${name} ${value}`)
    child.on('error', () => {})
    child.on('close', () => {
      this.child = null
      this.listener({ t: 'music', none: true })
      this.listener({ t: 'volume', none: true })
      this.listener({ t: 'system', none: true })
      setTimeout(() => this.start(), RESTART_MS)
    })
  }

  send(command: string): void {
    if (
      sandbox &&
      !/^(pin|places|remember|apps|system|watch|ports|wifi|lux|self|find|layout|read|face)/.test(
        command
      )
    )
      return
    this.child?.stdin.write(command + '\n')
  }

  /** A setting that a restarted helper has to be told again. */
  set(
    name: 'system' | 'watch' | 'ports' | 'wifi' | 'lux' | 'lid' | 'self' | 'hands' | 'codes',
    value: string
  ): void {
    if (this.standing.get(name) === value) return
    this.standing.set(name, value)
    this.send(`${name} ${value}`)
  }

  stop(): void {
    this.stopped = true
    this.child?.stdin.end()
  }
}

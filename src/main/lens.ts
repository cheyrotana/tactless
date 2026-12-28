import { BrowserWindow, desktopCapturer, nativeImage, screen, type NativeImage } from 'electron'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Box, Lens as What, Seen } from '../shared/types'
import { sandbox } from './sandbox'
import { openLens, openShot } from './windows'

const MIN_SIDE = 6

export class Lens {
  private window: BrowserWindow | null = null
  private whole: NativeImage | null = null
  private display = screen.getPrimaryDisplay()
  private what: What = 'colour'
  private shots = new Map<BrowserWindow, { picture: string; grab: [number, number] }>()
  private folder: string | null = null

  constructor(
    private events: {
      closed: () => void
      shots: (count: number) => void
      read: (path: string) => void
    }
  ) {}

  async open(what: What): Promise<void> {
    this.close()
    this.display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
    this.whole = await this.look()
    if (this.whole.isEmpty()) return this.events.closed()
    this.what = what
    const window = openLens(this.display.bounds)
    this.window = window
    window.once('ready-to-show', () => {
      window.show()
      window.focus()
    })
    window.on('blur', () => this.close())
    window.on('closed', () => {
      if (this.window !== window) return
      this.window = null
      this.events.closed()
    })
  }

  close(): void {
    this.window?.close()
  }

  private async look(): Promise<NativeImage> {
    if (sandbox) return nativeImage.createFromPath(path.join(sandbox, 'screen.png'))
    const { size, scaleFactor, id } = this.display
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: {
        width: Math.round(size.width * scaleFactor),
        height: Math.round(size.height * scaleFactor)
      }
    })
    const found = sources.find((source) => source.display_id === String(id)) ?? sources[0]
    return found?.thumbnail ?? nativeImage.createEmpty()
  }

  seenBy(window: BrowserWindow | null): Seen | null {
    if (window && window === this.window && this.whole)
      return { what: this.what, picture: this.whole.toDataURL() }
    const shot = window && this.shots.get(window)
    return shot ? { what: 'shot', picture: shot.picture } : null
  }

  owns(window: BrowserWindow | null): boolean {
    return !!window && window === this.window
  }

  take({ x, y, width, height }: Box): void {
    const { whole, what, display } = this
    this.close()
    if (!whole) return
    const size = whole.getSize()
    const left = Math.round(Math.max(0, x) * size.width)
    const top = Math.round(Math.max(0, y) * size.height)
    const rect = {
      x: left,
      y: top,
      width: Math.min(size.width - left, Math.round(width * size.width)),
      height: Math.min(size.height - top, Math.round(height * size.height))
    }
    if (rect.width < MIN_SIDE || rect.height < MIN_SIDE) return
    const part = whole.crop(rect)
    if (what === 'read') {
      this.folder = mkdtempSync(path.join(tmpdir(), 'tactless-read-'))
      const file = path.join(this.folder, 'part.png')
      writeFileSync(file, part.toPNG())
      return this.events.read(file)
    }
    const { bounds } = display
    const shot = openShot({
      x: Math.round(bounds.x + x * bounds.width),
      y: Math.round(bounds.y + y * bounds.height),
      width: Math.round(width * bounds.width),
      height: Math.round(height * bounds.height)
    })
    this.shots.set(shot, { picture: part.toDataURL(), grab: [0, 0] })
    shot.once('ready-to-show', () => shot.show())
    shot.on('closed', () => {
      this.shots.delete(shot)
      this.events.shots(this.shots.size)
    })
    this.events.shots(this.shots.size)
  }

  forgetRead(): void {
    if (this.folder) rmSync(this.folder, { recursive: true, force: true })
    this.folder = null
  }

  drag(window: BrowserWindow, phase: 'start' | 'move' | 'end', x: number, y: number): boolean {
    const shot = this.shots.get(window)
    if (!shot) return false
    const [left, top] = window.getPosition()
    if (phase === 'start') shot.grab = [x - left, y - top]
    else window.setPosition(x - shot.grab[0], y - shot.grab[1])
    return true
  }

  closeShot(window: BrowserWindow | null): void {
    if (window && this.shots.has(window)) window.close()
  }
}

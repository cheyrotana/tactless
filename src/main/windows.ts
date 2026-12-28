import { BrowserWindow, screen, shell, type BrowserWindowConstructorOptions } from 'electron'
import { join } from 'node:path'
import icon from '../../resources/icon.png?asset'
import type { Pinnable, View } from '../shared/types'

const MENU_HEIGHT = 30
const DOCK_HEIGHT = 110

/** Its size, then how far it first sits from the right and from the top of the screen. */
const WIDGETS: Record<Pinnable, [number, number, number, number]> = {
  music: [336, 224, 24, 60],
  timer: [224, 224, 376, 60],
  volume: [140, 224, 616, 60],
  awake: [276, 176, 772, 60],
  mac: [276, 176, 1064, 60],
  system: [280, 330, 24, 300],
  repos: [390, 330, 320, 300],
  clips: [390, 330, 726, 300],
  battery: [336, 224, 24, 60],
  alarm: [240, 224, 376, 60],
  off: [336, 224, 632, 60],
  wifi: [336, 224, 24, 300],
  lid: [280, 224, 376, 300],
  dark: [224, 224, 672, 300],
  mixer: [390, 260, 24, 60],
  spaces: [336, 260, 430, 60],
  top: [224, 224, 24, 340],
  focus: [224, 224, 264, 340],
  socket: [224, 224, 504, 340],
  colour: [224, 224, 24, 584],
  shot: [224, 224, 264, 584],
  read: [224, 224, 504, 584],
  pad: [280, 224, 24, 60],
  shapes: [336, 224, 320, 60],
  numpad: [224, 260, 672, 60],
  wheel: [280, 260, 24, 300],
  edge: [280, 200, 320, 300],
  codes: [336, 260, 616, 340],
  sounds: [200, 200, 24, 580],
  ear: [280, 200, 240, 580],
  shelf: [224, 200, 24, 60],
  event: [300, 200, 264, 60],
  away: [224, 200, 580, 60],
  bluetooth: [280, 200, 24, 276],
  alerts: [200, 200, 320, 276]
}

function open(view: View, options: BrowserWindowConstructorOptions): BrowserWindow {
  const window = new BrowserWindow({
    show: false,
    frame: false,
    icon,
    ...options,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      autoplayPolicy: 'no-user-gesture-required'
    }
  })
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  const dev = process.env['ELECTRON_RENDERER_URL']
  if (dev) void window.loadURL(`${dev}?view=${view}`)
  else void window.loadFile(join(__dirname, '../renderer/index.html'), { query: { view } })
  return window
}

/** A window that never takes the keyboard away from the app in use. */
function openLayer(view: View, options: BrowserWindowConstructorOptions): BrowserWindow {
  return open(view, {
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    ...options
  })
}

export function openPanel(): BrowserWindow {
  return open('panel', {
    title: 'Tactless',
    width: 1240,
    height: 720,
    minWidth: 980,
    minHeight: 540,
    maximizable: false,
    fullscreenable: false,
    backgroundColor: '#201915'
  })
}

export function openIsland(bounds: Electron.Rectangle): BrowserWindow {
  const window = openLayer('island', { ...bounds, alwaysOnTop: true })
  window.setAlwaysOnTop(true, 'screen-saver')
  window.setIgnoreMouseEvents(true, { forward: true })
  return window
}

export function openPicker(): BrowserWindow {
  const window = open('picker', {
    width: 660,
    height: 480,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true
  })
  window.setAlwaysOnTop(true, 'screen-saver')
  return window
}

const WHEEL = 380

export function openWheel({ x, y }: Electron.Point): BrowserWindow {
  const window = openLayer('wheel-window', {
    x: x - WHEEL / 2,
    y: y - WHEEL / 2,
    width: WHEEL,
    height: WHEEL,
    alwaysOnTop: true
  })
  window.setAlwaysOnTop(true, 'screen-saver')
  window.setIgnoreMouseEvents(true)
  return window
}

export function openLens(bounds: Electron.Rectangle): BrowserWindow {
  const window = open('lens', {
    ...bounds,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    enableLargerThanScreen: true,
    backgroundColor: '#201915'
  })
  window.setAlwaysOnTop(true, 'screen-saver')
  return window
}

export function openShot(bounds: Electron.Rectangle): BrowserWindow {
  const window = open('shot-window', {
    ...bounds,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    minWidth: 60,
    minHeight: 60
  })
  window.setAlwaysOnTop(true, 'floating')
  return window
}

export function openWidget(view: Pinnable, place: [number, number] | undefined): BrowserWindow {
  const [width, height, right, top] = WIDGETS[view]
  const { workArea } = screen.getPrimaryDisplay()
  const seen = place && screen.getDisplayMatching({ x: place[0], y: place[1], width, height })
  const visible =
    place &&
    seen &&
    place[0] < seen.workArea.x + seen.workArea.width - 40 &&
    place[0] + width > seen.workArea.x + 40 &&
    place[1] < seen.workArea.y + seen.workArea.height - 40 &&
    place[1] + height > seen.workArea.y + 40
  const [x, y] = visible
    ? place
    : [
        workArea.x + Math.max(0, workArea.width - right - width),
        workArea.y + Math.max(0, Math.min(top, workArea.height - height))
      ]
  return openLayer(view, { width, height, x, y })
}

export function openMacScreen(): Record<'wall' | 'menu' | 'dock', BrowserWindow> {
  const { bounds } = screen.getPrimaryDisplay()
  const wall = openLayer('wall', { ...bounds, transparent: false, backgroundColor: '#5b8def' })
  const menu = openLayer('menu', { ...bounds, height: MENU_HEIGHT, alwaysOnTop: true })
  const dock = openLayer('dock', {
    ...bounds,
    y: bounds.y + bounds.height - DOCK_HEIGHT,
    height: DOCK_HEIGHT,
    alwaysOnTop: true
  })
  menu.setIgnoreMouseEvents(true)
  dock.setIgnoreMouseEvents(true, { forward: true })
  menu.setAlwaysOnTop(true, 'screen-saver')
  dock.setAlwaysOnTop(true, 'screen-saver')
  return { wall, menu, dock }
}

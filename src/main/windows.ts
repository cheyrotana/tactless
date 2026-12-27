import { BrowserWindow, screen, shell, type BrowserWindowConstructorOptions } from 'electron'
import { join } from 'node:path'
import icon from '../../resources/icon.png?asset'
import type { View } from '../shared/types'

const MENU_HEIGHT = 30
const DOCK_HEIGHT = 110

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

export function openWidget(
  view: 'music' | 'timer',
  place: [number, number] | undefined
): BrowserWindow {
  const width = view === 'music' ? 336 : 224
  const height = 224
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
    : [workArea.x + workArea.width - (view === 'music' ? 360 : 600), workArea.y + 60]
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

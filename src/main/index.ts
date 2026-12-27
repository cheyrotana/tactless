import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  Menu,
  powerSaveBlocker,
  screen,
  Tray
} from 'electron'
import trayIcon from '../../resources/tray.png?asset'
import { clock } from '../shared/clock'
import type { Action, Mac, Note, Pinnable, State } from '../shared/types'
import { Helper, type HelperMessage } from './helper'
import { load, save, type Saved } from './store'
import { measure } from './system'
import { Countdown } from './timer'
import { islandBounds, openIsland, openMacScreen, openPanel, openWidget } from './windows'

const REOPEN_MS = 3000

let saved: Saved
let state: State
let countdown: Countdown
let helper: Helper
let tray: Tray | null = null
let panel: BrowserWindow | null = null
let island: BrowserWindow | null = null
let macScreen: ReturnType<typeof openMacScreen> | null = null
let blocker = 0
let fullscreen = false
let quitting = false
const widgets: Partial<Record<Pinnable, BrowserWindow>> = {}

function send(channel: 'state' | 'note', value: State | Note): void {
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send(channel, value)
}

function update(change: Partial<State>): void {
  state = { ...state, ...change }
  send('state', state)
}

const note = (tool: Note['tool'], title: string, value: string, chime = false): void =>
  send('note', { tool, title, value, chime })

function pinToDesktop(window: BrowserWindow): void {
  helper.send(`pin ${window.getNativeWindowHandle().readBigUInt64LE()}`)
}

function showPanel(): void {
  if (!panel) {
    panel = openPanel()
    const opened = panel
    opened.once('ready-to-show', () => opened.show())
    opened.on('close', (event) => {
      if (quitting) return
      event.preventDefault()
      opened.hide()
    })
    opened.on('closed', () => (panel = null))
    return
  }
  if (panel.isMinimized()) panel.restore()
  panel.show()
  panel.focus()
}

function showIsland(): void {
  island = openIsland()
  const opened = island
  opened.once('ready-to-show', () => {
    if (!fullscreen) opened.showInactive()
  })
  opened.on('closed', () => {
    island = null
    if (!quitting) setTimeout(showIsland, REOPEN_MS)
  })
}

function showWidget(tool: Pinnable): void {
  if (widgets[tool]) return
  const window = openWidget(tool, saved.places[tool])
  widgets[tool] = window
  window.once('ready-to-show', () => {
    window.showInactive()
    pinToDesktop(window)
  })
  window.on('moved', () => {
    const [x, y] = window.getPosition()
    saved.places[tool] = [x, y]
    save(saved)
    pinToDesktop(window)
  })
  // The desktop owns widgets, so Windows closes them when Explorer restarts.
  window.on('closed', () => {
    delete widgets[tool]
    if (!quitting && saved.widgets[tool]) setTimeout(() => showWidget(tool), REOPEN_MS)
  })
}

function setWidget(tool: Pinnable, on: boolean): void {
  saved.widgets[tool] = on
  save(saved)
  if (on) showWidget(tool)
  else widgets[tool]?.close()
  update({ widgets: { ...saved.widgets } })
}

function setMac(to: Mac): void {
  if (to === state.mac) return
  if (to === 2) {
    macScreen = openMacScreen()
    const { wall, menu, dock } = macScreen
    wall.once('ready-to-show', () => {
      wall.showInactive()
      pinToDesktop(wall)
    })
    for (const window of [menu, dock])
      window.once('ready-to-show', () => {
        window.showInactive()
        island?.moveTop()
      })
    globalShortcut.register('Escape', () => setMac(0))
  } else if (macScreen) {
    globalShortcut.unregister('Escape')
    for (const window of Object.values(macScreen)) if (!window.isDestroyed()) window.destroy()
    macScreen = null
  }
  update({ mac: to })
  if (to === 0) note('mac', 'Windows', 'Phew')
  else note('mac', 'Mac mode', to === 1 ? 'Sorry' : 'Very sorry')
}

function setAwake(on: boolean): void {
  if (on) blocker = powerSaveBlocker.start('prevent-display-sleep')
  else powerSaveBlocker.stop(blocker)
  update({ awake: on })
  note('awake', 'Keep awake', on ? 'On' : 'Off')
}

async function readSystem(): Promise<void> {
  if (!state.system.on) return
  const now = await measure()
  if (state.system.on) update({ system: { on: true, ...now } })
}

function setVolume(level: number, muted: boolean): void {
  if (!state.volume) return
  if (level !== state.volume.level) helper.send(`volume ${level}`)
  if (muted !== state.volume.muted) helper.send(`mute ${muted ? 1 : 0}`)
  update({ volume: { level, muted } })
  note('volume', 'Volume', muted ? 'Muted' : `${level}%`)
}

function hear(message: HelperMessage): void {
  if (message.t === 'full') {
    fullscreen = message.on && state.mac !== 2
    if (fullscreen) island?.hide()
    else island?.showInactive()
  } else if (message.t === 'volume') {
    const before = state.volume
    const volume = message.none ? null : { level: message.level, muted: message.muted }
    update({ volume })
    if (before && volume && (before.level !== volume.level || before.muted !== volume.muted))
      note('volume', 'Volume', volume.muted ? 'Muted' : `${volume.level}%`)
  } else if (message.none) {
    update({ music: null })
  } else {
    const before = state.music
    const { title, artist, art, playing, progress, canNext, canPrev } = message
    update({ music: { title, artist, art, playing, progress, canNext, canPrev } })
    if (playing && title && (before?.title !== title || !before.playing))
      note('music', title, artist)
  }
}

function act(action: Action, sender: BrowserWindow | null): void {
  switch (action.do) {
    case 'music':
      return helper.send(action.what)
    case 'volume':
      return setVolume(Math.min(100, Math.max(0, Math.round(action.level))), false)
    case 'mute':
      return state.volume ? setVolume(state.volume.level, !state.volume.muted) : undefined
    case 'timer':
      countdown.toggle()
      update({ timer: countdown.state })
      return note('timer', 'Timer', clock(state.timer))
    case 'minutes':
      countdown.set(action.minutes)
      saved.minutes = countdown.state.minutes
      save(saved)
      update({ timer: countdown.state })
      return note('timer', 'Timer', `${saved.minutes} min`)
    case 'awake':
      return setAwake(!state.awake)
    case 'system':
      saved.system = !state.system.on
      save(saved)
      update({ system: { ...state.system, on: saved.system } })
      return void readSystem()
    case 'mac':
      return setMac(action.to)
    case 'pin':
      return setWidget(action.tool, !saved.widgets[action.tool])
    case 'zoom':
      return note('mac', 'Zoom', 'No')
    case 'window':
      if (action.what === 'show') return panel?.isFocused() ? panel.hide() : showPanel()
      if (action.what === 'hide') return panel?.hide()
      return panel?.minimize()
    case 'hit':
      return sender?.setIgnoreMouseEvents(!action.on, { forward: true })
  }
}

function start(): void {
  saved = load()
  countdown = new Countdown(saved.minutes)
  state = {
    music: null,
    volume: null,
    timer: countdown.state,
    awake: false,
    system: { on: saved.system, cpu: 0, memory: 0, disk: 0 },
    mac: 0,
    widgets: { ...saved.widgets }
  }

  ipcMain.handle('state', () => state)
  ipcMain.on('act', (event, action: Action) =>
    act(action, BrowserWindow.fromWebContents(event.sender))
  )

  helper = new Helper(hear)
  showIsland()
  showPanel()
  for (const tool of ['music', 'timer'] as const) if (saved.widgets[tool]) showWidget(tool)

  tray = new Tray(trayIcon)
  tray.setToolTip('Tactless')
  tray.on('click', showPanel)
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open Tactless', click: showPanel },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() }
    ])
  )

  setInterval(() => {
    const done = countdown.finish()
    if (done || state.timer.running) update({ timer: countdown.state })
    if (done) note('timer', 'Timer', 'Done', true)
  }, 250)
  void readSystem()
  setInterval(() => void readSystem(), 1500)

  const place = (): void => {
    island?.setBounds(islandBounds())
    if (state.mac === 2) setMac(1)
  }
  screen.on('display-metrics-changed', (_event, _display, changed) => {
    if (changed.includes('bounds') || changed.includes('scaleFactor')) place()
  })
  screen.on('display-added', place)
  screen.on('display-removed', place)
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.setAppUserModelId('com.cheyrotana.tactless')
  Menu.setApplicationMenu(null)
  app.on('second-instance', showPanel)
  app.on('before-quit', () => (quitting = true))
  app.on('will-quit', () => {
    helper?.stop()
    globalShortcut.unregisterAll()
  })
  app.on('window-all-closed', () => {
    if (quitting) app.quit()
  })
  // A broken screen must never leave the Mac picture covering Windows.
  app.on('render-process-gone', (_event, contents) => {
    setMac(0)
    if (!contents.isDestroyed()) contents.reload()
  })
  process.on('uncaughtException', (error) => {
    console.error(error)
    if (state?.mac) setMac(0)
  })
  void app.whenReady().then(start)
}

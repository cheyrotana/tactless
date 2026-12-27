import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  powerSaveBlocker,
  screen,
  shell,
  Tray
} from 'electron'
import trayIcon from '../../resources/tray.png?asset'
import { bytes } from '../shared/bytes'
import { clock } from '../shared/clock'
import type { Action, Mac, Mode, Note, Picking, Pinnable, State } from '../shared/types'
import { startCleaner, type Computer } from './clean'
import type { Cleaner } from './clean/cleaner'
import { Clips } from './clips'
import { readCopied, watchTestBoard, writeCopied } from './copies'
import { Helper, type HelperMessage } from './helper'
import { ISLAND, placeIsland } from './island'
import { PLANS } from './modes'
import { RepoShelf } from './repos'
import { load, save, type Saved } from './store'
import { measure } from './system'
import { Countdown } from './timer'
import { openIsland, openMacScreen, openPanel, openPicker, openWidget } from './windows'

const REOPEN_MS = 3000
const COMPUTER_MS = 4000
const DAY = 24 * 60 * 60 * 1000
const HOUR = 60 * 60 * 1000
const WAVE_MS = 90
const SHORTCUTS: Record<Picking, string> = {
  clips: 'Control+Alt+V',
  repos: 'Control+Alt+R'
}

let saved: Saved
let state: State
let countdown: Countdown
let helper: Helper
let cleaner: Cleaner
let repos: RepoShelf
let picker: BrowserWindow | null = null
let pasteAfter = false
let modeRun = 0
let modeTimer = false
let volumeBefore: State['volume'] = null
const clips = new Clips()
let computerFound: ((computer: Computer) => void)[] = []
let remembered: (() => void) | null = null
let tray: Tray | null = null
let panel: BrowserWindow | null = null
let island: BrowserWindow | null = null
let macScreen: ReturnType<typeof openMacScreen> | null = null
let blocker = 0
let fullscreen = false
let quitting = false
let grab: [number, number] = [0, 0]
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

function findIsland(): ReturnType<typeof placeIsland> {
  const primary = screen.getPrimaryDisplay()
  const { place } = saved.island
  if (state.mac || !place) return placeIsland(null, state.mac ? primary.bounds : primary.workArea)
  return placeIsland(place, screen.getDisplayNearestPoint({ x: place[0], y: place[1] }).workArea)
}

function moveIsland(): void {
  const { bounds, place } = findIsland()
  island?.setBounds(bounds)
  update({ island: { ...state.island, ...place } })
}

function revealIsland(): void {
  if (saved.island.shown && !fullscreen) island?.showInactive()
  else island?.hide()
}

function setIsland(shown: boolean): void {
  saved.island.shown = shown
  save(saved)
  update({ island: { ...state.island, shown } })
  revealIsland()
  buildTray()
}

function dragIsland(phase: 'start' | 'move' | 'end', x: number, y: number): void {
  if (state.mac) return
  saved.island.place = [x, y]
  moveIsland()
  if (phase !== 'end') return
  if (state.island.glued && state.island.at === ISLAND.width / 2) {
    const { workArea } = screen.getPrimaryDisplay()
    const [left] = island!.getPosition()
    if (left === Math.round(workArea.x + (workArea.width - ISLAND.width) / 2))
      saved.island.place = null
  }
  save(saved)
}

function dragWidget(
  window: BrowserWindow,
  tool: Pinnable,
  phase: 'start' | 'move' | 'end',
  x: number,
  y: number
): void {
  const { x: left, y: top, width, height } = window.getBounds()
  if (phase === 'start') grab = [x - left, y - top]
  const { workArea } = screen.getDisplayNearestPoint({ x, y })
  const place: [number, number] = [
    Math.min(workArea.x + workArea.width - width, Math.max(workArea.x, x - grab[0])),
    Math.min(workArea.y + workArea.height - height, Math.max(workArea.y, y - grab[1]))
  ]
  window.setBounds({ x: place[0], y: place[1], width, height })
  if (phase !== 'end') return
  saved.places[tool] = place
  save(saved)
  pinToDesktop(window)
}

function showIsland(): void {
  island = openIsland(findIsland().bounds)
  const opened = island
  opened.once('ready-to-show', revealIsland)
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
  moveIsland()
  if (to === 0) note('mac', 'Windows', 'Phew')
  else note('mac', 'Mac mode', to === 1 ? 'Sorry' : 'Very sorry')
}

function setAwake(on: boolean, quiet = false): void {
  if (on === state.awake) return
  if (on) blocker = powerSaveBlocker.start('prevent-display-sleep')
  else powerSaveBlocker.stop(blocker)
  update({ awake: on })
  if (!quiet) note('awake', 'Keep awake', on ? 'On' : 'Off')
}

async function readSystem(): Promise<void> {
  if (!state.system.on) return
  const now = await measure()
  if (state.system.on) update({ system: { on: true, ...now } })
}

function setVolume(level: number, muted: boolean, quiet = false): void {
  if (!state.volume) return
  if (level !== state.volume.level) helper.send(`volume ${level}`)
  if (muted !== state.volume.muted) helper.send(`mute ${muted ? 1 : 0}`)
  update({ volume: { level, muted } })
  if (!quiet) note('volume', 'Volume', muted ? 'Muted' : `${level}%`)
}

function setMode(mode: Mode): void {
  const run = ++modeRun
  const plan = PLANS[mode]
  if (!volumeBefore) volumeBefore = state.volume
  const before = volumeBefore
  const steps = [
    () => {
      if (plan.pause && state.music?.playing) helper.send('toggle')
    },
    () => {
      if (plan.minutes) countdown.set(plan.minutes)
      else if (modeTimer) countdown.set(saved.minutes)
      if (plan.minutes) countdown.toggle()
      modeTimer = !!plan.minutes
      update({ timer: countdown.state })
    },
    () => {
      const level = state.volume?.level ?? 0
      if (plan.volume === 'muted') setVolume(level, true, true)
      else if (plan.volume !== 'before') setVolume(plan.volume, false, true)
      else if (before) {
        setVolume(before.level, before.muted, true)
        volumeBefore = null
      }
    },
    () => setAwake(plan.awake, true)
  ]
  update({ mode })
  note('mode', mode, '')
  steps.forEach((step, i) => setTimeout(() => run === modeRun && step(), i * WAVE_MS))
}

/** Changing something a mode had set means that mode is no longer what is on. */
function leaveMode(): void {
  modeRun++
  volumeBefore = null
  modeTimer = false
  if (state.mode) update({ mode: null })
}

async function heardCopy(): Promise<void> {
  if (!saved.clips) return
  // Another program can still be holding the clipboard.
  const copied = await readCopied().catch(() => null)
  if (copied && saved.clips && clips.add(copied)) update({ clips: { on: true, list: clips.list } })
}

async function pick(what: Picking, byShortcut: boolean): Promise<void> {
  if (picker?.isVisible() && state.picker.what === what) return picker.hide()
  pasteAfter = byShortcut && what === 'clips'
  if (pasteAfter && !picker?.isVisible())
    await new Promise<void>((done) => {
      remembered = done
      setTimeout(done, 200)
      helper.send('remember')
    })
  const show = (): void => {
    update({ picker: { what, turn: state.picker.turn + 1 } })
    picker?.show()
    picker?.focus()
  }
  if (what === 'repos' && Date.now() - saved.reposAt > HOUR) void repos.look()
  if (picker) return show()
  picker = openPicker()
  picker.on('blur', () => picker?.hide())
  picker.on('closed', () => (picker = null))
  picker.once('ready-to-show', show)
}

function hear(message: HelperMessage): void {
  if (message.t === 'full') {
    fullscreen = message.on && state.mac !== 2
    revealIsland()
  } else if (message.t === 'copied') {
    if (!message.secret) void heardCopy()
  } else if (message.t === 'remembered') {
    remembered?.()
  } else if (message.t === 'places') {
    for (const found of computerFound) found({ drives: message.drives, apps: message.apps })
    computerFound = []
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
      leaveMode()
      return setVolume(Math.min(100, Math.max(0, Math.round(action.level))), false)
    case 'mute':
      leaveMode()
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
      leaveMode()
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
    case 'island':
      return setIsland(!saved.island.shown)
    case 'island-timer':
      saved.island.timer = !state.island.timer
      save(saved)
      return update({ island: { ...state.island, timer: saved.island.timer } })
    case 'drag': {
      const { phase, x, y } = action
      if (!sender) return
      if (sender === island) return dragIsland(phase, x, y)
      for (const tool of ['music', 'timer'] as const)
        if (sender === widgets[tool]) return dragWidget(sender, tool, phase, x, y)
      return
    }
    case 'scan':
      return void cleaner.scan()
    case 'stop':
      return cleaner.stop()
    case 'swipe':
      cleaner.swipe(action.path, action.to)
      return save(saved)
    case 'undo':
      cleaner.undo()
      return save(saved)
    case 'empty':
      return void cleaner.empty().then(() => {
        const { moved } = cleaner.state
        if (moved) note('clean', 'Recycle Bin', bytes(moved.size))
      })
    case 'reveal':
      return cleaner.has(action.path) ? shell.showItemInFolder(action.path) : undefined
    case 'open-bin':
      return void shell.openExternal('shell:RecycleBinFolder')
    case 'mode':
      return setMode(action.mode)
    case 'repo':
      return repos.select(action.at)
    case 'open-repo': {
      picker?.hide()
      const repo = repos.open(action.path, action.way)
      saved.way = repos.state.way
      save(saved)
      return repo ? note('repos', repo.name, repo.group) : undefined
    }
    case 'clips':
      saved.clips = !saved.clips
      save(saved)
      return update({ clips: { on: saved.clips, list: clips.list } })
    case 'forget':
      clips.clear()
      return update({ clips: { on: saved.clips, list: [] } })
    case 'copy': {
      const copied = clips.get(action.id)
      if (!copied) return
      clips.add(copied)
      update({ clips: { on: saved.clips, list: clips.list } })
      const paste = pasteAfter && !!picker && sender === picker
      picker?.hide()
      void writeCopied(copied).then(() => paste && helper.send('paste'))
      if (!paste)
        note('clips', 'text' in copied ? copied.text.trim().slice(0, 80) : 'Picture', 'Copied')
      return
    }
    case 'pick':
      return void pick(action.what, false)
    case 'close-picker':
      return picker?.hide()
    case 'window':
      if (action.what === 'show') return panel?.isFocused() ? panel.hide() : showPanel()
      if (action.what === 'hide') return panel?.hide()
      return panel?.minimize()
    case 'hit':
      return sender?.setIgnoreMouseEvents(!action.on, { forward: true })
  }
}

function buildTray(): void {
  tray?.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open Tactless', click: showPanel },
      {
        label: 'Island',
        type: 'checkbox',
        checked: saved.island.shown,
        click: () => setIsland(!saved.island.shown)
      },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() }
    ])
  )
}

const computer = (): Promise<Computer> =>
  new Promise((done) => {
    setTimeout(() => done({ drives: [], apps: [] }), COMPUTER_MS)
    computerFound.push(done)
    helper.send('places')
  })

async function picture(path: string): Promise<string | null> {
  if (path.startsWith('clip:')) {
    const copied = clips.get(Number(path.slice(5)))
    if (!copied || 'text' in copied) return null
    return nativeImage.createFromBuffer(copied.image).resize({ height: 160 }).toDataURL()
  }
  if (!cleaner.has(path)) return null
  const image = await nativeImage
    .createThumbnailFromPath(path, { width: 256, height: 256 })
    .catch(() => null)
  return image && !image.isEmpty() ? image.toDataURL() : null
}

function start(): void {
  saved = load()
  countdown = new Countdown(saved.minutes)
  repos = new RepoShelf(saved.repos, saved.way, {
    drives: async () => (await computer()).drives,
    found: (list) => {
      saved.repos = list
      saved.reposAt = Date.now()
      save(saved)
    },
    changed: (next) => update({ repos: next })
  })
  state = {
    repos: repos.state,
    clips: { on: saved.clips, list: [] },
    mode: null,
    picker: { what: 'repos', turn: 0 },
    keys: { repos: false, clips: false },
    music: null,
    volume: null,
    timer: countdown.state,
    awake: false,
    system: { on: saved.system, cpu: 0, memory: 0, disk: 0 },
    mac: 0,
    widgets: { ...saved.widgets },
    clean: { phase: 'idle', files: 0, cards: [], choices: [], moved: null },
    island: {
      at: 0,
      glued: true,
      low: false,
      shown: saved.island.shown,
      timer: saved.island.timer ?? false
    }
  }
  state.island = { ...state.island, ...findIsland().place }
  cleaner = startCleaner(saved.kept, computer, (clean) => update({ clean }))

  ipcMain.handle('state', () => state)
  ipcMain.handle('picture', (_event, path: string) => picture(path))
  ipcMain.on('act', (event, action: Action) =>
    act(action, BrowserWindow.fromWebContents(event.sender))
  )

  helper = new Helper(hear)
  showIsland()
  showPanel()
  for (const tool of ['music', 'timer'] as const) if (saved.widgets[tool]) showWidget(tool)

  repos.select(0)
  if (Date.now() - saved.reposAt > DAY) void repos.look()
  watchTestBoard(() => void heardCopy())
  const keyFor = (what: Picking): boolean =>
    globalShortcut.register(SHORTCUTS[what], () => void pick(what, true))
  update({ keys: { repos: keyFor('repos'), clips: keyFor('clips') } })

  tray = new Tray(trayIcon)
  tray.setToolTip('Tactless')
  tray.on('click', showPanel)
  buildTray()

  setInterval(() => {
    const done = countdown.finish()
    if (done || countdown.state.left !== state.timer.left) update({ timer: countdown.state })
    if (done) note('timer', 'Timer', 'Done', true)
  }, 250)
  void readSystem()
  setInterval(() => void readSystem(), 1500)

  const place = (): void => {
    moveIsland()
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

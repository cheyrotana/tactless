import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  net,
  powerMonitor,
  powerSaveBlocker,
  screen,
  shell,
  Tray
} from 'electron'
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync, statSync, watch } from 'node:fs'
import path from 'node:path'
import trayIcon from '../../resources/tray.png?asset'
import { bytes } from '../shared/bytes'
import { clock, span } from '../shared/clock'
import { changesIn, listPorts, movePort, sidesOf } from '../shared/ports'
import { deedName, HANDS, isDeed, type Hand, type Slot } from '../shared/hands'
import { percentOf, ranLow, strength, wantsDark } from '../shared/power'
import {
  PINNABLE,
  type Action,
  type Keyed,
  type Mac,
  type Mode,
  type Note,
  type Picking,
  type Desk,
  type Around,
  type Hands,
  type Lens as LensWhat,
  type Pinnable,
  type Ports,
  type Power,
  type PortSides,
  type State
} from '../shared/types'
import { Awake } from './awake'
import { Away } from './away'
import { Bedtime } from './bedtime'
import { nextEvent } from './calendar'
import { findPrograms, HandReader } from './hands'
import { Lens } from './lens'
import { startCleaner, type Computer } from './clean'
import type { Cleaner } from './clean/cleaner'
import { Clips } from './clips'
import { readCopied, watchTestBoard, writeCopied } from './copies'
import { Helper, pack, type AroundMessage, type DeskMessage, type HelperMessage } from './helper'
import { ISLAND, placeIsland } from './island'
import { PLANS } from './modes'
import { RepoShelf } from './repos'
import { sandbox } from './sandbox'
import { load, save, type Saved } from './store'
import { measure } from './system'
import { Countdown } from './timer'
import { installUpdate, watchForUpdates } from './updates'
import { openIsland, openMacScreen, openPanel, openPicker, openWheel, openWidget } from './windows'

const REOPEN_MS = 3000
const COMPUTER_MS = 4000
const DAY = 24 * 60 * 60 * 1000
const HOUR = 60 * 60 * 1000
const WAVE_MS = 90
const SETTLE_MS = 800
const WALK = 200
const SLOWEST_PEAK = 1e6
const SHORTCUTS: Record<Keyed, string> = {
  clips: 'Control+Alt+V',
  repos: 'Control+Alt+R',
  focus: 'Control+Alt+F',
  colour: 'Control+Alt+C',
  shot: 'Control+Alt+S',
  read: 'Control+Alt+T'
}
/** Parts of Windows that nobody would call an app. */
const NOT_APPS =
  /(host|hostw|broker|helper)$|^(ctfmon|dwm|csrss|winlogon|taskmgr|electron|tactless)$/i

let saved: Saved
let state: State
let countdown: Countdown
let awake: Awake
let bedtime: Bedtime
let guard = 0
let lens: Lens
let savingSpace = 0
let handReader: HandReader
let toldEvent = ''
let dropUntil: NodeJS.Timeout | undefined
const away = new Away()
let choosing: Slot | null = null
let wheel: BrowserWindow | null = null
let quietVolume: State['volume'] = null
let light: number | null = null
let peak = SLOWEST_PEAK
let settling: NodeJS.Timeout | undefined
let volumeHeard: State['volume'] = null
let volumeKeys = false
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

const note = (
  tool: Note['tool'],
  title: string,
  value: string,
  more: Pick<Note, 'chime' | 'level'> = {}
): void => send('note', { tool, title, value, ...more })

function pinToDesktop(window: BrowserWindow): void {
  helper.send(`pin ${window.getNativeWindowHandle().readBigUInt64LE()}`)
}

function showPanel(): void {
  if (!panel) {
    panel = openPanel()
    const opened = panel
    // The tests press through a debugger. A real mouse passing by would change their page.
    if (sandbox) opened.setIgnoreMouseEvents(true)
    opened.once('ready-to-show', () => opened.show())
    opened.on('close', (event) => {
      if (quitting) return
      event.preventDefault()
      opened.hide()
    })
    opened.on('closed', () => (panel = null))
    return
  }
  void repos.check()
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
  takeVolumeKeys()
}

/** Windows shows its own popup for these keys, unless something else answers them first. */
function takeVolumeKeys(): void {
  const take = !sandbox && saved.island.shown && !fullscreen && !!state.volume
  if (take === volumeKeys) return
  volumeKeys = take
  const turn = (by: number) => (): void => {
    const { level, muted } = state.volume ?? { level: 0, muted: true }
    act({ do: 'volume', level: level + by, muted: by < 0 && muted }, null)
  }
  const keys = {
    VolumeUp: turn(2),
    VolumeDown: turn(-2),
    VolumeMute: () => act({ do: 'mute' }, null)
  }
  for (const [key, press] of Object.entries(keys))
    if (take) globalShortcut.register(key, press)
    else globalShortcut.unregister(key)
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

function showAwake(quiet = false): void {
  const now = awake.state
  if (now.on && !state.awake.on) blocker = powerSaveBlocker.start('prevent-display-sleep')
  if (!now.on && state.awake.on) powerSaveBlocker.stop(blocker)
  helper.set('watch', now.app ? pack(now.app) : '')
  update({ awake: now })
  if (quiet) return
  const left = now.app ?? (now.left ? span(now.left) : 'On')
  note('awake', 'Keep awake', now.on ? left : 'Off')
}

async function readSystem(): Promise<void> {
  if (!state.system.on) return
  const now = await measure()
  if (state.system.on) update({ system: { ...state.system, ...now } })
}

function setVolume(level: number, muted: boolean, quiet = false): void {
  if (!state.volume) return
  if (level !== state.volume.level) helper.send(`volume ${level}`)
  if (muted !== state.volume.muted) helper.send(`mute ${muted ? 1 : 0}`)
  update({ volume: { level, muted } })
  // Windows is still answering the last few changes, and those answers are already out of date.
  volumeHeard = null
  clearTimeout(settling)
  settling = setTimeout(() => {
    settling = undefined
    if (volumeHeard) hearVolume(volumeHeard)
  }, SETTLE_MS)
  if (!quiet) noteVolume()
}

function noteVolume(): void {
  if (!state.volume) return
  const { level, muted } = state.volume
  note('volume', 'Volume', muted ? 'Muted' : `${level}%`, { level: muted ? 0 : level })
}

function hearVolume(volume: State['volume']): void {
  const before = state.volume
  update({ volume })
  takeVolumeKeys()
  if (before && volume && (before.level !== volume.level || before.muted !== volume.muted))
    noteVolume()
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
    () => {
      awake.turn(plan.awake, 0)
      showAwake(true)
    }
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

async function heardCopy(files: string[] = []): Promise<void> {
  if (!saved.clips) return
  // Another program can still be holding the clipboard.
  const copied = await readCopied(files).catch(() => null)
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
  update({ picker: { what, turn: state.picker.turn + 1 } })
  const show = (): void => {
    picker?.show()
    picker?.focus()
  }
  if (what === 'deeds') update({ programs: findPrograms() })
  if (what === 'apps') {
    update({ apps: [] })
    helper.send('apps')
  }
  if (what === 'repos' || what === 'work') {
    if (Date.now() - saved.reposAt > HOUR) void repos.look()
    else void repos.check()
  }
  if (picker) return show()
  picker = openPicker()
  picker.on('blur', () => picker?.hide())
  picker.on('closed', () => (picker = null))
  picker.once('ready-to-show', show)
}

const setDesk = (change: Partial<Desk>): void => update({ desk: { ...state.desk, ...change } })

const HIDE_MS = 220

async function openLens(what: LensWhat): Promise<void> {
  if (state.desk.lens) return lens.close()
  setDesk({ lens: what })
  const back = panel?.isVisible() && !panel.isMinimized()
  picker?.hide()
  panel?.hide()
  island?.hide()
  await new Promise((done) => setTimeout(done, HIDE_MS))
  try {
    await lens.open(what)
  } catch {
    setDesk({ lens: null })
  }
  revealIsland()
  if (back) panel?.showInactive()
}

const namesOf = (spaces: Saved['spaces']): string[][] =>
  spaces.map((space) => [...new Set(space.map(({ name }) => name))])

function setSpace(at: number, space: Saved['spaces'][number]): void {
  saved.spaces = saved.spaces.map((each, i) => (i === at ? space : each))
  save(saved)
  setDesk({ spaces: namesOf(saved.spaces) })
}

function copyText(text: string): void {
  void writeCopied({ text }, () => {})
}

function hearDesk(message: HelperMessage): message is DeskMessage {
  if (message.t === 'mixer') {
    setDesk({ mixer: message.apps.filter(({ name }) => !/^(electron|tactless)$/i.test(name)) })
  } else if (message.t === 'front') {
    const { app, top, raised, hidden } = message
    const before = state.desk
    setDesk({ front: app === null ? null : { app, top }, raised, hidden })
    if (app && raised !== before.raised && top) note('top', app, 'On top')
    if (!hidden !== !before.hidden) note('focus', 'Focus', hidden ? `${hidden} hidden` : 'Off')
  } else if (message.t === 'owner') {
    const { port, id, name } = message
    setDesk({ port: { number: port, id, name } })
  } else if (message.t === 'layout') {
    if (!message.list.length) note('spaces', 'Workspace', 'Nothing open')
    else setSpace(savingSpace, message.list)
  } else if (message.t === 'read') {
    lens.forgetRead()
    if (message.text) copyText(message.text)
    note('read', message.text.split('\n')[0] || 'Text', message.text ? 'Copied' : 'None found')
  } else if (message.t === 'refused') {
    if (message.what === 'top') note('top', state.desk.front?.app ?? 'Window', 'Not allowed')
    else note('socket', state.desk.port?.name ?? 'Port', 'Not allowed')
  } else return false
  return true
}

const setHands = (change: Partial<Hands>): void => update({ hands: { ...state.hands, ...change } })

function tellHands(): void {
  const { on } = state.hands
  helper.set('codes', pack(saved.hands.codes.map((code) => code.join('\t')).join('\n')))
  helper.set('hands', HANDS.filter((tool) => on[tool] && tool !== 'ear').join(','))
}

function setHand(tool: Hand, on: boolean): void {
  // The numpad takes the touchpad away, so it is never on by itself after a restart.
  if (tool !== 'numpad') {
    saved.hands.on = { ...saved.hands.on, [tool]: on }
    save(saved)
  }
  setHands({ on: { ...state.hands.on, [tool]: on } })
  tellHands()
}

function saveCodes(codes: Saved['hands']['codes']): void {
  saved.hands.codes = codes
  save(saved)
  setHands({ codes })
  tellHands()
}

function aimWheel(aim: number | null, held: string | null): void {
  setHands({ aim })
  if (!held) return wheel?.hide()
  if (wheel?.isVisible()) return
  const at = screen.getCursorScreenPoint()
  if (!wheel) {
    wheel = openWheel(at)
    const opened = wheel
    opened.once(
      'ready-to-show',
      () => state.hands.on.wheel && opened.webContents.send('state', state)
    )
    opened.on('closed', () => (wheel = null))
  }
  const { width, height } = wheel.getBounds()
  wheel.setPosition(Math.round(at.x - width / 2), Math.round(at.y - height / 2))
  wheel.showInactive()
}

function run(deed: string): void {
  if (!isDeed(deed)) {
    if (sandbox) appendFileSync(path.join(sandbox, 'opened.txt'), `${deed}\n`)
    else void shell.openPath(deed)
    return note('hands', deedName(deed), '')
  }
  switch (deed) {
    case 'toggle':
    case 'next':
    case 'prev':
      return act({ do: 'music', what: deed }, null)
    case 'mute':
      return act({ do: 'mute' }, null)
    case 'focus':
      return act({ do: 'focus' }, null)
    case 'shot':
    case 'read':
    case 'colour':
      return act({ do: 'lens', what: deed }, null)
    case 'desktop':
      return helper.send('chord 91+68')
    case 'clips':
    case 'repos':
      return void pick(deed, true)
    case 'panel':
      return act({ do: 'window', what: 'show' }, null)
    case 'lock':
      return lockPc()
  }
}

const setAround = (change: Partial<Around>): void =>
  update({ around: { ...state.around, ...change } })

const DROP_MS = 400
const MOST_SHELVED = 50
const PARTIAL = /\.(crdownload|part|partial|download|opdownload|tmp|!ut|!qb)$|^~\$|^\./i
const EVENT_NOTE_MS = 10 * 60_000
const [GREY_WIDTH, GREY_HEIGHT] = [320, 240]

/** The island lets the mouse through, and files too, so it is only solid while something is dragged over it. */
function hearDrag(on: boolean, x: number, y: number): void {
  clearInterval(dropUntil)
  if (!on) {
    if (!state.around.dropping) return
    dropUntil = setTimeout(() => {
      setAround({ dropping: false })
      island?.setIgnoreMouseEvents(true, { forward: true })
    }, DROP_MS)
    return
  }
  const over = (at: Electron.Point): boolean => {
    if (!island?.isVisible()) return false
    const { bounds, place } = findIsland()
    return (
      Math.abs(at.x - bounds.x - place.at) < 220 &&
      at.y >= bounds.y &&
      at.y < bounds.y + bounds.height
    )
  }
  if (over(screen.screenToDipPoint({ x, y }))) return
  dropUntil = setInterval(() => {
    const dropping = over(screen.getCursorScreenPoint())
    if (dropping === state.around.dropping) return
    setAround({ dropping })
    island?.setIgnoreMouseEvents(!dropping, { forward: true })
  }, 60)
}

async function dragShelf(sender: BrowserWindow | null): Promise<void> {
  const files = state.around.shelf.map((file) => file.path).filter((file) => existsSync(file))
  if (!sender || !files.length) return setAround({ shelf: [] })
  const icon = await app.getFileIcon(files[0], { size: 'normal' }).catch(() => trayPicture())
  sender.webContents.startDrag({
    file: files[0],
    files,
    icon: icon.isEmpty() ? trayPicture() : icon
  })
}

const trayPicture = (): Electron.NativeImage => nativeImage.createFromPath(trayIcon)

async function readCalendar(): Promise<void> {
  const link = saved.calendar
  if (!link) return
  try {
    const text = sandbox
      ? readFileSync(path.join(sandbox, 'calendar.ics'), 'utf8')
      : await net.fetch(link).then((answer) => {
          if (!answer.ok) throw new Error(String(answer.status))
          return answer.text()
        })
    if (saved.calendar === link) setAround({ event: nextEvent(text), calendar: 'ok' })
  } catch {
    if (saved.calendar === link) setAround({ calendar: 'failed' })
  }
}

function setCalendar(link: string | null): void {
  const clean = link?.replace(/^webcal:/i, 'https:') ?? null
  if (clean && !/^https:\/\/\S+$/i.test(clean)) return note('event', 'Calendar', 'Not a link')
  saved.calendar = clean
  save(saved)
  setAround({ calendar: clean ? 'ok' : 'none', event: null })
  void readCalendar()
}

function checkEvent(): void {
  const { event } = state.around
  if (!event) return
  const left = event.at - Date.now()
  const key = `${event.title} ${event.at}`
  if (left <= 0) {
    note('event', event.title, 'Now', { chime: true })
    setAround({ event: null })
    return void readCalendar()
  }
  if (left > EVENT_NOTE_MS || toldEvent === key) return
  toldEvent = key
  note('event', event.title, `${Math.ceil(left / 60_000)} min`)
}

function lockPc(): void {
  if (sandbox) return appendFileSync(path.join(sandbox, 'opened.txt'), 'lock\n')
  spawn('rundll32.exe', ['user32.dll,LockWorkStation'], { stdio: 'ignore' })
}

function setAway(on: boolean): void {
  away.reset()
  saved.away = on
  save(saved)
  setAround({ away: { ...state.around.away, on, seen: false } })
}

function watchDownloads(): void {
  const folder = sandbox ? path.join(sandbox, 'Downloads') : app.getPath('downloads')
  const waiting = new Map<string, NodeJS.Timeout>()
  const began = Date.now()
  try {
    watch(folder, (_event, name) => {
      if (!name || PARTIAL.test(name)) return
      clearTimeout(waiting.get(name))
      const tell = (): void => {
        waiting.delete(name)
        const stats = statSync(path.join(folder, name), { throwIfNoEntry: false })
        if (!stats?.isFile() || !stats.size || stats.birthtimeMs < began) return
        if (Date.now() - stats.ctimeMs < 10_000 && state.around.alerts)
          note('alerts', name, bytes(stats.size))
      }
      waiting.set(name, setTimeout(tell, 900))
    }).on('error', () => {})
  } catch {
    return
  }
}

function hearAround(message: HelperMessage): message is AroundMessage {
  if (message.t === 'drag') hearDrag(message.on, message.x, message.y)
  else if (message.t === 'mic') {
    const { mic, alerts } = state.around
    setAround({ mic: message.app })
    if (alerts && message.app !== mic)
      note('mic', message.app ?? mic ?? 'Microphone', message.app ? 'Mic on' : 'Mic off')
  } else if (message.t === 'bluetooth') {
    const before = new Set(state.around.bluetooth.map(({ name }) => name))
    setAround({ bluetooth: message.list })
    for (const { name, level } of message.list)
      if (!before.has(name)) note('bluetooth', name, `${level}%`)
  } else if (message.t === 'faces') {
    if (!state.around.away.on || state.around.away.locked) return true
    const now = away.look(message.count, powerMonitor.getSystemIdleTime() * 1000)
    if (away.seen !== state.around.away.seen)
      setAround({ away: { ...state.around.away, seen: away.seen } })
    if (now === 'warn') note('away', 'Locking', '10 sec', { chime: true })
    if (now === 'lock') lockPc()
  } else return false
  return true
}

const setPower = (change: Partial<Power>): void => update({ power: { ...state.power, ...change } })

function setAlarm(alarm: Power['alarm']): void {
  const before = state.power.alarm
  if (alarm === before) return
  if (before === 'off') guard = powerSaveBlocker.start('prevent-app-suspension')
  if (alarm === 'off') powerSaveBlocker.stop(guard)
  if (alarm === 'ringing') {
    quietVolume = state.volume
    setVolume(100, false, true)
  } else if (before === 'ringing' && quietVolume) {
    setVolume(quietVolume.level, quietVolume.muted, true)
  }
  setPower({ alarm })
  keepLid()
  note('alarm', 'Theft alarm', alarm === 'off' ? 'Off' : alarm === 'armed' ? 'On' : 'Unplugged')
}

function unplugged(): boolean {
  if (state.power.alarm !== 'armed') return false
  setAlarm('ringing')
  return true
}

function keepLid(): void {
  const { alarm, lid } = state.power
  helper.set('lid', alarm !== 'off' ? '2' : lid ? '1' : '0')
}

function setLid(on: boolean): void {
  setPower({ lid: on })
  keepLid()
  note('lid', 'Closed lid', on ? 'Stays on' : 'Sleeps')
}

const bedtimeText = (): string =>
  [bedtime.state.hour, bedtime.state.minute].map((n) => String(n).padStart(2, '0')).join(':')

function turnOffPc(): void {
  if (sandbox) return appendFileSync(path.join(sandbox, 'opened.txt'), 'shutdown\n')
  // Without a delay, Windows lets an app with unsaved work stop this. With one, it would not.
  spawn('shutdown.exe', ['/s', '/t', '0'], { windowsHide: true, stdio: 'ignore' })
}

function checkBedtime(): void {
  const now = bedtime.check()
  if (!now) return
  setPower({ off: bedtime.state })
  if (now === 'warn') note('off', 'Turning off', '1 min', { chime: true })
  else if (now === 'missed') note('off', 'Turn off', 'Missed')
  else turnOffPc()
}

function hearPorts(ports: Ports): void {
  const before = state.ports
  update({ ports })
  if (!before) return
  if (before.battery?.plugged && ports.battery && !ports.battery.plugged && unplugged()) return
  if (before.battery && ports.battery && ranLow(before.battery, ports.battery, saved.warn)) {
    const level = percentOf(ports.battery)
    return note('battery', 'Battery', `${level}%`, { level, chime: true })
  }
  for (const { port, plugged } of changesIn(before, ports)) {
    const { battery } = ports
    if (port.kind === 'power' && battery) {
      const level = percentOf(battery)
      note('battery', plugged ? 'Charging' : 'On battery', `${level}%`, { level })
    } else note('ports', port.name, plugged ? port.fact : 'Unplugged')
  }
}

function hear(message: HelperMessage): void {
  if (hearDesk(message) || hearAround(message)) return
  if (message.t === 'key') {
    for (const window of [island, panel, widgets.sounds]) window?.webContents.send('key', message)
  } else if (
    message.t === 'held' ||
    message.t === 'moved' ||
    message.t === 'touch' ||
    message.t === 'edge'
  ) {
    handReader.hear(message, state.hands.on.numpad)
  } else if (message.t === 'touchpad') {
    setHands({ touchpad: message.has })
  } else if (message.t === 'numpad-off') {
    setHand('numpad', false)
    note('hands', 'Numpad', 'Off')
  } else if (message.t === 'full') {
    fullscreen = message.on && state.mac !== 2
    revealIsland()
  } else if (message.t === 'copied') {
    if (!message.secret) void heardCopy(message.files)
  } else if (message.t === 'remembered') {
    remembered?.()
  } else if (message.t === 'places') {
    for (const found of computerFound) found({ drives: message.drives, apps: message.apps })
    computerFound = []
  } else if (message.t === 'volume') {
    const volume = message.none ? null : { level: message.level, muted: message.muted }
    if (settling && volume) volumeHeard = volume
    else hearVolume(volume)
  } else if (message.t === 'ports') {
    const { battery, usb, screens, audio, cable } = message
    hearPorts({ battery, usb, screens, audio, cable })
  } else if (message.t === 'has') {
    const { wifi, dark } = state.power
    setPower({
      wifi: message.wifi ? (wifi ?? { on: false, trail: [], best: 0 }) : null,
      dark: message.light ? (dark ?? { on: saved.dark, lux: 0 }) : null
    })
    if (message.light && saved.dark) helper.set('lux', '1')
  } else if (message.t === 'wifi') {
    const { wifi } = state.power
    if (!wifi?.on) return
    const trail = [...wifi.trail, message.signal ?? -100].slice(-WALK)
    setPower({ wifi: { on: true, trail, best: Math.max(...trail.map(strength)) } })
  } else if (message.t === 'lux') {
    const { dark } = state.power
    if (!dark?.on) return
    setPower({ dark: { on: true, lux: message.lux } })
    const wanted = wantsDark(message.lux)
    if (wanted !== null && wanted !== nativeTheme.shouldUseDarkColors) {
      helper.send(`dark ${wanted ? 1 : 0}`)
      note('dark', wanted ? 'Dark' : 'Light', `${message.lux} lux`)
    }
  } else if (message.t === 'lid') {
    saved.lidWas = message.was
    save(saved)
  } else if (message.t === 'light') {
    const { level } = message
    if (light !== null && light !== level) note('light', 'Brightness', `${level}%`, { level })
    light = level
    setHands({ brightness: level })
  } else if (message.t === 'apps') {
    update({ apps: message.list.filter(({ name }) => !NOT_APPS.test(name)) })
  } else if (message.t === 'ended') {
    if (awake.state.app !== message.name) return
    awake.turn(false)
    showAwake()
  } else if (message.t === 'system') {
    if (message.none)
      return update({
        system: { ...state.system, gpu: null, network: null, busiest: null, biggest: null }
      })
    const { gpu, network, busiest, biggest } = message
    peak = Math.max(peak, network)
    const share = Math.round((network / peak) * 100)
    update({
      system: { ...state.system, gpu, network: { speed: network, share }, busiest, biggest }
    })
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
      return setVolume(Math.min(100, Math.max(0, Math.round(action.level))), action.muted ?? false)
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
      awake.turn(!state.awake.on)
      return showAwake()
    case 'awake-for':
      leaveMode()
      awake.choose(action.minutes)
      saved.awake = action.minutes
      save(saved)
      return showAwake(!state.awake.on)
    case 'awake-during':
      picker?.hide()
      if (!state.apps.some(({ name }) => name === action.app)) return
      leaveMode()
      awake.during(action.app)
      return showAwake()
    case 'system':
      saved.system = !state.system.on
      helper.set('system', saved.system ? '1' : '0')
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
      if (lens.drag(sender, phase, x, y)) return
      for (const tool of PINNABLE)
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
      if ('files' in copied && !copied.files.some((file) => existsSync(file))) {
        picker?.hide()
        return note('clips', path.basename(copied.files[0]), 'Gone')
      }
      clips.add(copied)
      update({ clips: { on: saved.clips, list: clips.list } })
      const paste = pasteAfter && !!picker && sender === picker
      picker?.hide()
      const writeFiles = (files: string[]): void =>
        helper.send(`files ${pack(files.filter((file) => existsSync(file)).join('\n'))}`)
      void writeCopied(copied, writeFiles).then(() => paste && helper.send('paste'))
      if (!paste) note('clips', 'image' in copied ? 'Picture' : clips.list[0].text, 'Copied')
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
    case 'shelve': {
      const paths = action.paths.filter((file) => path.isAbsolute(file) && existsSync(file))
      const old = state.around.shelf.filter((file) => !paths.includes(file.path))
      const added = paths.map((file) => ({ path: file, name: path.basename(file) }))
      if (!added.length) return
      const shelf = [...old, ...added].slice(-MOST_SHELVED)
      setAround({ shelf })
      return note('shelf', added[0].name, shelf.length > 1 ? `${shelf.length} files` : 'Held')
    }
    case 'drag-shelf':
      return void dragShelf(sender)
    case 'clear-shelf':
      return setAround({ shelf: [] })
    case 'calendar':
      return setCalendar(action.link)
    case 'away':
      return setAway(!state.around.away.on)
    case 'look': {
      if (sender !== island || !state.around.away.on) return
      if (Buffer.byteLength(action.grey, 'base64') !== GREY_WIDTH * GREY_HEIGHT) return
      return helper.send(`face ${GREY_WIDTH} ${GREY_HEIGHT} ${action.grey}`)
    }
    case 'blind':
      setAway(false)
      return note('away', 'Camera', 'Not allowed')
    case 'alerts':
      saved.alerts = !saved.alerts
      save(saved)
      return setAround({ alerts: saved.alerts })
    case 'hand':
      return setHand(action.tool, !state.hands.on[action.tool])
    case 'choose-deed':
      choosing = action.slot
      return void pick('deeds', false)
    case 'take-deed': {
      picker?.hide()
      const { deed } = action
      if (!choosing || !(isDeed(deed) || state.programs.includes(deed))) return
      saved.hands.slots = { ...saved.hands.slots, [choosing]: deed }
      choosing = null
      save(saved)
      return setHands({ slots: saved.hands.slots })
    }
    case 'add-code': {
      const clean = (text: string): string => text.replace(/[\t\r]/g, ' ')
      const code = clean(action.code).replace(/\n/g, '')
      const text = clean(action.text).replace(/\n/g, '\\n')
      if (code.length < 2 || !text) return
      return saveCodes([...saved.hands.codes.filter(([each]) => each !== code), [code, text]])
    }
    case 'drop-code':
      return saveCodes(saved.hands.codes.filter(([each]) => each !== action.code))
    case 'heard':
      if (!state.hands.on.ear) return
      return run(saved.hands.slots[action.what])
    case 'deaf':
      setHand('ear', false)
      return note('hands', 'Microphone', 'Not allowed')
    case 'app-volume':
      if (!state.desk.mixer.some(({ name }) => name === action.name)) return
      return helper.send(
        `app-volume ${pack(action.name)} ${Math.min(100, Math.max(0, Math.round(action.level)))}`
      )
    case 'top':
      return helper.send('top')
    case 'focus':
      return helper.send(`focus ${state.desk.hidden ? 0 : 1}`)
    case 'lens':
      return void openLens(action.what)
    case 'close-lens':
      return lens.close()
    case 'take-colour':
      if (!lens.owns(sender) || !/^#[0-9a-f]{6}$/.test(action.hex)) return
      lens.close()
      setDesk({ colour: action.hex })
      copyText(action.hex)
      return note('colour', action.hex, 'Copied')
    case 'take-box':
      return lens.owns(sender) ? lens.take(action.box) : undefined
    case 'copy-shot': {
      if (!lens.seenBy(sender)) return
      const image = nativeImage.createFromDataURL(action.picture)
      const { width, height } = image.getSize()
      const copied = { image: image.toPNG(), key: String(Date.now()), size: `${width} × ${height}` }
      void writeCopied(copied, () => {})
      return note('shot', 'Picture', 'Copied')
    }
    case 'close-shot':
      return lens.closeShot(sender)
    case 'find':
      return Number.isInteger(action.port) ? helper.send(`find ${action.port}`) : undefined
    case 'end': {
      const { port } = state.desk
      return port?.id ? helper.send(`end ${port.number} ${port.id}`) : undefined
    }
    case 'save-space':
      savingSpace = action.at
      return helper.send('layout')
    case 'open-space': {
      const space = saved.spaces[action.at] ?? []
      if (!space.length) return
      const lines = space.map(({ path, place }) => [path, ...place].join('\t'))
      helper.send(`arrange ${pack(lines.join('\n'))}`)
      return note('spaces', 'Workspace', namesOf([space])[0].join(', '))
    }
    case 'drop-space':
      return setSpace(action.at, [])
    case 'warn-at':
      saved.warn = Math.min(50, Math.max(5, Math.round(action.level)))
      save(saved)
      return setPower({ warn: saved.warn })
    case 'alarm':
      if (state.power.alarm !== 'off') return setAlarm('off')
      return state.ports?.battery?.plugged ? setAlarm('armed') : undefined
    case 'off':
      bedtime.turn(!bedtime.state.on)
      setPower({ off: bedtime.state })
      return note('off', 'Turn off', bedtime.state.on ? bedtimeText() : 'Never mind')
    case 'off-at':
      bedtime.set(action.hour, action.minute)
      saved.off = [bedtime.state.hour, bedtime.state.minute]
      save(saved)
      return setPower({ off: bedtime.state })
    case 'wifi': {
      const { wifi } = state.power
      if (!wifi) return
      helper.set('wifi', wifi.on ? '0' : '1')
      return setPower({ wifi: { on: !wifi.on, trail: [], best: 0 } })
    }
    case 'lid':
      return setLid(!state.power.lid)
    case 'dark': {
      const { dark } = state.power
      if (!dark) return
      saved.dark = !dark.on
      save(saved)
      helper.set('lux', saved.dark ? '1' : '0')
      return setPower({ dark: { on: saved.dark, lux: dark.lux } })
    }
    case 'place-port': {
      if (!state.ports) return
      const now = sidesOf(listPorts(state.ports), saved.ports)
      const ids = now.map((side) => side.map(({ id }) => id)) as PortSides
      if (!ids.flat().includes(action.id)) return
      saved.ports = movePort(ids, action.id, action.side, action.at)
      save(saved)
      return update({ portSides: saved.ports })
    }
    case 'update':
      return state.update ? installUpdate() : undefined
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
      ...(state.update
        ? [{ label: `Restart to update to ${state.update}`, click: installUpdate }]
        : []),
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

async function thumbnail(file: string): Promise<string | null> {
  const image = await nativeImage
    .createThumbnailFromPath(file, { width: 256, height: 256 })
    .catch(() => null)
  return image && !image.isEmpty() ? image.toDataURL() : null
}

async function picture(source: string): Promise<string | null> {
  if (source.startsWith('clip:')) {
    const copied = clips.get(Number(source.slice(5)))
    if (!copied || 'text' in copied) return null
    if ('files' in copied) return thumbnail(copied.files[0])
    return nativeImage.createFromBuffer(copied.image).resize({ height: 160 }).toDataURL()
  }
  return cleaner.has(source) ? thumbnail(source) : null
}

function start(): void {
  saved = load()
  countdown = new Countdown(saved.minutes)
  awake = new Awake(saved.awake)
  bedtime = new Bedtime(...saved.off)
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
    keys: { repos: false, clips: false, focus: false, colour: false, shot: false, read: false },
    music: null,
    volume: null,
    timer: countdown.state,
    awake: awake.state,
    apps: [],
    system: {
      on: saved.system,
      cpu: 0,
      memory: 0,
      disk: 0,
      gpu: null,
      network: null,
      busiest: null,
      biggest: null
    },
    ports: null,
    portSides: saved.ports,
    power: {
      warn: saved.warn,
      alarm: 'off',
      off: bedtime.state,
      lid: false,
      wifi: null,
      dark: null
    },
    around: {
      shelf: [],
      dropping: false,
      mic: null,
      bluetooth: [],
      alerts: saved.alerts,
      away: { on: saved.away, seen: false, locked: false },
      event: null,
      calendar: saved.calendar ? 'ok' : 'none'
    },
    programs: [],
    hands: {
      on: Object.fromEntries(
        HANDS.map((tool) => [tool, saved.hands.on[tool] ?? false])
      ) as Hands['on'],
      touchpad: false,
      brightness: null,
      aim: null,
      slots: saved.hands.slots,
      codes: saved.hands.codes
    },
    desk: {
      mixer: [],
      front: null,
      raised: 0,
      hidden: 0,
      lens: null,
      colour: null,
      shots: 0,
      port: null,
      spaces: namesOf(saved.spaces)
    },
    mac: 0,
    update: null,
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
  cleaner = startCleaner(
    saved.kept,
    computer,
    () => state.repos.list.map((repo) => repo.path),
    (clean) => update({ clean })
  )

  lens = new Lens({
    closed: () => setDesk({ lens: null }),
    shots: (shots) => setDesk({ shots }),
    read: (file) => helper.send(`read ${pack(file)}`)
  })

  ipcMain.handle('state', () => state)
  ipcMain.handle('seen', (event) => lens.seenBy(BrowserWindow.fromWebContents(event.sender)))
  ipcMain.handle('picture', (_event, source: string) => picture(source))
  ipcMain.on('act', (event, action: Action) =>
    act(action, BrowserWindow.fromWebContents(event.sender))
  )

  handReader = new HandReader({
    run,
    volume: () => state.volume?.level ?? null,
    setVolume: (level) => act({ do: 'volume', level }, null),
    brightness: () => light,
    send: (command) => helper.send(command),
    digit: (digit) => helper.send(`digit ${pack(digit)}`),
    aim: aimWheel,
    note: (title, value) => note('hands', title, value),
    slots: () => saved.hands.slots
  })
  helper = new Helper(hear)
  tellHands()
  helper.set('system', saved.system ? '1' : '0')
  helper.set('ports', '1')
  helper.set('self', String(process.pid))
  if (saved.lidWas !== null) helper.send(`lid-was ${saved.lidWas}`)
  powerMonitor.on('on-battery', unplugged)
  const locked = (now: boolean) => (): void => {
    away.reset()
    setAround({ away: { ...state.around.away, seen: false, locked: now } })
  }
  powerMonitor.on('lock-screen', locked(true))
  powerMonitor.on('unlock-screen', locked(false))
  watchDownloads()
  void readCalendar()
  setInterval(() => void readCalendar(), 10 * 60_000)
  showIsland()
  showPanel()
  for (const tool of PINNABLE) if (saved.widgets[tool]) showWidget(tool)

  repos.select(0)
  if (Date.now() - saved.reposAt > DAY) void repos.look()
  else void repos.check()
  watchTestBoard(() => void heardCopy())
  const keyFor = (what: Keyed): boolean =>
    globalShortcut.register(SHORTCUTS[what], () => {
      if (what === 'repos' || what === 'clips') void pick(what, true)
      else act(what === 'focus' ? { do: 'focus' } : { do: 'lens', what }, null)
    })
  update({
    keys: {
      repos: keyFor('repos'),
      clips: keyFor('clips'),
      focus: keyFor('focus'),
      colour: keyFor('colour'),
      shot: keyFor('shot'),
      read: keyFor('read')
    }
  })

  tray = new Tray(trayIcon)
  tray.setToolTip('Tactless')
  tray.on('click', showPanel)
  buildTray()

  watchForUpdates((version) => {
    update({ update: version })
    buildTray()
  })

  setInterval(() => {
    const done = countdown.finish()
    if (done || countdown.state.left !== state.timer.left) update({ timer: countdown.state })
    if (done) note('timer', 'Timer', 'Done', { chime: true })
    checkBedtime()
    checkEvent()
    if (awake.over()) showAwake()
    else if (awake.state.left !== state.awake.left) update({ awake: awake.state })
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

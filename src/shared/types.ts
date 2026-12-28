import { HANDS, type Hand, type Heard, type Slot } from './hands'
export type Music = {
  title: string
  artist: string
  art: string | null
  playing: boolean
  progress: number
  canNext: boolean
  canPrev: boolean
}

export type Volume = { level: number; muted: boolean }
export type Timer = { minutes: number; left: number; running: boolean }
export type System = {
  on: boolean
  cpu: number
  memory: number
  disk: number
  gpu: number | null
  /** `share` is of the fastest it has been since Tactless started. */
  network: { speed: number; share: number } | null
  busiest: { name: string; share: number } | null
  biggest: { name: string; size: number } | null
}

/** Minutes to stay awake. 0 is no limit. */
export const SPANS = [0, 15, 30, 60, 120, 240, 480]
export type Awake = {
  on: boolean
  minutes: number
  left: number | null
  /** It stays awake until this program has closed. */
  app: string | null
}
export type App = { name: string; title: string }

export type Battery = {
  plugged: boolean
  charging: boolean
  /** All in milliwatt hours. */
  left: number
  full: number
  designed: number
  /** Milliwatts in or out, or null when the battery does not say. */
  rate: number | null
  volts: number
}
export type Ports = {
  battery: Battery | null
  usb: {
    id: string
    c: boolean
    device: { name: string; kind: string; speed: number; hub: boolean } | null
  }[]
  screens: { name: string; output: number; width: number; height: number; hertz: number }[]
  audio: { plugged: boolean } | null
  cable: { plugged: boolean; speed: number } | null
}
export type Lens = 'colour' | 'shot' | 'read'
export type Seen = { what: Lens; picture: string }
/** Parts of the screen, from 0 to 1. */
export type Box = { x: number; y: number; width: number; height: number }
export type Placed = { path: string; name: string; place: number[] }
export type Desk = {
  mixer: { name: string; level: number; muted: boolean; playing: boolean }[]
  /** The last window in front that is not Tactless. */
  front: { app: string; top: boolean } | null
  raised: number
  hidden: number
  lens: Lens | null
  colour: string | null
  shots: number
  port: { number: number; id: number; name: string } | null
  spaces: string[][]
}
export type Hands = {
  on: Record<Hand, boolean>
  touchpad: boolean
  brightness: number | null
  /** Which way the wheel points now: up, right, down or left. */
  aim: number | null
  slots: Record<Slot, string>
  codes: [string, string][]
}
export type NextEvent = { title: string; at: number }
export type Around = {
  shelf: { path: string; name: string }[]
  /** Something is being dragged over the island. */
  dropping: boolean
  /** The app that is using the microphone. */
  mic: string | null
  bluetooth: { name: string; level: number }[]
  alerts: boolean
  away: { on: boolean; seen: boolean; locked: boolean }
  event: NextEvent | null
  calendar: 'none' | 'ok' | 'failed'
}
export type Bedtime = { hour: number; minute: number; on: boolean }
export type Power = {
  /** The battery level to warn at. */
  warn: number
  alarm: 'off' | 'armed' | 'ringing'
  off: Bedtime
  lid: boolean
  /** Null when this PC has no Wi-Fi. `trail` is in dBm, the newest last. */
  wifi: { on: boolean; trail: number[]; best: number } | null
  /** Null when this PC has no light sensor. */
  dark: { on: boolean; lux: number } | null
}
/** The ids of the ports on the left and on the right, from top to bottom. */
export type PortSides = [string[], string[]]

export const PINNABLE = [
  'music',
  'timer',
  'volume',
  'system',
  'repos',
  'clips',
  'awake',
  'mac',
  'battery',
  'alarm',
  'off',
  'wifi',
  'lid',
  'dark',
  'mixer',
  'top',
  'focus',
  'colour',
  'shot',
  'read',
  'socket',
  'spaces',
  ...HANDS,
  'shelf',
  'event',
  'away',
  'bluetooth',
  'alerts'
] as const
export type Pinnable = (typeof PINNABLE)[number]

/** 0 is Windows, 1 turns the panel into a Mac window, 2 covers the whole screen. */
export type Mac = 0 | 1 | 2

export type Why =
  'cache' | 'temp' | 'crash' | 'partial' | 'copy' | 'installed' | 'installer' | 'old' | 'project'

export type Card = {
  path: string
  name: string
  folder: boolean
  size: number
  why: Why
  effect?: string
}

export type Clean = {
  phase: 'idle' | 'scanning' | 'ready' | 'binning'
  files: number
  cards: Card[]
  /** One for each card already swiped, in order. */
  choices: ('bin' | 'keep')[]
  moved: { size: number; count: number; left: number } | null
}

export const WAYS = ['code', 'cursor', 'terminal', 'claude'] as const
export type Way = (typeof WAYS)[number]
export type Repo = { path: string; name: string; group: string }
export type RepoStatus = { branch: string; changed: number; ahead: number }
export type Repos = {
  list: Repo[]
  at: number
  /** What this PC has to open a repo with, and what was used last. */
  ways: Way[]
  way: Way | undefined
  /** By path, for the repos that have been looked at. */
  work: Record<string, RepoStatus>
}

export type Clip = { id: number; kind: 'text' | 'image' | 'files'; text: string }

export const MODES = ['Everyday', 'Study', 'Class', 'Away', 'Sleep'] as const
export type Mode = (typeof MODES)[number]

export type Picking = 'repos' | 'work' | 'clips' | 'apps' | 'deeds'
export type Keyed = 'repos' | 'clips' | 'focus' | Lens

/** Where the island is inside its own, larger window. */
export type IslandPlace = { at: number; glued: boolean; low: boolean }

export type State = {
  repos: Repos
  clips: { on: boolean; list: Clip[] }
  mode: Mode | null
  /** `turn` changes every time the picker opens. */
  picker: { what: Picking; turn: number }
  /** The shortcuts that no other program had taken. */
  keys: Record<Keyed, boolean>
  clean: Clean
  island: IslandPlace & { shown: boolean; timer: boolean }
  music: Music | null
  volume: Volume | null
  timer: Timer
  awake: Awake
  apps: App[]
  programs: string[]
  system: System
  ports: Ports | null
  portSides: PortSides
  power: Power
  desk: Desk
  hands: Hands
  around: Around
  mac: Mac
  /** A newer version that is downloaded and waiting. */
  update: string | null
  widgets: Record<Pinnable, boolean>
}

export type Tool =
  | 'music'
  | 'volume'
  | 'light'
  | 'timer'
  | 'awake'
  | 'system'
  | 'clean'
  | 'clips'
  | 'repos'
  | 'mode'
  | 'ports'
  | 'battery'
  | 'alarm'
  | 'off'
  | 'lid'
  | 'dark'
  | 'top'
  | 'focus'
  | 'socket'
  | 'spaces'
  | 'hands'
  | 'shelf'
  | 'event'
  | 'away'
  | 'bluetooth'
  | 'alerts'
  | 'mic'
  | Lens
  | 'mac'

export type Note = { tool: Tool; title: string; value: string; chime?: boolean; level?: number }

export type Action =
  | { do: 'music'; what: 'toggle' | 'next' | 'prev' }
  | { do: 'volume'; level: number; muted?: boolean }
  | { do: 'mute' }
  | { do: 'timer' }
  | { do: 'minutes'; minutes: number }
  | { do: 'awake' }
  | { do: 'awake-for'; minutes: number }
  | { do: 'awake-during'; app: string }
  | { do: 'system' }
  | { do: 'mac'; to: Mac }
  | { do: 'pin'; tool: Pinnable }
  | { do: 'window'; what: 'show' | 'hide' | 'minimise' }
  | { do: 'zoom' }
  | { do: 'island' }
  | { do: 'island-timer' }
  | { do: 'drag'; phase: 'start' | 'move' | 'end'; x: number; y: number }
  | { do: 'scan' }
  | { do: 'stop' }
  | { do: 'swipe'; path: string; to: 'bin' | 'keep' }
  | { do: 'undo' }
  | { do: 'empty' }
  | { do: 'reveal'; path: string }
  | { do: 'open-bin' }
  | { do: 'repo'; at: number }
  | { do: 'open-repo'; path: string; way: Way }
  | { do: 'clips' }
  | { do: 'copy'; id: number }
  | { do: 'forget' }
  | { do: 'pick'; what: Picking }
  | { do: 'close-picker' }
  | { do: 'mode'; mode: Mode }
  | { do: 'update' }
  | { do: 'app-volume'; name: string; level: number }
  | { do: 'top' }
  | { do: 'focus' }
  | { do: 'lens'; what: Lens }
  | { do: 'close-lens' }
  | { do: 'take-colour'; hex: string }
  | { do: 'take-box'; box: Box }
  | { do: 'copy-shot'; picture: string }
  | { do: 'close-shot' }
  | { do: 'find'; port: number }
  | { do: 'end' }
  | { do: 'save-space' | 'open-space' | 'drop-space'; at: number }
  | { do: 'hand'; tool: Hand }
  | { do: 'choose-deed'; slot: Slot }
  | { do: 'take-deed'; deed: string }
  | { do: 'add-code'; code: string; text: string }
  | { do: 'drop-code'; code: string }
  | { do: 'heard'; what: Heard }
  | { do: 'deaf' }
  | { do: 'shelve'; paths: string[] }
  | { do: 'drag-shelf' }
  | { do: 'clear-shelf' }
  | { do: 'calendar'; link: string | null }
  | { do: 'away' }
  | { do: 'look'; grey: string }
  | { do: 'blind' }
  | { do: 'alerts' }
  | { do: 'warn-at'; level: number }
  | { do: 'alarm' }
  | { do: 'off' }
  | { do: 'off-at'; hour: number; minute: number }
  | { do: 'wifi' }
  | { do: 'lid' }
  | { do: 'dark' }
  | { do: 'place-port'; id: string; side: 0 | 1; at: number }
  | { do: 'hit'; on: boolean }

export type View =
  | 'panel'
  | 'island'
  | 'picker'
  | 'wall'
  | 'menu'
  | 'dock'
  | 'lens'
  | 'shot-window'
  | 'wheel-window'
  | Pinnable

export type Api = {
  state: () => Promise<State>
  picture: (path: string) => Promise<string | null>
  paths: (files: File[]) => string[]
  seen: () => Promise<Seen | null>
  act: (action: Action) => void
  onState: (listener: (state: State) => void) => () => void
  onKey: (listener: (key: { down: boolean; big: boolean }) => void) => () => void
  onNote: (listener: (note: Note) => void) => () => void
}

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
export type System = { on: boolean; cpu: number; memory: number; disk: number }
export type Pinnable = 'music' | 'timer'

/** 0 is Windows, 1 turns the panel into a Mac window, 2 covers the whole screen. */
export type Mac = 0 | 1 | 2

export type Why =
  'cache' | 'temp' | 'crash' | 'partial' | 'copy' | 'installed' | 'installer' | 'old'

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
  status: RepoStatus | null
}

export type Clip = { id: number; image: boolean; text: string }

export const MODES = ['Everyday', 'Study', 'Class', 'Away', 'Sleep'] as const
export type Mode = (typeof MODES)[number]

export type Picking = 'repos' | 'clips'

/** Where the island is inside its own, larger window. */
export type IslandPlace = { at: number; glued: boolean; low: boolean }

export type State = {
  repos: Repos
  clips: { on: boolean; list: Clip[] }
  mode: Mode | null
  /** `turn` changes every time the picker opens. */
  picker: { what: Picking; turn: number }
  /** The shortcuts that no other program had taken. */
  keys: Record<Picking, boolean>
  clean: Clean
  island: IslandPlace & { shown: boolean; timer: boolean }
  music: Music | null
  volume: Volume | null
  timer: Timer
  awake: boolean
  system: System
  mac: Mac
  widgets: Record<Pinnable, boolean>
}

export type Tool =
  'music' | 'volume' | 'timer' | 'awake' | 'system' | 'clean' | 'clips' | 'repos' | 'mode' | 'mac'

export type Note = { tool: Tool; title: string; value: string; chime?: boolean }

export type Action =
  | { do: 'music'; what: 'toggle' | 'next' | 'prev' }
  | { do: 'volume'; level: number }
  | { do: 'mute' }
  | { do: 'timer' }
  | { do: 'minutes'; minutes: number }
  | { do: 'awake' }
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
  | { do: 'hit'; on: boolean }

export type View = 'panel' | 'island' | 'music' | 'timer' | 'picker' | 'wall' | 'menu' | 'dock'

export type Api = {
  state: () => Promise<State>
  picture: (path: string) => Promise<string | null>
  act: (action: Action) => void
  onState: (listener: (state: State) => void) => () => void
  onNote: (listener: (note: Note) => void) => () => void
}

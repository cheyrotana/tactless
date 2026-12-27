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

/** Where the island is inside its own, larger window. */
export type IslandPlace = { at: number; glued: boolean; low: boolean }

export type State = {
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

export type Tool = 'music' | 'volume' | 'timer' | 'awake' | 'system' | 'clean' | 'mac'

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
  | { do: 'hit'; on: boolean }

export type View = 'panel' | 'island' | 'music' | 'timer' | 'wall' | 'menu' | 'dock'

export type Api = {
  state: () => Promise<State>
  picture: (path: string) => Promise<string | null>
  act: (action: Action) => void
  onState: (listener: (state: State) => void) => () => void
  onNote: (listener: (note: Note) => void) => () => void
}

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

export type State = {
  music: Music | null
  volume: Volume | null
  timer: Timer
  awake: boolean
  system: System
  mac: Mac
  widgets: Record<Pinnable, boolean>
}

export type Tool = 'music' | 'volume' | 'timer' | 'awake' | 'system' | 'mac'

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
  | { do: 'hit'; on: boolean }

export type View = 'panel' | 'island' | 'music' | 'timer' | 'wall' | 'menu' | 'dock'

export type Api = {
  state: () => Promise<State>
  act: (action: Action) => void
  onState: (listener: (state: State) => void) => () => void
  onNote: (listener: (note: Note) => void) => () => void
}

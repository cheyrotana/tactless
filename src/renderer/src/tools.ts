import { span } from '../../shared/clock'
import { HANDS, type Hand } from '../../shared/hands'
import { listPorts } from '../../shared/ports'
import { percentOf } from '../../shared/power'
import type { Action, State, ToolId } from '../../shared/types'
import { bytes } from '../../shared/bytes'
import { unsaved } from '../../shared/unsaved'

export type Tool = {
  name: string
  color: 'pink' | 'orange' | 'sun' | 'blue' | 'purple' | 'mint' | 'coral'
  /** Other words people may search for. */
  words: string
  on: (state: State) => boolean
  /** A short number or word, or nothing. */
  value?: (state: State) => string
  /** What a press does. Without it, a press opens the tool. */
  press?: Action
  /** What a press says it does, for tools that do something once instead of turning on. */
  verb?: string
  /** Whether this PC can use it. */
  has?: (state: State) => boolean
  /** How to use it, when nothing on the screen shows that. */
  how?: string
}

const hand = (
  tool: Hand,
  name: string,
  color: Tool['color'],
  words: string,
  how: string
): Tool => ({
  name,
  color,
  words,
  how,
  on: (state) => state.hands.on[tool],
  press: { do: 'hand', tool }
})

const minutesTo = (at: number): number => Math.max(0, Math.ceil((at - Date.now()) / 60_000))
const two = (number: number): string => String(number).padStart(2, '0')
const laptop = (state: State): boolean => !!state.ports?.battery
const unsavedCount = ({ repos }: State): number =>
  repos.list.filter(({ path }) => unsaved(repos.work[path])).length

export const TOOLS: Record<ToolId, Tool> = {
  music: {
    name: 'Music',
    color: 'pink',
    words: 'song spotify play pause next',
    on: ({ music }) => music?.playing ?? false,
    press: { do: 'music', what: 'toggle' }
  },
  volume: {
    name: 'Volume',
    color: 'blue',
    words: 'sound louder quieter mute',
    on: ({ volume }) => !!volume && !volume.muted && volume.level > 0,
    value: ({ volume }) => (volume ? `${volume.level}%` : ''),
    press: { do: 'mute' },
    has: ({ volume }) => !!volume
  },
  light: {
    name: 'Brightness',
    color: 'sun',
    words: 'screen dim bright light',
    on: () => true,
    value: ({ hands }) => `${hands.brightness ?? 0}%`,
    has: ({ hands }) => hands.brightness !== null
  },
  awake: {
    name: 'Keep awake',
    color: 'purple',
    words: 'sleep stay on coffee',
    on: ({ awake }) => awake.on,
    value: ({ awake }) => awake.app ?? span(awake.left ?? awake.minutes),
    press: { do: 'awake' }
  },
  focus: {
    name: 'Focus',
    color: 'blue',
    words: 'hide other windows distraction',
    on: ({ desk }) => desk.hidden > 0,
    value: ({ desk }) => (desk.hidden ? String(desk.hidden) : ''),
    press: { do: 'focus' }
  },
  timer: {
    name: 'Timer',
    color: 'orange',
    words: 'clock countdown pomodoro',
    on: ({ timer }) => timer.running,
    value: ({ timer }) => `${Math.ceil(timer.left / 60)} min`,
    press: { do: 'timer' }
  },
  clips: {
    name: 'Clipboard',
    color: 'sun',
    words: 'copy paste history',
    on: ({ clips }) => clips.on,
    value: ({ clips }) => (clips.list.length ? String(clips.list.length) : '')
  },
  shot: {
    name: 'Screenshot',
    color: 'orange',
    words: 'capture snip picture pin screen',
    on: ({ desk }) => desk.shots > 0,
    value: ({ desk }) => (desk.shots ? String(desk.shots) : ''),
    press: { do: 'lens', what: 'shot' },
    verb: 'Pin a part of the screen'
  },
  away: {
    name: 'Lock when I leave',
    color: 'coral',
    words: 'camera face walk away',
    on: ({ around }) => around.away.on,
    press: { do: 'away' }
  },
  mode: {
    name: 'Mode',
    color: 'purple',
    words: 'everyday study class away sleep',
    on: ({ mode }) => !!mode,
    value: ({ mode }) => mode ?? ''
  },
  clean: {
    name: 'Clean up',
    color: 'pink',
    words: 'delete space storage junk bin files',
    on: ({ clean }) => clean.phase !== 'idle',
    value: ({ clean }) => (clean.moved ? bytes(clean.moved.size) : '')
  },
  read: {
    name: 'Copy text',
    color: 'mint',
    words: 'ocr picture words screen',
    on: ({ desk }) => desk.lens === 'read',
    press: { do: 'lens', what: 'read' },
    verb: 'Copy text from the screen'
  },
  colour: {
    name: 'Pick a colour',
    color: 'pink',
    words: 'color eyedropper hex screen',
    on: ({ desk }) => !!desk.colour,
    press: { do: 'lens', what: 'colour' },
    verb: 'Copy a colour from the screen'
  },
  island: {
    name: 'Island',
    color: 'mint',
    words: 'pill top of the screen',
    on: ({ island }) => island.shown,
    value: ({ island }) => (island.tools.length ? String(island.tools.length) : ''),
    press: { do: 'island' }
  },
  event: {
    name: 'Next event',
    color: 'purple',
    words: 'calendar class meeting schedule',
    on: ({ around }) => !!around.event,
    value: ({ around }) => (around.event ? span(minutesTo(around.event.at) || 1) : '')
  },
  battery: {
    name: 'Battery',
    color: 'mint',
    words: 'charge power left health',
    on: () => true,
    value: ({ ports }) => (ports?.battery ? `${percentOf(ports.battery)}%` : ''),
    has: laptop
  },
  system: {
    name: 'Computer',
    color: 'mint',
    words: 'system cpu memory ram gpu disk network slow',
    on: ({ system }) => system.on,
    value: ({ system }) => (system.on ? `${system.cpu}%` : ''),
    press: { do: 'system' }
  },
  mixer: {
    name: 'App volumes',
    color: 'orange',
    words: 'mixer program louder sound',
    on: ({ desk }) => desk.mixer.length > 0,
    value: ({ desk }) => (desk.mixer.length ? String(desk.mixer.length) : '')
  },
  repos: {
    name: 'Repos',
    color: 'blue',
    words: 'git projects code unsaved',
    on: ({ repos }) => repos.list.length > 0,
    value: (state) => (unsavedCount(state) ? String(unsavedCount(state)) : '')
  },
  shelf: {
    name: 'Shelf',
    color: 'sun',
    words: 'drop hold drag files',
    on: ({ around }) => around.shelf.length > 0,
    value: ({ around }) => (around.shelf.length ? String(around.shelf.length) : '')
  },
  spaces: {
    name: 'Workspaces',
    color: 'blue',
    words: 'layout arrange windows',
    on: ({ desk }) => desk.spaces.some((space) => space.length),
    value: ({ desk }) => String(desk.spaces.filter((space) => space.length).length || '')
  },
  top: {
    name: 'Keep on top',
    color: 'coral',
    words: 'pin window front',
    on: ({ desk }) => desk.front?.top ?? false,
    press: { do: 'top' }
  },
  off: {
    name: 'Turn off later',
    color: 'purple',
    words: 'shut down shutdown sleep',
    on: ({ power }) => power.off.on,
    value: ({ power }) => `${two(power.off.hour)}:${two(power.off.minute)}`,
    press: { do: 'off' }
  },
  lid: {
    name: 'Closed lid',
    color: 'mint',
    words: 'shut close laptop stay on',
    on: ({ power }) => power.lid,
    press: { do: 'lid' },
    has: laptop
  },
  alerts: {
    name: 'Alerts',
    color: 'mint',
    words: 'notify download finished microphone',
    on: ({ around }) => around.alerts,
    press: { do: 'alerts' }
  },
  bluetooth: {
    name: 'Earbuds',
    color: 'blue',
    words: 'bluetooth headphones battery',
    on: ({ around }) => around.bluetooth.length > 0,
    value: ({ around }) =>
      around.bluetooth.length ? `${Math.min(...around.bluetooth.map(({ level }) => level))}%` : ''
  },
  socket: {
    name: 'Port finder',
    color: 'mint',
    words: 'localhost 3000 server node stop',
    on: ({ desk }) => !!desk.port?.id
  },
  ports: {
    name: 'Plugged in',
    color: 'purple',
    words: 'ports usb monitor charger',
    on: ({ ports }) => !!ports && listPorts(ports).some((port) => port.on),
    value: ({ ports }) => String((ports && listPorts(ports).filter((port) => port.on).length) || '')
  },
  edge: hand('edge', 'Edges', 'mint', 'screen edge scroll', 'Scroll at the right or top edge'),
  codes: hand(
    'codes',
    'Short codes',
    'purple',
    'text snippet expand',
    'Type a code to get its text'
  )
}

export const ALL = Object.keys(TOOLS) as ToolId[]
export const usable = (state: State, tool: ToolId): boolean => TOOLS[tool].has?.(state) ?? true
export const isHand = (tool: ToolId): tool is Hand => (HANDS as readonly ToolId[]).includes(tool)

export function find(state: State, query: string): ToolId[] {
  const words = query.toLowerCase().trim().split(/\s+/)
  const rank = (tool: ToolId): number => {
    const name = TOOLS[tool].name.toLowerCase()
    if (!words.every((word) => `${name} ${TOOLS[tool].words}`.includes(word))) return 9
    return name.startsWith(words[0]) ? 0 : name.includes(words[0]) ? 1 : 2
  }
  return ALL.filter((tool) => usable(state, tool) && rank(tool) < 9).sort(
    (a, b) => rank(a) - rank(b)
  )
}

export const faceOf = (tool: ToolId): React.CSSProperties =>
  ({ '--c': `var(--color-${TOOLS[tool].color})` }) as React.CSSProperties

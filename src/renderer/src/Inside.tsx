import { useEffect, useState } from 'react'
import { span } from '../../shared/clock'
import { watts } from '../../shared/ports'
import { minutesLeft } from '../../shared/power'
import { MODES, ON_ISLAND, SPANS, type OnIsland, type ToolId } from '../../shared/types'
import { AlertsBlock, AwayBlock, BluetoothBlock, EventBlock, ShelfBlock } from './Around'
import { ClipFace } from './Clipboard'
import { Colour, Focus, Mixer, Read, Shots, Socket, Spaces, Top } from './Desk'
import { CodesBlock, EdgeBlock } from './Hands'
import Ports from './Ports'
import { Battery, Lid, Off } from './Power'
import Repos from './Repos'
import { Music, System, Timer, type BlockProps } from './blocks'
import { act } from './hooks'
import { AppIcon, BinIcon, SearchIcon, SwitchIcon, TickIcon } from './icons'
import { STEPS } from './steps'
import { faceOf, TOOLS, usable } from './tools'
import { ToolIcon } from './ToolIcon'

const share = (event: React.PointerEvent, upright: boolean): number => {
  const box = event.currentTarget.getBoundingClientRect()
  const part = upright
    ? (box.bottom - event.clientY) / box.height
    : (event.clientX - box.x) / box.width
  return Math.min(1, Math.max(0, part))
}

export function Bar(props: {
  label: string
  at: number
  max: number
  text?: string
  upright?: boolean
  dim?: boolean
  by?: number
  onSet: (value: number) => void
  children?: React.ReactNode
}): React.JSX.Element {
  const { label, at, max, text, upright = false, dim = false, by = 1, onSet, children } = props
  const [held, setHeld] = useState<number | null>(null)
  const now = held ?? at
  const pull = (event: React.PointerEvent): void => {
    const next = Math.round(share(event, upright) * max)
    setHeld(next)
    if (next !== now) onSet(next)
  }
  const face = (
    <>
      <b>{text ?? now}</b>
      {children}
    </>
  )
  return (
    <div
      className={`bar ${upright ? 'upright' : ''} ${held === null ? '' : 'held'}`}
      role="slider"
      tabIndex={0}
      aria-label={label}
      title={label}
      aria-orientation={upright ? 'vertical' : 'horizontal'}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={now}
      aria-valuetext={text}
      style={
        {
          '--at': `${(now / max) * 100}%`,
          ...(dim && { '--c': 'var(--muted)' })
        } as React.CSSProperties
      }
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        pull(event)
      }}
      onPointerMove={(event) => held !== null && pull(event)}
      onPointerUp={() => setHeld(null)}
      onPointerCancel={() => setHeld(null)}
      onKeyDown={(event) => {
        const step = STEPS[event.key]
        if (!step) return
        event.preventDefault()
        onSet(Math.min(max, Math.max(0, at + step * by)))
      }}
    >
      <span>{face}</span>
      <span className="over" aria-hidden="true">
        {face}
      </span>
    </div>
  )
}

export function VolumeBar({
  state,
  upright
}: BlockProps & { upright?: boolean }): React.JSX.Element {
  const { level, muted } = state.volume ?? { level: 0, muted: true }
  return (
    <div className="level" style={faceOf('volume')}>
      <Bar
        label="Volume"
        at={muted ? 0 : level}
        max={100}
        by={2}
        upright={upright}
        onSet={(next) => act({ do: 'volume', level: next })}
      />
      <button
        type="button"
        aria-label={muted ? 'Unmute' : 'Mute'}
        title={muted ? 'Unmute' : 'Mute'}
        className={!muted && level > 18 ? 'covered' : ''}
        onClick={() => act({ do: 'mute' })}
      >
        <ToolIcon tool="volume" />
      </button>
    </div>
  )
}

export function LightBar({
  state,
  upright
}: BlockProps & { upright?: boolean }): React.JSX.Element {
  return (
    <div className="level" style={faceOf('light')}>
      <Bar
        label="Brightness"
        at={state.hands.brightness ?? 0}
        max={100}
        by={5}
        upright={upright}
        onSet={(level) => act({ do: 'light', level })}
      >
        <ToolIcon tool="light" />
      </Bar>
    </div>
  )
}

const LONGEST = [...SPANS.slice(1), 0]

function AwakeInside({ state }: BlockProps): React.JSX.Element {
  const { on, minutes, app } = state.awake
  return (
    <>
      <Bar
        label="How long"
        dim={!on}
        upright
        at={LONGEST.indexOf(minutes) + 1}
        max={LONGEST.length}
        text={minutes ? span(minutes) : 'No limit'}
        onSet={(at) => act({ do: 'awake-for', minutes: LONGEST[Math.max(0, at - 1)] })}
      />
      <div className="round-keys">
        <button
          type="button"
          aria-label="Until an app closes"
          title="Until an app closes"
          aria-pressed={!!app}
          onClick={() => act({ do: 'pick', what: 'apps' })}
        >
          {AppIcon}
        </button>
      </div>
    </>
  )
}

const MOST_CLIPS = 30

function ClipsInside({ state }: BlockProps): React.JSX.Element {
  const { on, list } = state.clips
  return (
    <>
      <div className="rows clips">
        {list.slice(0, MOST_CLIPS).map((clip) => (
          <button
            key={clip.id}
            type="button"
            title="Copy again"
            onClick={() => act({ do: 'copy', id: clip.id })}
          >
            <ClipFace clip={clip} />
          </button>
        ))}
      </div>
      <div className="round-keys">
        <button
          type="button"
          aria-label="Search the clipboard"
          title={state.keys.clips ? 'Search the clipboard (Ctrl+Alt+V)' : 'Search the clipboard'}
          disabled={!list.length}
          onClick={() => act({ do: 'pick', what: 'clips' })}
        >
          {SearchIcon}
        </button>
        <button
          type="button"
          aria-label="Forget everything"
          title="Forget everything"
          disabled={!list.length}
          onClick={() => act({ do: 'forget' })}
        >
          {BinIcon}
        </button>
        <button
          type="button"
          aria-label="Remember what I copy"
          title={on ? 'Stop remembering' : 'Remember what I copy'}
          aria-pressed={on}
          onClick={() => act({ do: 'clips' })}
        >
          {SwitchIcon}
        </button>
      </div>
    </>
  )
}

function FocusInside({ state }: BlockProps): React.JSX.Element {
  const { open, keep } = state.desk
  const kept = (name: string): boolean => keep.some((app) => app.name === name)
  const closed = keep.filter(({ name }) => !open.some((app) => app.name === name))
  const apps = [...open, ...closed].sort((a, b) => a.title.localeCompare(b.title))
  useEffect(() => {
    act({ do: 'windows' })
    const again = setInterval(() => act({ do: 'windows' }), 1500)
    return () => clearInterval(again)
  }, [])
  return (
    <>
      <Focus state={state} />
      <div className="rows keeps" role="group" aria-label="Apps that stay open">
        {apps.map(({ name, title }) => (
          <button
            key={name}
            type="button"
            aria-label={`Keep ${title} open`}
            title={kept(name) ? `Hide ${title} too` : `Keep ${title} open`}
            aria-pressed={kept(name)}
            onClick={() => act({ do: 'keep-app', app: name })}
          >
            <span>{title}</span>
            {kept(name) && TickIcon}
          </button>
        ))}
      </div>
    </>
  )
}

function BatteryInside({ state }: BlockProps): React.JSX.Element {
  const battery = state.ports?.battery
  if (!battery) return <></>
  const { charging, plugged, rate, full, designed } = battery
  const minutes = minutesLeft(battery)
  const rows: [string, string][] = [
    [charging ? 'Until full' : 'Time left', minutes === null ? '–' : span(minutes)],
    [plugged ? 'Going in' : 'Going out', rate === null ? '–' : watts(rate)],
    ['Health', designed ? `${Math.min(100, Math.round((full / designed) * 100))}%` : '–']
  ]
  return (
    <>
      <Battery state={state} />
      <div className="rows">
        {rows.map(([name, value]) => (
          <p key={name}>
            {name}
            <span>{value}</span>
          </p>
        ))}
      </div>
    </>
  )
}

const MODE_COLORS = ['sun', 'purple', 'orange', 'coral', 'blue']

function ModeInside({ state }: BlockProps): React.JSX.Element {
  return (
    <div className="modes" role="group" aria-label="Modes">
      {MODES.map((mode, i) => (
        <button
          key={mode}
          type="button"
          aria-pressed={state.mode === mode}
          style={{ '--c': `var(--color-${MODE_COLORS[i]})` } as React.CSSProperties}
          onClick={() => act({ do: 'mode', mode })}
        >
          {mode}
        </button>
      ))}
    </div>
  )
}

function IslandInside({ state }: BlockProps): React.JSX.Element {
  const { tools } = state.island
  return (
    <div className="tiles picks" role="group" aria-label="On the island">
      {ON_ISLAND.filter((tool) => usable(state, tool)).map((tool: OnIsland) => {
        const on = tools.includes(tool)
        return (
          <div key={tool} className={`tile ${on ? 'on' : ''}`} style={faceOf(tool)}>
            <button
              type="button"
              aria-label={`${TOOLS[tool].name} on the island`}
              title={on ? 'Take off the island' : 'Put on the island'}
              aria-pressed={on}
              onClick={() => act({ do: 'island-tool', tool })}
            >
              <ToolIcon tool={tool} />
              <b>{TOOLS[tool].name}</b>
            </button>
          </div>
        )
      })}
    </div>
  )
}

const INSIDE: Partial<Record<ToolId, (props: BlockProps) => React.JSX.Element>> = {
  music: Music,
  timer: Timer,
  awake: AwakeInside,
  clips: ClipsInside,
  battery: BatteryInside,
  mode: ModeInside,
  island: IslandInside,
  system: System,
  mixer: Mixer,
  focus: FocusInside,
  top: Top,
  colour: Colour,
  shot: Shots,
  read: Read,
  lid: Lid,
  away: AwayBlock,
  alerts: AlertsBlock,
  spaces: Spaces,
  socket: Socket,
  repos: Repos,
  shelf: ShelfBlock,
  event: EventBlock,
  bluetooth: BluetoothBlock,
  ports: Ports,
  off: Off,
  edge: EdgeBlock,
  codes: CodesBlock
}

export default function Inside({ state, tool }: BlockProps & { tool: ToolId }): React.JSX.Element {
  if (tool === 'volume') return <VolumeBar state={state} upright />
  if (tool === 'light') return <LightBar state={state} upright />
  const Block = INSIDE[tool]
  return Block ? <Block state={state} /> : <></>
}

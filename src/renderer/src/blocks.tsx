import { useRef, useState } from 'react'
import { clock } from '../../shared/clock'
import type { Pinnable, State } from '../../shared/types'
import { act } from './hooks'
import {
  DesktopIcon,
  IslandIcon,
  MutedIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PrevIcon,
  SpeakerIcon
} from './icons'

type BlockProps = { state: State }

const STEPS: Record<string, number> = {
  ArrowUp: 1,
  ArrowRight: 1,
  ArrowDown: -1,
  ArrowLeft: -1,
  PageUp: 5,
  PageDown: -5
}

function Pin({ tool, on }: { tool: Pinnable; on: boolean }): React.JSX.Element {
  const label = on ? 'Take off the desktop' : 'Put on the desktop'
  return (
    <button
      type="button"
      className="pin"
      aria-label={label}
      title={label}
      aria-pressed={on}
      onClick={() => act({ do: 'pin', tool })}
    >
      {DesktopIcon}
    </button>
  )
}

export function Music({ state }: BlockProps): React.JSX.Element {
  const { music } = state
  const playing = music?.playing ?? false
  const label = playing ? 'Pause' : 'Play'
  return (
    <section data-drag className={`m music ${playing ? 'on' : ''}`} aria-label="Music">
      <div className="rec">{music?.art && <img src={music.art} alt="" />}</div>
      <div
        className="arm"
        style={{ rotate: playing ? `${6 + (music?.progress ?? 0) * 0.16}deg` : '-9deg' }}
      />
      <div className="song">
        <h2>{music?.title || 'Music'}</h2>
        <p>{music?.artist}</p>
      </div>
      <div className="keys">
        <button
          type="button"
          className="big"
          aria-label={label}
          title={label}
          disabled={!music}
          onClick={() => act({ do: 'music', what: 'toggle' })}
        >
          {playing ? PauseIcon : PlayIcon}
        </button>
        <button
          type="button"
          aria-label="Previous"
          title="Previous"
          disabled={!music?.canPrev}
          onClick={() => act({ do: 'music', what: 'prev' })}
        >
          {PrevIcon}
        </button>
        <button
          type="button"
          aria-label="Next"
          title="Next"
          disabled={!music?.canNext}
          onClick={() => act({ do: 'music', what: 'next' })}
        >
          {NextIcon}
        </button>
      </div>
      <Pin tool="music" on={state.widgets.music} />
    </section>
  )
}

const DRAG_FROM = 5

export function Timer({ state }: BlockProps): React.JSX.Element {
  const { timer } = state
  const [turned, setTurned] = useState<number | null>(null)
  const from = useRef<{ x: number; y: number } | null>(null)
  const minutes = turned ?? timer.left / 60
  const text = turned === null ? clock(timer) : String(turned)

  const minutesAt = (event: React.PointerEvent): number => {
    const box = event.currentTarget.getBoundingClientRect()
    const angle = Math.atan2(
      event.clientX - box.x - box.width / 2,
      box.y + box.height / 2 - event.clientY
    )
    return Math.round((((angle * 180) / Math.PI + 360) % 360) / 6) || 60
  }

  return (
    <section data-drag className={`m timer ${timer.running ? 'on' : ''}`} aria-label="Timer">
      <div
        className={`dial ${turned === null ? '' : 'held'}`}
        role="slider"
        tabIndex={0}
        aria-label="Timer"
        title="Timer"
        aria-valuemin={1}
        aria-valuemax={60}
        aria-valuenow={Math.ceil(minutes)}
        aria-valuetext={timer.running ? `${clock(timer)} left` : `${Math.ceil(minutes)} minutes`}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          from.current = { x: event.clientX, y: event.clientY }
        }}
        onPointerMove={(event) => {
          if (!from.current) return
          const far = Math.hypot(event.clientX - from.current.x, event.clientY - from.current.y)
          if (turned !== null || far > DRAG_FROM) setTurned(minutesAt(event))
        }}
        onPointerUp={() => {
          if (!from.current) return
          from.current = null
          if (turned !== null) act({ do: 'minutes', minutes: turned })
          act({ do: 'timer' })
          setTurned(null)
        }}
        onPointerCancel={() => {
          from.current = null
          setTurned(null)
        }}
        onKeyDown={(event) => {
          const step = STEPS[event.key]
          if (step) act({ do: 'minutes', minutes: Math.ceil(minutes) + step })
          else if (event.key === ' ' || event.key === 'Enter') act({ do: 'timer' })
          else return
          event.preventDefault()
        }}
      >
        <div className="hand" style={{ rotate: `${minutes * 6}deg` }} />
        <b className={text.length > 2 ? 'long' : ''}>{text}</b>
      </div>
      <button
        type="button"
        className="pin left"
        aria-label="Timer on the island"
        title={state.island.timer ? 'Take off the island' : 'Put on the island'}
        aria-pressed={state.island.timer}
        onClick={() => act({ do: 'island-timer' })}
      >
        {IslandIcon}
      </button>
      <Pin tool="timer" on={state.widgets.timer} />
    </section>
  )
}

export function Volume({ state }: BlockProps): React.JSX.Element {
  const volume = state.volume ?? { level: 0, muted: true }
  const [held, setHeld] = useState<number | null>(null)
  const level = held ?? volume.level
  const on = level > 0 && (held !== null || !volume.muted)

  const pull = (event: React.PointerEvent<HTMLDivElement>): void => {
    const rail = event.currentTarget.firstElementChild!.getBoundingClientRect()
    const share = (rail.bottom - event.clientY) / rail.height
    const next = Math.round(Math.min(1, Math.max(0, share)) * 100)
    setHeld(next)
    if (next !== level || volume.muted) act({ do: 'volume', level: next })
  }

  return (
    <section className={`m volume ${on ? 'on' : ''}`} aria-label="Volume">
      <div
        className={`slider ${held === null ? '' : 'held'}`}
        role="slider"
        tabIndex={0}
        aria-label="Volume"
        title="Volume"
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={level}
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
          act({ do: 'volume', level: level + step * 2 })
        }}
      >
        <div className="rail">
          <div className="cap" style={{ bottom: `${level}%` }} />
        </div>
      </div>
      <button
        type="button"
        className="mute"
        aria-label={volume.muted ? 'Unmute' : 'Mute'}
        title={volume.muted ? 'Unmute' : 'Mute'}
        onClick={() => act({ do: 'mute' })}
      >
        {volume.muted ? MutedIcon : SpeakerIcon}
      </button>
    </section>
  )
}

export function Awake({ state }: BlockProps): React.JSX.Element {
  return (
    <button
      type="button"
      className={`m awake ${state.awake ? 'on' : ''}`}
      aria-label="Keep awake"
      title="Keep awake"
      aria-pressed={state.awake}
      onClick={() => act({ do: 'awake' })}
    >
      <span className="switch" />
    </button>
  )
}

export function System({ state }: BlockProps): React.JSX.Element {
  const { on, cpu, memory, disk } = state.system
  const bars = [
    ['CPU', cpu],
    ['RAM', memory],
    ['Disk', disk]
  ] as const
  return (
    <button
      type="button"
      className={`m system ${on ? 'on' : ''}`}
      aria-label="System"
      title="System"
      aria-pressed={on}
      onClick={() => act({ do: 'system' })}
    >
      <h2>System</h2>
      <span className="bars">
        {bars.map(([name, share]) => (
          <span key={name}>
            <b>{name}</b>
            <i>
              <u style={{ width: on ? `${share}%` : 0 }} />
            </i>
            <b>{on ? `${share}%` : ''}</b>
          </span>
        ))}
      </span>
    </button>
  )
}

export function RedButton({ state }: BlockProps): React.JSX.Element {
  return (
    <button
      type="button"
      className="m red"
      aria-label="Do not press"
      title="Do not press"
      onClick={() => act({ do: 'mac', to: state.mac === 0 ? 1 : state.mac === 1 ? 2 : 0 })}
    >
      <span />
    </button>
  )
}

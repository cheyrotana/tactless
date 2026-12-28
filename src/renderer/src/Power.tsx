import { useState } from 'react'
import { span } from '../../shared/clock'
import { minutesLeft, percentOf, strength } from '../../shared/power'
import type { State } from '../../shared/types'
import { Pin, type BlockProps } from './blocks'
import { act } from './hooks'
import { MoonIcon, SunIcon } from './icons'
import { STEPS } from './steps'

export function Battery({ state }: BlockProps): React.JSX.Element {
  const battery = state.ports?.battery
  const { warn } = state.power
  const share = battery ? percentOf(battery) : 0
  const minutes = battery ? minutesLeft(battery) : null
  const [held, setHeld] = useState<number | null>(null)
  const level = held ?? warn
  const pull = (event: React.PointerEvent<HTMLDivElement>): number => {
    const box = event.currentTarget.getBoundingClientRect()
    return Math.min(50, Math.max(5, Math.round(((event.clientX - box.x) / box.width) * 20) * 5))
  }
  const set = (next: number): void => act({ do: 'warn-at', level: Math.min(50, Math.max(5, next)) })
  return (
    <section
      data-drag
      className={`m battery on ${battery && !battery.plugged && share <= warn ? 'low' : ''}`}
      aria-label="Battery"
    >
      <h2>{share}%</h2>
      <p>{minutes === null ? '' : span(minutes)}</p>
      <div
        className="cell"
        role="slider"
        tabIndex={0}
        aria-label="Warn me at"
        title={`Warn me at ${level}%`}
        aria-valuemin={5}
        aria-valuemax={50}
        aria-valuenow={level}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          setHeld(pull(event))
        }}
        onPointerMove={(event) => held !== null && setHeld(pull(event))}
        onPointerUp={() => {
          if (held !== null) set(held)
          setHeld(null)
        }}
        onPointerCancel={() => setHeld(null)}
        onKeyDown={(event) => {
          const step = STEPS[event.key]
          if (!step) return
          event.preventDefault()
          set(warn + Math.sign(step) * 5)
        }}
      >
        <i style={{ width: `${share}%` }} />
        <u style={{ left: `${level}%` }} />
      </div>
      <Pin tool="battery" state={state} />
    </section>
  )
}

export function Alarm({ state }: BlockProps): React.JSX.Element {
  const { alarm } = state.power
  const plugged = state.ports?.battery?.plugged ?? false
  const [open, setOpen] = useState(false)
  const on = alarm !== 'off'
  const lifted = open || on
  const label = !lifted ? 'Open the cover' : on ? 'Turn the alarm off' : 'Turn the alarm on'
  return (
    <section className={`m alarm ${on ? 'on' : ''} ${alarm}`} aria-label="Theft alarm">
      <button
        type="button"
        data-drag
        className="all"
        aria-label={label}
        title={!plugged && lifted && !on ? 'Plug in the charger first' : label}
        aria-pressed={on}
        disabled={lifted && !on && !plugged}
        onClick={() => {
          if (!lifted) return setOpen(true)
          act({ do: 'alarm' })
          setOpen(false)
        }}
        onBlur={() => setOpen(false)}
      >
        <span className="lever" />
        <span className={`cover ${lifted ? 'up' : ''}`} />
      </button>
      <Pin tool="alarm" state={state} />
    </section>
  )
}

function Wheel(props: {
  label: string
  value: number
  max: number
  by: number
  onTurn: (value: number) => void
}): React.JSX.Element {
  const { label, value, max, by, onTurn } = props
  const two = (number: number): string => String((number + max) % max).padStart(2, '0')
  return (
    <div
      className="wheel"
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      title={label}
      aria-valuemin={0}
      aria-valuemax={max - 1}
      aria-valuenow={value}
      onWheel={(event) => onTurn(value - Math.sign(event.deltaY) * by)}
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect()
        onTurn(value + (event.clientY < box.y + box.height / 2 ? -by : by))
      }}
      onKeyDown={(event) => {
        const step = STEPS[event.key]
        if (!step) return
        event.preventDefault()
        onTurn(value + Math.sign(step) * by)
      }}
    >
      <small>{two(value - by)}</small>
      <b>{two(value)}</b>
      <small>{two(value + by)}</small>
    </div>
  )
}

export function Off({ state }: BlockProps): React.JSX.Element {
  const { hour, minute, on } = state.power.off
  const set = (h: number, m: number): void => act({ do: 'off-at', hour: h, minute: m })
  return (
    <section data-drag className={`m off ${on ? 'on' : ''}`} aria-label="Turn off the PC">
      <Wheel label="Hour" value={hour} max={24} by={1} onTurn={(next) => set(next, minute)} />
      <Wheel label="Minute" value={minute} max={60} by={5} onTurn={(next) => set(hour, next)} />
      <button
        type="button"
        className="flip"
        aria-label="Turn off the PC at this time"
        title="Turn off the PC at this time"
        aria-pressed={on}
        onClick={() => act({ do: 'off' })}
      >
        <span className="switch" />
      </button>
      <Pin tool="off" state={state} />
    </section>
  )
}

const TRAIL = 32

export function Wifi({ state }: BlockProps): React.JSX.Element {
  const { on, trail, best } = state.power.wifi ?? { on: false, trail: [], best: 0 }
  const now = trail.at(-1)
  const share = now === undefined ? 0 : strength(now)
  return (
    <section className={`m wifi ${on ? 'on' : ''}`} aria-label="Wi-Fi walk">
      <button
        type="button"
        data-drag
        className="all"
        aria-label="Wi-Fi walk"
        title="Measure the Wi-Fi while you walk"
        aria-pressed={on}
        onClick={() => act({ do: 'wifi' })}
      >
        <h2>{on && now !== undefined ? `${share}%` : 'Wi-Fi'}</h2>
        <span className="walk">
          {Array.from({ length: TRAIL }, (_, i) => {
            const dbm = on ? trail.at(i - TRAIL) : undefined
            const height = dbm === undefined || i - TRAIL < -trail.length ? 0 : strength(dbm)
            return (
              <i
                key={i}
                className={height > 0 && height === best ? 'best' : ''}
                style={{ height: `${Math.max(4, height)}%` }}
              />
            )
          })}
        </span>
      </button>
      <Pin tool="wifi" state={state} />
    </section>
  )
}

export function Lid({ state }: BlockProps): React.JSX.Element {
  const on = state.power.lid
  return (
    <section className={`m lid ${on ? 'on' : ''}`} aria-label="Closed lid">
      <button
        type="button"
        data-drag
        className="all"
        aria-label="Stay on with the lid shut"
        title="Stay on with the lid shut, while plugged in"
        aria-pressed={on}
        onClick={() => act({ do: 'lid' })}
      >
        <span className="flap" />
        <span className="base" />
      </button>
      <Pin tool="lid" state={state} />
    </section>
  )
}

export function Dark({ state }: BlockProps): React.JSX.Element {
  const { on, lux } = state.power.dark ?? { on: false, lux: 0 }
  return (
    <section className={`m dark ${on ? 'on' : ''}`} aria-label="Auto dark mode">
      <button
        type="button"
        data-drag
        className="all"
        aria-label="Go dark with the room"
        title="Go dark with the room"
        aria-pressed={on}
        onClick={() => act({ do: 'dark' })}
      >
        {lux < 40 ? MoonIcon : SunIcon}
        <b>{on ? `${lux} lux` : ''}</b>
      </button>
      <Pin tool="dark" state={state} />
    </section>
  )
}

export default function Power({ state }: { state: State }): React.JSX.Element {
  const laptop = !!state.ports?.battery
  return (
    <main className="tools-board">
      {laptop && <Battery state={state} />}
      {laptop && <Alarm state={state} />}
      <Off state={state} />
      {state.power.wifi && <Wifi state={state} />}
      {laptop && <Lid state={state} />}
      {state.power.dark && <Dark state={state} />}
    </main>
  )
}

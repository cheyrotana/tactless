import { useState } from 'react'
import { span } from '../../shared/clock'
import { minutesLeft, percentOf } from '../../shared/power'
import { Pin, type BlockProps } from './blocks'
import { act } from './hooks'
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

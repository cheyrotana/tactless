import { useState } from 'react'
import type { Lens, State } from '../../shared/types'
import { Pin, type BlockProps } from './blocks'
import { act } from './hooks'
import { CameraIcon, CloseIcon, DropIcon, PlugIcon, PushpinIcon, TextIcon } from './icons'
import { STEPS } from './steps'

function Fader({ name, level, playing }: State['desk']['mixer'][number]): React.JSX.Element {
  const [held, setHeld] = useState<number | null>(null)
  const now = held ?? level
  const pull = (event: React.PointerEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect()
    const share = (box.bottom - 14 - event.clientY) / (box.height - 28)
    const next = Math.round(Math.min(1, Math.max(0, share)) * 100)
    setHeld(next)
    if (next !== now) act({ do: 'app-volume', name, level: next })
  }
  return (
    <div className={`fader ${playing ? 'playing' : ''}`}>
      <div
        role="slider"
        tabIndex={0}
        aria-label={name}
        title={name}
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={now}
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
          const next = Math.min(100, Math.max(0, now + Math.sign(step) * 5))
          act({ do: 'app-volume', name, level: next })
        }}
      >
        <i style={{ height: `${now}%` }} />
      </div>
      <small>{name}</small>
    </div>
  )
}

const MOST_FADERS = 6

export function Mixer({ state }: BlockProps): React.JSX.Element {
  const apps = state.desk.mixer.map((app) => (app.muted ? { ...app, level: 0 } : app))
  const shown = [...apps].sort((a, b) => Number(b.playing) - Number(a.playing))
  return (
    <section data-drag className={`m mixer ${apps.length ? 'on' : ''}`} aria-label="App volumes">
      {apps.length ? (
        shown.slice(0, MOST_FADERS).map((app) => <Fader key={app.name} {...app} />)
      ) : (
        <h2>Mixer</h2>
      )}
      <Pin tool="mixer" state={state} />
    </section>
  )
}

export function Top({ state }: BlockProps): React.JSX.Element {
  const { front, raised } = state.desk
  const label = !front
    ? 'No window'
    : front.top
      ? `Let ${front.app} go`
      : `Keep ${front.app} on top`
  return (
    <section
      className={`m ontop ${front?.top ? 'on' : ''}`}
      style={{ '--count': raised } as React.CSSProperties}
      aria-label="Keep on top"
    >
      <button
        type="button"
        data-drag
        className="all"
        aria-label={label}
        title={label}
        aria-pressed={front?.top ?? false}
        disabled={!front}
        onClick={() => act({ do: 'top' })}
      >
        {PushpinIcon}
        <b>{front?.app}</b>
      </button>
      <Pin tool="top" state={state} />
    </section>
  )
}

export function Focus({ state }: BlockProps): React.JSX.Element {
  const { front, hidden } = state.desk
  const on = hidden > 0
  const label = on ? 'Bring the other windows back' : `Hide everything but ${front?.app ?? 'this'}`
  return (
    <section className={`m focus ${on ? 'on' : ''}`} aria-label="Focus">
      <button
        type="button"
        data-drag
        className="all"
        aria-label={label}
        title={state.keys.focus ? `${label} (Ctrl+Alt+F)` : label}
        aria-pressed={on}
        disabled={!on && !front}
        onClick={() => act({ do: 'focus' })}
      >
        <span className="stack">
          <i />
          <i />
          <i />
        </span>
        <b>{on ? `${hidden} hidden` : front?.app}</b>
      </button>
      <Pin tool="focus" state={state} />
    </section>
  )
}

const LENSES: Record<Lens, { label: string; keys: string; icon: React.ReactNode }> = {
  colour: { label: 'Copy a colour from the screen', keys: 'Ctrl+Alt+C', icon: DropIcon },
  shot: { label: 'Pin a part of the screen', keys: 'Ctrl+Alt+S', icon: CameraIcon },
  read: { label: 'Copy text from the screen', keys: 'Ctrl+Alt+T', icon: TextIcon }
}

function LensBlock(props: {
  state: State
  what: Lens
  on: boolean
  value: string
  colour?: string
}): React.JSX.Element {
  const { state, what, on, value, colour } = props
  const { label, keys, icon } = LENSES[what]
  return (
    <section
      className={`m ${what} ${on ? 'on' : ''}`}
      style={colour ? ({ '--c': colour } as React.CSSProperties) : undefined}
      aria-label={label}
    >
      <button
        type="button"
        data-drag
        className="all"
        aria-label={label}
        title={state.keys[what] ? `${label} (${keys})` : label}
        onClick={() => act({ do: 'lens', what })}
      >
        {icon}
        <b>{value}</b>
      </button>
      <Pin tool={what} state={state} />
    </section>
  )
}

export const Colour = ({ state }: BlockProps): React.JSX.Element => {
  const { colour } = state.desk
  return (
    <LensBlock
      state={state}
      what="colour"
      on={!!colour}
      value={colour ?? ''}
      {...(colour && { colour })}
    />
  )
}

export const Shots = ({ state }: BlockProps): React.JSX.Element => {
  const { shots } = state.desk
  return <LensBlock state={state} what="shot" on={shots > 0} value={shots ? String(shots) : ''} />
}

export const Read = ({ state }: BlockProps): React.JSX.Element => (
  <LensBlock state={state} what="read" on={state.desk.lens === 'read'} value="" />
)

export function Socket({ state }: BlockProps): React.JSX.Element {
  const { port } = state.desk
  const [text, setText] = useState(port ? String(port.number) : '')
  const used = !!port?.id && String(port.number) === text
  return (
    <section data-drag className={`m socket ${used ? 'on' : ''}`} aria-label="Port finder">
      <input
        value={text}
        inputMode="numeric"
        maxLength={5}
        placeholder="3000"
        aria-label="Port number"
        title="Port number"
        onChange={(event) => {
          const next = event.target.value.replace(/\D/g, '')
          setText(next)
          if (Number(next) > 0 && Number(next) < 65536) act({ do: 'find', port: Number(next) })
        }}
      />
      <b>{used ? port.name : ''}</b>
      <button
        type="button"
        aria-label={used ? `Stop ${port.name}` : 'Nothing is using it'}
        title={used ? `Stop ${port.name}` : 'Nothing is using it'}
        disabled={!used}
        onClick={() => act({ do: 'end' })}
      >
        {PlugIcon}
      </button>
      <Pin tool="socket" state={state} />
    </section>
  )
}

export function Spaces({ state }: BlockProps): React.JSX.Element {
  const { spaces } = state.desk
  return (
    <section
      data-drag
      className={`m spaces ${spaces.some((space) => space.length) ? 'on' : ''}`}
      aria-label="Workspaces"
    >
      {spaces.map((names, at) => (
        <div key={at} className={names.length ? 'full' : ''}>
          <button
            type="button"
            aria-label={names.length ? `Open ${names.join(', ')}` : 'Save the open windows here'}
            title={names.length ? `Open ${names.join(', ')}` : 'Save the open windows here'}
            onClick={() => act({ do: names.length ? 'open-space' : 'save-space', at })}
          >
            {names.length ? names.join(', ') : '+'}
          </button>
          {names.length > 0 && (
            <button
              type="button"
              className="drop"
              aria-label={`Forget workspace ${at + 1}`}
              title="Forget"
              onClick={() => act({ do: 'drop-space', at })}
            >
              {CloseIcon}
            </button>
          )}
        </div>
      ))}
      <Pin tool="spaces" state={state} />
    </section>
  )
}

export default function Desk({ state }: { state: State }): React.JSX.Element {
  return (
    <main className="tools-board desk">
      <Mixer state={state} />
      <Spaces state={state} />
      <Top state={state} />
      <Focus state={state} />
      <Socket state={state} />
      <Colour state={state} />
      <Shots state={state} />
      <Read state={state} />
    </main>
  )
}

import { useEffect, useState } from 'react'
import { deedName, FLICKS, SHAPES, type Hand, type Slot } from '../../shared/hands'
import type { State } from '../../shared/types'
import { Pin, type BlockProps } from './blocks'
import { act } from './hooks'
import { CloseIcon, SwitchIcon, TickIcon } from './icons'

function Block(props: {
  state: State
  tool: Hand
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  const { state, tool, label, children } = props
  const on = state.hands.on[tool]
  return (
    <section data-drag className={`m hand-${tool} ${on ? 'on' : ''}`} aria-label={label}>
      {children}
      <button
        type="button"
        className="pin left"
        aria-label={label}
        title={label}
        aria-pressed={on}
        onClick={() => act({ do: 'hand', tool })}
      >
        {SwitchIcon}
      </button>
      <Pin tool={tool} state={state} />
    </section>
  )
}

function SlotKey(props: {
  state: State
  slot: Slot
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  const { state, slot, children, className = '' } = props
  const does = deedName(state.hands.slots[slot])
  return (
    <button
      type="button"
      className={`slot ${className}`}
      aria-label={`${slot}: ${does}`}
      title={does}
      onClick={() => act({ do: 'choose-deed', slot })}
    >
      {children}
    </button>
  )
}

export function PadBlock({ state }: BlockProps): React.JSX.Element {
  const { volume, hands } = state
  return (
    <Block state={state} tool="pad" label="Hold Right Alt and slide">
      <div className="touch">
        <i style={{ height: `${volume?.level ?? 0}%` }} />
        <i style={{ height: `${hands.brightness ?? 50}%` }} />
      </div>
    </Block>
  )
}

export function ShapesBlock({ state }: BlockProps): React.JSX.Element {
  return (
    <Block state={state} tool="shapes" label="Hold Right Ctrl and draw">
      <div className="letters">
        {SHAPES.map((shape) => (
          <SlotKey key={shape} state={state} slot={shape}>
            <b>{shape}</b>
            <small>{deedName(state.hands.slots[shape])}</small>
          </SlotKey>
        ))}
      </div>
    </Block>
  )
}

const DIGITS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.', '↵']

export function NumpadBlock({ state }: BlockProps): React.JSX.Element {
  return (
    <Block state={state} tool="numpad" label="Touchpad numpad, until Escape">
      <div className="digits" aria-hidden="true">
        {DIGITS.map((digit) => (
          <i key={digit}>
            <b>{digit}</b>
          </i>
        ))}
      </div>
    </Block>
  )
}

export function WheelBlock({ state }: BlockProps): React.JSX.Element {
  return (
    <Block state={state} tool="wheel" label="Hold a side button and flick">
      <div className="rose">
        {FLICKS.map((flick) => (
          <SlotKey key={flick} state={state} slot={flick} className={flick}>
            <small>{deedName(state.hands.slots[flick])}</small>
          </SlotKey>
        ))}
      </div>
    </Block>
  )
}

export function EdgeBlock({ state }: BlockProps): React.JSX.Element {
  return (
    <Block state={state} tool="edge" label="Scroll at the right or top edge">
      <div className="screen-edge" aria-hidden="true">
        <i />
        <i />
      </div>
    </Block>
  )
}

export function CodesBlock({ state }: BlockProps): React.JSX.Element {
  const [code, setCode] = useState('')
  const [text, setText] = useState('')
  const ready = code.trim().length > 1 && text.length > 0
  return (
    <Block state={state} tool="codes" label="Short codes that become text">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!ready) return
          act({ do: 'add-code', code: code.trim(), text })
          setCode('')
          setText('')
        }}
      >
        <input
          value={code}
          maxLength={20}
          placeholder=";mail"
          aria-label="Code"
          title="Code"
          spellCheck={false}
          onChange={(event) => setCode(event.target.value)}
        />
        <input
          value={text}
          maxLength={2000}
          placeholder="Text"
          aria-label="Text"
          title="Text"
          spellCheck={false}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" aria-label="Save" title="Save" disabled={!ready}>
          {TickIcon}
        </button>
      </form>
      <ul>
        {state.hands.codes.map(([each, full]) => (
          <li key={each} title={full}>
            <b>{each}</b>
            <span>{full}</span>
            <button
              type="button"
              aria-label={`Forget ${each}`}
              title="Forget"
              onClick={() => act({ do: 'drop-code', code: each })}
            >
              {CloseIcon}
            </button>
          </li>
        ))}
      </ul>
    </Block>
  )
}

export function SoundsBlock({ state }: BlockProps): React.JSX.Element {
  const [down, setDown] = useState(false)
  useEffect(() => window.api.onKey((key) => setDown(key.down)), [])
  return (
    <Block state={state} tool="sounds" label="Keyboard sounds">
      <div className={`keycap ${down ? 'down' : ''}`} aria-hidden="true">
        <i>
          <b>A</b>
        </i>
      </div>
    </Block>
  )
}

export function EarBlock({ state }: BlockProps): React.JSX.Element {
  return (
    <Block state={state} tool="ear" label="Listen for knocks and claps">
      <div className="heard">
        <SlotKey state={state} slot="knock">
          <b>Knock ×2</b>
          <small>{deedName(state.hands.slots.knock)}</small>
        </SlotKey>
        <SlotKey state={state} slot="clap">
          <b>Clap ×2</b>
          <small>{deedName(state.hands.slots.clap)}</small>
        </SlotKey>
      </div>
    </Block>
  )
}

export function Wheel({ state }: { state: State }): React.JSX.Element {
  const { aim, slots } = state.hands
  return (
    <div className="wheel-window">
      <div className="rose">
        {FLICKS.map((flick, i) => (
          <span key={flick} className={`slot ${flick} ${aim === i ? 'aimed' : ''}`}>
            <small>{deedName(slots[flick])}</small>
          </span>
        ))}
      </div>
    </div>
  )
}

export default function Hands({ state }: { state: State }): React.JSX.Element {
  return (
    <main className="tools-board hands">
      {state.hands.touchpad && <NumpadBlock state={state} />}
      <PadBlock state={state} />
      <ShapesBlock state={state} />
      <WheelBlock state={state} />
      <EdgeBlock state={state} />
      <CodesBlock state={state} />
      <SoundsBlock state={state} />
      <EarBlock state={state} />
    </main>
  )
}

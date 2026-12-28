import { useState } from 'react'
import type { Hand } from '../../shared/hands'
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

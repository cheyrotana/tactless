import { useEffect, useRef, useState } from 'react'
import type { State } from '../../shared/types'
import { Awake, Music, RedButton, System, Timer, Volume } from './blocks'
import { act } from './hooks'
import { CloseIcon, MinimiseIcon } from './icons'

function Joke({ onClose }: { onClose: () => void }): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  return (
    <dialog
      ref={dialog}
      aria-label="Mac mode"
      onCancel={(event) => {
        event.preventDefault()
        act({ do: 'mac', to: 0 })
      }}
    >
      <em>🍐</em>
      <b>“Tactless” can’t be opened because it works.</b>
      <p>macOS cannot check it for fun. Your trackpad has been informed.</p>
      <button type="button" className="go" autoFocus onClick={onClose}>
        OK, I guess
      </button>
      <button type="button" onClick={() => act({ do: 'mac', to: 0 })}>
        Take me back to Windows
      </button>
    </dialog>
  )
}

export default function Panel({ state }: { state: State }): React.JSX.Element {
  const mac = state.mac > 0
  const [joke, setJoke] = useState(false)
  const [before, setBefore] = useState(state.mac)
  if (before !== state.mac) {
    setBefore(state.mac)
    setJoke(before === 0 && state.mac === 1)
  }

  useEffect(() => {
    if (!mac) return
    const escape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') act({ do: 'mac', to: 0 })
    }
    addEventListener('keydown', escape)
    return () => removeEventListener('keydown', escape)
  }, [mac])

  return (
    <div className="panel">
      <header>
        {mac && (
          <div className="lights">
            <button
              type="button"
              aria-label="Back to Windows"
              title="Back to Windows"
              onClick={() => act({ do: 'mac', to: 0 })}
            />
            <button
              type="button"
              aria-label="Minimise"
              title="Minimise"
              onClick={() => act({ do: 'window', what: 'minimise' })}
            />
            <button
              type="button"
              aria-label="Zoom"
              title="Zoom"
              onClick={() => act({ do: 'zoom' })}
            />
          </div>
        )}
        <h1>Tactless</h1>
        {!mac && (
          <div className="window-keys">
            <button
              type="button"
              aria-label="Minimise"
              title="Minimise"
              onClick={() => act({ do: 'window', what: 'minimise' })}
            >
              {MinimiseIcon}
            </button>
            <button
              type="button"
              aria-label="Close"
              title="Close"
              onClick={() => act({ do: 'window', what: 'hide' })}
            >
              {CloseIcon}
            </button>
          </div>
        )}
      </header>
      <main className={state.volume ? '' : 'no-volume'}>
        <Music state={state} />
        <Timer state={state} />
        {state.volume && <Volume state={state} />}
        <System state={state} />
        <Awake state={state} />
        <RedButton state={state} />
      </main>
      {joke && <Joke onClose={() => setJoke(false)} />}
    </div>
  )
}

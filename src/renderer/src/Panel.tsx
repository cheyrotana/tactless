import { useEffect, useRef, useState } from 'react'
import { MODES, type Mode, type State } from '../../shared/types'
import Clean from './Clean'
import Clipboard from './Clipboard'
import Desk from './Desk'
import Around from './Around'
import Hands from './Hands'
import Ports from './Ports'
import Power from './Power'
import Repos from './Repos'
import { Awake, Music, RedButton, System, Timer, Volume } from './blocks'
import { act } from './hooks'
import { CloseIcon, IslandIcon, MinimiseIcon, UpdateIcon } from './icons'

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

const PAGES = ['Panel', 'Hands', 'Desk', 'Around', 'Power', 'Ports', 'Clean'] as const
const ROW = 42
const MODE_COLORS: Record<Mode, string> = {
  Everyday: 'mint',
  Study: 'orange',
  Class: 'blue',
  Away: 'coral',
  Sleep: 'purple'
}

export default function Panel({ state }: { state: State }): React.JSX.Element {
  const mac = state.mac > 0
  const [page, setPage] = useState<(typeof PAGES)[number]>('Panel')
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
      <aside>
        <div className="top">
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
        </div>
        <nav>
          <span style={{ top: PAGES.indexOf(page) * ROW }} />
          {PAGES.map((name) => (
            <button
              key={name}
              type="button"
              aria-current={name === page ? 'page' : undefined}
              onClick={() => setPage(name)}
            >
              {name}
            </button>
          ))}
        </nav>
        <div className="modes" role="group" aria-label="Modes">
          {MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={state.mode === mode}
              style={{ '--c': `var(--color-${MODE_COLORS[mode]})` } as React.CSSProperties}
              onClick={() => act({ do: 'mode', mode })}
            >
              {mode}
            </button>
          ))}
        </div>
        <div className="side-keys">
          <button
            type="button"
            className="island-key"
            aria-label="Island"
            title={state.island.shown ? 'Hide the island' : 'Show the island'}
            aria-pressed={state.island.shown}
            onClick={() => act({ do: 'island' })}
          >
            {IslandIcon}
          </button>
          {state.update && (
            <button
              type="button"
              className="island-key new"
              aria-label="Update"
              title={`Restart to update to ${state.update}`}
              onClick={() => act({ do: 'update' })}
            >
              {UpdateIcon}
            </button>
          )}
        </div>
      </aside>
      <div className="body">
        <header>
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
        {page === 'Clean' ? (
          <Clean state={state} />
        ) : page === 'Around' ? (
          <Around state={state} />
        ) : page === 'Hands' ? (
          <Hands state={state} />
        ) : page === 'Desk' ? (
          <Desk state={state} />
        ) : page === 'Power' ? (
          <Power state={state} />
        ) : page === 'Ports' ? (
          <Ports state={state} />
        ) : (
          <main className={`board ${state.volume ? '' : 'no-volume'}`}>
            <Music state={state} />
            <Timer state={state} />
            {state.volume && <Volume state={state} />}
            <System state={state} />
            <Repos state={state} />
            <Clipboard state={state} />
            <Awake state={state} />
            <RedButton state={state} />
          </main>
        )}
      </div>
      {joke && <Joke onClose={() => setJoke(false)} />}
    </div>
  )
}

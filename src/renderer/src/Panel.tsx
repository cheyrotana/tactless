import { useEffect, useRef, useState } from 'react'
import {
  ON_ISLAND,
  PINNABLE,
  type OnIsland,
  type Pinnable,
  type State,
  type ToolId
} from '../../shared/types'
import Clean from './Clean'
import Inside, { LightBar, VolumeBar } from './Inside'
import { Pin } from './blocks'
import { act } from './hooks'
import {
  CloseIcon,
  IslandIcon,
  MinimizeIcon,
  PauseIcon,
  PlayIcon,
  SearchIcon,
  UpdateIcon
} from './icons'
import { ALL, faceOf, find, TOOLS, usable } from './tools'
import { ToolIcon } from './ToolIcon'

const DownIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 9l7 7 7-7" />
  </svg>
)

function Tile(props: {
  state: State
  tool: ToolId
  onOpen: (tool: ToolId) => void
  wide?: boolean
}): React.JSX.Element {
  const { state, tool, onOpen, wide } = props
  const { name, value, on, verb } = TOOLS[tool]
  const lit = on(state)
  const press = TOOLS[tool].press
  const text = value?.(state) ?? ''
  const shown = wide || !press || tool === 'focus' || tool === 'shot'
  return (
    <div className={`tile ${lit ? 'on' : ''} ${wide ? 'wide' : ''}`} style={faceOf(tool)}>
      <button
        type="button"
        aria-label={name}
        title={!press ? 'Open' : verb ? verb : lit ? 'Turn off' : 'Turn on'}
        aria-pressed={press && !verb ? lit : undefined}
        data-tool={tool}
        onClick={() => (press ? act(press) : onOpen(tool))}
      >
        <ToolIcon tool={tool} />
        {shown && text && <i>{text}</i>}
        <b>{name}</b>
      </button>
      {press && (
        <button
          type="button"
          className="more"
          aria-label={`Open ${name}`}
          title="Open"
          onClick={() => onOpen(tool)}
        >
          {DownIcon}
        </button>
      )}
    </div>
  )
}

const FIRST: ToolId[] = [
  'awake',
  'focus',
  'timer',
  'clips',
  'shot',
  'mode',
  'island',
  'clean',
  'read',
  'away',
  'colour',
  'repos',
  'mixer',
  'spaces',
  'off',
  'shelf',
  'system',
  'lid',
  'alerts',
  'top'
]
const ROW = 98
const EDGES = 8 + 14 + 38 + 50 + 10

function useHeight(): number {
  const [height, setHeight] = useState(innerHeight)
  useEffect(() => {
    const read = (): void => setHeight(innerHeight)
    addEventListener('resize', read)
    return () => removeEventListener('resize', read)
  }, [])
  return height
}

function Home({
  state,
  onOpen
}: {
  state: State
  onOpen: (tool: ToolId) => void
}): React.JSX.Element {
  const height = useHeight()
  const { music } = state
  const playing = music?.playing ?? false
  const song = Math.min(104, height * 0.155)
  const levels = Math.min(240, Math.max(140, height * 0.28))
  const rows = Math.max(1, Math.floor((height - EDGES - song - levels - 10) / ROW))
  const facts = (['event', 'battery', 'system', 'mode'] as ToolId[])
    .filter((tool) => usable(state, tool) && !!TOOLS[tool].value?.(state))
    .slice(0, 2)
  const tools = FIRST.filter((tool) => usable(state, tool) && !facts.includes(tool))
  const label = playing ? 'Pause' : 'Play'
  return (
    <>
      <section
        className={`player ${playing ? 'on' : ''}`}
        style={{ height: song, ...faceOf('music') }}
        aria-label="Music"
      >
        <button type="button" aria-label="Open Music" title="Open" onClick={() => onOpen('music')}>
          <h2>{music?.title || 'Music'}</h2>
          <p>{music?.artist}</p>
        </button>
        <span className="disc">
          <button
            type="button"
            aria-label={label}
            title={label}
            disabled={!music}
            onClick={() => act({ do: 'music', what: 'toggle' })}
          >
            {playing ? PauseIcon : PlayIcon}
          </button>
        </span>
      </section>
      <div className="levels" style={{ height: levels }}>
        {state.volume && <VolumeBar state={state} upright />}
        {usable(state, 'light') && <LightBar state={state} upright />}
        <div className="facts">
          {facts.map((tool) => (
            <Tile key={tool} state={state} tool={tool} onOpen={onOpen} wide />
          ))}
        </div>
      </div>
      <div className="tiles fill" style={{ '--rows': rows } as React.CSSProperties}>
        {tools.slice(0, rows * 3).map((tool) => (
          <Tile key={tool} state={state} tool={tool} onOpen={onOpen} />
        ))}
      </div>
    </>
  )
}

const canPin = (tool: ToolId): tool is Pinnable => (PINNABLE as readonly ToolId[]).includes(tool)
const canIsland = (tool: ToolId): tool is OnIsland =>
  (ON_ISLAND as readonly ToolId[]).includes(tool)

function Opened(props: { state: State; tool: ToolId; onBack: () => void }): React.JSX.Element {
  const { state, tool, onBack } = props
  const { name, on, value, verb, how } = TOOLS[tool]
  const lit = on(state)
  const press = TOOLS[tool].press
  const back = useRef<HTMLButtonElement>(null)
  useEffect(() => back.current?.focus({ preventScroll: true }), [])
  const added = canIsland(tool) && state.island.tools.includes(tool)
  const text = value?.(state) ?? ''
  const isCount = /^\d+$/.test(text)
  return (
    <div className="tool" style={faceOf(tool)}>
      <header className={`hero ${lit ? 'on' : ''} ${tool === 'clean' ? 'slim' : ''}`}>
        <button
          ref={back}
          type="button"
          className="back"
          aria-label="Back"
          title="Back"
          onClick={onBack}
        >
          {DownIcon}
        </button>
        <div className="hero-keys">
          {canPin(tool) && <Pin tool={tool} state={state} />}
          {canIsland(tool) && (
            <button
              type="button"
              className="pin"
              aria-label={added ? 'Take off the island' : 'Put on the island'}
              title={added ? 'Take off the island' : 'Put on the island'}
              aria-pressed={added}
              onClick={() => act({ do: 'island-tool', tool })}
            >
              {IslandIcon}
            </button>
          )}
          {press && !verb && tool !== 'music' && (
            <button
              type="button"
              className="turn"
              aria-label={name}
              title={lit ? 'Turn off' : 'Turn on'}
              aria-pressed={lit}
              onClick={() => act(press)}
            />
          )}
        </div>
        <h1>{name}</h1>
        {tool !== 'clean' && (
          <p className={how ? 'how' : ''}>
            {how || (!isCount && text) || (press && !verb && !lit && tool !== 'music' ? 'Off' : '')}
          </p>
        )}
        <ToolIcon tool={tool} />
      </header>
      {tool === 'clean' ? (
        <Clean state={state} />
      ) : (
        <div className={`inside in-${tool}`}>
          <Inside state={state} tool={tool} />
        </div>
      )}
    </div>
  )
}

export default function Panel({ state }: { state: State }): React.JSX.Element {
  const [open, setOpen] = useState<ToolId | null>(state.opened.tool)
  const [full, setFull] = useState(false)
  const [query, setQuery] = useState('')
  const [asked, setAsked] = useState(state.opened.turn)
  const search = useRef<HTMLInputElement>(null)
  const came = useRef<ToolId | null>(null)
  if (asked !== state.opened.turn) {
    setAsked(state.opened.turn)
    setOpen(state.opened.tool)
    setFull(false)
    setQuery('')
  }

  const enter = (tool: ToolId): void => {
    came.current = tool
    setOpen(tool)
  }
  const back = (): void => setOpen(null)
  useEffect(() => {
    if (open || !came.current) return
    document
      .querySelector<HTMLElement>(`[data-tool="${came.current}"]`)
      ?.focus({ preventScroll: true })
    came.current = null
  }, [open])

  useEffect(() => {
    const key = (event: KeyboardEvent): void => {
      const typing = event.target instanceof HTMLInputElement
      if (event.key === 'Escape') {
        if (open) back()
        else if (query || full) {
          setQuery('')
          setFull(false)
        } else act({ do: 'window', what: 'hide' })
      } else if (!open && !typing && /^[a-z]$/i.test(event.key) && !event.ctrlKey && !event.altKey)
        search.current?.focus()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [open, query, full])

  const found = query.trim() ? find(state, query) : ALL.filter((tool) => usable(state, tool))
  return (
    <div className="panel">
      {open ? (
        <Opened key={open} state={state} tool={open} onBack={back} />
      ) : (
        <main>
          {query.trim() || full ? (
            <div className="tiles every">
              {found.map((tool) => (
                <Tile key={tool} state={state} tool={tool} onOpen={enter} />
              ))}
            </div>
          ) : (
            <Home state={state} onOpen={enter} />
          )}
          <div className="seek">
            <label>
              {SearchIcon}
              <input
                ref={search}
                value={query}
                placeholder="Find a tool"
                aria-label="Find a tool"
                spellCheck={false}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' || !query.trim() || !found.length) return
                  const press = TOOLS[found[0]].press
                  if (press) act(press)
                  else enter(found[0])
                }}
              />
            </label>
            {state.update && (
              <button
                type="button"
                className="new"
                aria-label="Update"
                title={`Restart to update to ${state.update}`}
                onClick={() => act({ do: 'update' })}
              >
                {UpdateIcon}
              </button>
            )}
            <button
              type="button"
              aria-label={full ? 'Fewer tools' : 'All tools'}
              title={full ? 'Fewer tools' : 'All tools'}
              aria-expanded={full}
              onClick={() => {
                setFull(!full)
                setQuery('')
              }}
            >
              {DownIcon}
            </button>
          </div>
        </main>
      )}
      <div className="window-keys">
        <button
          type="button"
          aria-label="Minimize"
          title="Minimize"
          onClick={() => act({ do: 'window', what: 'hide' })}
        >
          {MinimizeIcon}
        </button>
        <button
          type="button"
          className="quit"
          aria-label="Close Tactless"
          title="Close Tactless"
          onClick={() => act({ do: 'window', what: 'quit' })}
        >
          {CloseIcon}
        </button>
      </div>
    </div>
  )
}

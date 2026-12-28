import { useEffect, useRef, useState } from 'react'
import { clock } from '../../shared/clock'
import type { Action, Note, OnIsland, State, Tool } from '../../shared/types'
import { chime } from './chime'
import { act, useDrag } from './hooks'
import { watch } from './eye'
import {
  BinIcon,
  HideIcon,
  MicIcon,
  NextIcon,
  PauseIcon,
  PenIcon,
  PlayIcon,
  PrevIcon
} from './icons'
import { LightBar, VolumeBar } from './Inside'
import { faceOf, TOOLS, usable } from './tools'
import { ToolIcon } from './ToolIcon'

const NOTE_MS = 2000
const DONE_MS = 6000
const CLOSE_MS = 1000
const KEYS_A_ROW = 8
const HEIGHTS = { row: 62, bars: 56, keys: 54, edge: 12 }

function Face({ tool, art }: { tool: Tool; art?: string | null }): React.JSX.Element {
  if (tool === 'mic')
    return <u style={{ '--c': 'var(--color-red)' } as React.CSSProperties}>{MicIcon}</u>
  return (
    <u style={faceOf(tool)}>
      {tool === 'music' && art ? <img src={art} alt="" /> : <ToolIcon tool={tool} />}
    </u>
  )
}

const PICKED: Partial<Record<OnIsland, Action>> = {
  clips: { do: 'pick', what: 'clips' },
  repos: { do: 'pick', what: 'repos' }
}
const ALWAYS_SAID: OnIsland[] = ['event', 'battery', 'system', 'bluetooth']
const SAID_WHEN_ON: OnIsland[] = ['awake', 'off', 'focus', 'shot']

function said(state: State, tool: OnIsland): string {
  if (tool === 'timer') return clock(state.timer)
  const { on, value } = TOOLS[tool]
  const shown = ALWAYS_SAID.includes(tool) || (SAID_WHEN_ON.includes(tool) && on(state))
  return (shown && value?.(state)) || ''
}

function ToolKey({ state, tool }: { state: State; tool: OnIsland }): React.JSX.Element {
  const { name, on } = TOOLS[tool]
  const press = TOOLS[tool].press
  const lit = on(state)
  const text = said(state, tool)
  return (
    <button
      type="button"
      className={`tool-key ${lit ? 'on' : ''}`}
      style={faceOf(tool)}
      aria-label={text ? `${name}, ${text}` : name}
      title={name}
      aria-pressed={press ? lit : undefined}
      data-key={tool}
      onClick={() => act(PICKED[tool] ?? press ?? { do: 'open', tool })}
    >
      <ToolIcon tool={tool} />
      {text && <small>{text}</small>}
    </button>
  )
}

function Key({
  label,
  onClick,
  disabled,
  children
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  )
}

function useNote(): Note | null {
  const [note, setNote] = useState<Note | null>(null)
  const timeout = useRef(0)
  useEffect(
    () =>
      window.api.onNote((next) => {
        if (next.chime) chime()
        setNote(next)
        clearTimeout(timeout.current)
        timeout.current = window.setTimeout(() => setNote(null), next.chime ? DONE_MS : NOTE_MS)
      }),
    []
  )
  return note
}

export default function Island({ state }: { state: State }): React.JSX.Element {
  const note = useNote()
  const [open, setOpen] = useState(false)
  const dragging = useDrag(true)
  const closing = useRef(0)
  const { music, timer, island: place } = state
  const { shelf, dropping, mic, away, alerts } = state.around
  const watching = away.on && !away.locked
  useEffect(
    () =>
      watching
        ? watch(
            (grey) => act({ do: 'look', grey }),
            () => act({ do: 'blind' })
          )
        : undefined,
    [watching]
  )
  const files = shelf.length > 1 ? `${shelf.length} files` : shelf[0]?.name
  const dragOut = {
    draggable: true,
    onDragStart: (event: React.DragEvent) => {
      event.preventDefault()
      act({ do: 'drag-shelf' })
    },
    onPointerDown: (event: React.PointerEvent) => event.nativeEvent.stopImmediatePropagation()
  }
  const tools = place.tools.filter((tool) => usable(state, tool))
  const bars = tools.filter((tool) => tool === 'volume' || tool === 'light')
  const keys = tools.filter((tool) => tool !== 'volume' && tool !== 'light')
  const timed = tools.includes('timer')
  const ticking = timed && (timer.running || timer.left < timer.minutes * 60)
  const songOn = music?.playing ?? false

  let shape = 'quiet'
  let rows: React.ReactNode = null
  let tall = 0
  if (dragging) {
    shape = 'held'
  } else if (dropping) {
    shape = 'big'
    rows = (
      <div className="row">
        <Face tool="shelf" />
        <b>Drop</b>
        {files && <i>{files}</i>}
      </div>
    )
  } else if (open) {
    const song = !!music || !tools.length
    shape = 'open'
    tall =
      HEIGHTS.edge +
      (1 + Number(song)) * HEIGHTS.row +
      (bars.length ? HEIGHTS.bars : 0) +
      Math.ceil((keys.length + 2) / KEYS_A_ROW) * HEIGHTS.keys
    rows = (
      <>
        {files ? (
          <div className="row shelf-row" title="Drag them out" {...dragOut}>
            <Face tool="shelf" />
            <b>{files}</b>
            <span className="row-keys">
              <Key label="Empty the shelf" onClick={() => act({ do: 'clear-shelf' })}>
                {BinIcon}
              </Key>
            </span>
          </div>
        ) : (
          <div className="row shelf-empty" title="Drop files here, then drag them into another app">
            <Face tool="shelf" />
            <b>Shelf</b>
          </div>
        )}
        {song && (
          <div className="row">
            <Face tool="music" art={music?.art} />
            <b>{music?.title || 'Music'}</b>
            <span className="row-keys">
              <Key
                label="Previous"
                disabled={!music?.canPrev}
                onClick={() => act({ do: 'music', what: 'prev' })}
              >
                {PrevIcon}
              </Key>
              <Key
                label={songOn ? 'Pause' : 'Play'}
                disabled={!music}
                onClick={() => act({ do: 'music', what: 'toggle' })}
              >
                {songOn ? PauseIcon : PlayIcon}
              </Key>
              <Key
                label="Next"
                disabled={!music?.canNext}
                onClick={() => act({ do: 'music', what: 'next' })}
              >
                {NextIcon}
              </Key>
            </span>
          </div>
        )}
        {bars.length > 0 && (
          <div className="island-bars">
            {bars.includes('volume') && <VolumeBar state={state} />}
            {bars.includes('light') && <LightBar state={state} />}
          </div>
        )}
        <div className="tool-keys">
          {keys.map((tool) => (
            <ToolKey key={tool} state={state} tool={tool} />
          ))}
          <Key
            label="Choose what is on the island"
            onClick={() => act({ do: 'open', tool: 'island' })}
          >
            {PenIcon}
          </Key>
          <Key
            label="Hide the island"
            onClick={() => {
              setOpen(false)
              act({ do: 'island' })
            }}
          >
            {HideIcon}
          </Key>
        </div>
      </>
    )
  } else if (note && (note.tool !== 'timer' || timed)) {
    shape = 'big'
    rows = (
      <div className="row" key={note.tool}>
        <Face tool={note.tool} art={music?.art} />
        {note.level === undefined ? (
          <b>{note.title}</b>
        ) : (
          <s aria-label={note.title}>
            <span style={{ width: `${note.level}%` }} />
          </s>
        )}
        <i>{note.tool === 'timer' && timer.running ? clock(timer) : note.value}</i>
      </div>
    )
  } else if (files) {
    shape = 'small'
    rows = (
      <div className="row shelf-row" {...dragOut}>
        <Face tool="shelf" />
        <b>{files}</b>
      </div>
    )
  } else if (mic && alerts) {
    shape = 'small'
    rows = (
      <div className="row">
        <Face tool="mic" />
        <b>{mic}</b>
        {ticking && <i>{clock(timer)}</i>}
      </div>
    )
  } else if (songOn || ticking) {
    shape = 'small'
    rows = (
      <div className="row">
        <Face tool={songOn ? 'music' : 'timer'} art={music?.art} />
        <b>{songOn ? music?.title || 'Music' : 'Timer'}</b>
        {ticking && <i>{clock(timer)}</i>}
      </div>
    )
  }

  return (
    <div
      className={`holder ${place.glued ? 'glued' : ''} ${place.low ? 'low' : ''}`}
      style={
        { '--at': `${place.at}px`, ...(tall && { '--h': `${tall}px` }) } as React.CSSProperties
      }
    >
      <div
        id="island"
        data-hit
        data-drag
        className={shape}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault()
          act({ do: 'shelve', paths: window.api.paths([...event.dataTransfer.files]) })
        }}
        role="status"
        onClick={(event) => {
          if (!(event.target as Element).closest('button, [role=slider], .tool-keys'))
            setOpen(!open)
        }}
        onMouseEnter={() => clearTimeout(closing.current)}
        onMouseLeave={() => {
          clearTimeout(closing.current)
          closing.current = window.setTimeout(() => setOpen(false), CLOSE_MS)
        }}
      >
        {rows}
      </div>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { clock } from '../../shared/clock'
import type { Note, State, Tool } from '../../shared/types'
import { chime } from './chime'
import { act } from './hooks'
import {
  ClockIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PrevIcon,
  RecordIcon,
  SpeakerIcon,
  SwitchIcon
} from './icons'

const NOTE_MS = 2000
const DONE_MS = 6000
const OPEN_MS = 150

const FACES: Record<Tool, { color: string; icon: React.ReactNode }> = {
  music: { color: 'var(--color-pink)', icon: RecordIcon },
  volume: { color: 'var(--color-blue)', icon: SpeakerIcon },
  timer: { color: 'var(--color-orange)', icon: ClockIcon },
  awake: { color: 'var(--color-purple)', icon: SwitchIcon },
  system: { color: 'var(--color-mint)', icon: null },
  mac: { color: 'var(--color-red)', icon: null }
}

function Face({ tool, art }: { tool: Tool; art?: string | null }): React.JSX.Element {
  const { color, icon } = FACES[tool]
  return (
    <u style={{ '--c': color } as React.CSSProperties}>
      {tool === 'music' && art ? <img src={art} alt="" /> : tool === 'mac' ? '🍐' : icon}
    </u>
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
  const opening = useRef(0)
  const { music, timer } = state
  const ticking = timer.running || timer.left < timer.minutes * 60
  const songOn = music?.playing ?? false

  let shape = 'quiet'
  let rows: React.ReactNode = null
  if (open) {
    shape = music ? 'open two' : 'open'
    rows = (
      <>
        {music && (
          <div className="row">
            <Face tool="music" art={music.art} />
            <b>{music.title || 'Music'}</b>
            <span className="row-keys">
              <Key
                label="Previous"
                disabled={!music.canPrev}
                onClick={() => act({ do: 'music', what: 'prev' })}
              >
                {PrevIcon}
              </Key>
              <Key
                label={songOn ? 'Pause' : 'Play'}
                onClick={() => act({ do: 'music', what: 'toggle' })}
              >
                {songOn ? PauseIcon : PlayIcon}
              </Key>
              <Key
                label="Next"
                disabled={!music.canNext}
                onClick={() => act({ do: 'music', what: 'next' })}
              >
                {NextIcon}
              </Key>
            </span>
          </div>
        )}
        <div className="row">
          <Face tool="timer" />
          <b>{ticking ? clock(timer) : `${timer.minutes} min`}</b>
          <span className="row-keys">
            <Key label={timer.running ? 'Pause' : 'Start'} onClick={() => act({ do: 'timer' })}>
              {timer.running ? PauseIcon : PlayIcon}
            </Key>
          </span>
        </div>
      </>
    )
  } else if (note) {
    shape = 'big'
    rows = (
      <div className="row" key={note.tool}>
        <Face tool={note.tool} art={music?.art} />
        <b>{note.title}</b>
        <i>{note.tool === 'timer' && timer.running ? clock(timer) : note.value}</i>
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
    <div className="holder">
      <div
        id="island"
        data-hit
        className={shape}
        role="status"
        onMouseEnter={() => {
          clearTimeout(opening.current)
          opening.current = window.setTimeout(() => setOpen(true), OPEN_MS)
        }}
        onMouseLeave={() => {
          clearTimeout(opening.current)
          setOpen(false)
        }}
      >
        {rows}
      </div>
    </div>
  )
}

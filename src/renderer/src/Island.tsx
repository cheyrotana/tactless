import { useEffect, useRef, useState } from 'react'
import { clock } from '../../shared/clock'
import type { Note, State, Tool } from '../../shared/types'
import { chime } from './chime'
import { act, useDrag } from './hooks'
import { listen } from './ear'
import { watch } from './eye'
import { keySound } from './keys'
import { siren } from './siren'
import {
  BatteryIcon,
  BellIcon,
  BinIcon as EmptyIcon,
  CalendarIcon,
  EyeIcon,
  FolderIcon,
  HeadphonesIcon,
  MicIcon,
  CameraIcon,
  DesktopIcon,
  DropIcon,
  LayersIcon,
  PushpinIcon,
  TextIcon,
  BinIcon,
  ClipboardIcon,
  ClockIcon,
  CodeIcon,
  HandIcon,
  HideIcon,
  LaptopIcon,
  ModeIcon,
  MoonIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PlugIcon,
  PowerIcon,
  PrevIcon,
  RecordIcon,
  SpeakerIcon,
  SunIcon,
  SwitchIcon,
  WarningIcon
} from './icons'

const NOTE_MS = 2000
const DONE_MS = 6000
const CLOSE_MS = 1000

const FACES: Record<Tool, { color: string; icon: React.ReactNode }> = {
  music: { color: 'var(--color-pink)', icon: RecordIcon },
  volume: { color: 'var(--color-blue)', icon: SpeakerIcon },
  light: { color: 'var(--color-sun)', icon: SunIcon },
  timer: { color: 'var(--color-orange)', icon: ClockIcon },
  awake: { color: 'var(--color-purple)', icon: SwitchIcon },
  system: { color: 'var(--color-mint)', icon: null },
  clean: { color: 'var(--color-green)', icon: BinIcon },
  clips: { color: 'var(--color-sun)', icon: ClipboardIcon },
  repos: { color: 'var(--color-green)', icon: CodeIcon },
  mode: { color: 'var(--color-mint)', icon: ModeIcon },
  ports: { color: 'var(--color-green)', icon: PlugIcon },
  battery: { color: 'var(--color-green)', icon: BatteryIcon },
  alarm: { color: 'var(--color-coral)', icon: WarningIcon },
  off: { color: 'var(--color-purple)', icon: PowerIcon },
  lid: { color: 'var(--color-mint)', icon: LaptopIcon },
  dark: { color: 'var(--color-sun)', icon: MoonIcon },
  hands: { color: 'var(--color-mint)', icon: HandIcon },
  shelf: { color: 'var(--color-sun)', icon: FolderIcon },
  event: { color: 'var(--color-purple)', icon: CalendarIcon },
  away: { color: 'var(--color-coral)', icon: EyeIcon },
  bluetooth: { color: 'var(--color-blue)', icon: HeadphonesIcon },
  alerts: { color: 'var(--color-mint)', icon: BellIcon },
  mic: { color: 'var(--color-red)', icon: MicIcon },
  top: { color: 'var(--color-coral)', icon: PushpinIcon },
  focus: { color: 'var(--color-purple)', icon: LayersIcon },
  socket: { color: 'var(--color-green)', icon: PlugIcon },
  spaces: { color: 'var(--color-blue)', icon: DesktopIcon },
  colour: { color: 'var(--color-pink)', icon: DropIcon },
  shot: { color: 'var(--color-orange)', icon: CameraIcon },
  read: { color: 'var(--color-mint)', icon: TextIcon },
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
  const dragging = useDrag(true)
  const closing = useRef(0)
  const { music, timer, island: place } = state
  const ringing = state.power.alarm === 'ringing'
  useEffect(() => (ringing ? siren() : undefined), [ringing])
  const { ear, sounds } = state.hands.on
  useEffect(
    () =>
      ear
        ? listen(
            (what) => act({ do: 'heard', what }),
            () => act({ do: 'deaf' })
          )
        : undefined,
    [ear]
  )
  useEffect(
    () => (sounds ? window.api.onKey(({ down, big }) => keySound(down, big)) : undefined),
    [sounds]
  )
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
  const ticking = place.timer && (timer.running || timer.left < timer.minutes * 60)
  const songOn = music?.playing ?? false

  let shape = 'quiet'
  let rows: React.ReactNode = null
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
    const hide = (
      <Key
        label="Hide the island"
        onClick={() => {
          setOpen(false)
          act({ do: 'island' })
        }}
      >
        {HideIcon}
      </Key>
    )
    const song = music || !place.timer
    const count = Number(!!song) + Number(place.timer) + Number(!!files)
    shape = ['open', 'open', 'open two', 'open three'][count]
    rows = (
      <>
        {files && (
          <div className="row shelf-row" {...dragOut}>
            <Face tool="shelf" />
            <b>{files}</b>
            <span className="row-keys">
              <Key label="Empty the shelf" onClick={() => act({ do: 'clear-shelf' })}>
                {EmptyIcon}
              </Key>
            </span>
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
              {!place.timer && hide}
            </span>
          </div>
        )}
        {place.timer && (
          <div className="row">
            <Face tool="timer" />
            <b>{ticking ? clock(timer) : `${timer.minutes} min`}</b>
            <span className="row-keys">
              <Key label={timer.running ? 'Pause' : 'Start'} onClick={() => act({ do: 'timer' })}>
                {timer.running ? PauseIcon : PlayIcon}
              </Key>
              {hide}
            </span>
          </div>
        )}
      </>
    )
  } else if (note && (note.tool !== 'timer' || place.timer)) {
    shape = 'big'
    rows = (
      <div className="row" key={note.tool}>
        <Face tool={note.tool} art={music?.art} />
        {note.level === undefined ? (
          <b>{note.title}</b>
        ) : (
          <s aria-label={note.title}>
            <span
              style={
                { width: `${note.level}%`, '--c': FACES[note.tool].color } as React.CSSProperties
              }
            />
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
      style={{ '--at': `${place.at}px` } as React.CSSProperties}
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
          if (!(event.target as Element).closest('button')) setOpen(!open)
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

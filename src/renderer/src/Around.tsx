import { useEffect, useState } from 'react'
import { span } from '../../shared/clock'
import type { State } from '../../shared/types'
import { Pin, type BlockProps } from './blocks'
import { act } from './hooks'
import {
  BellIcon,
  CalendarIcon,
  CloseIcon,
  FolderIcon,
  HeadphonesIcon,
  MicIcon,
  TickIcon
} from './icons'

const takeFiles = (event: React.DragEvent): void => {
  event.preventDefault()
  act({ do: 'shelve', paths: window.api.paths([...event.dataTransfer.files]) })
}

export function ShelfBlock({ state }: BlockProps): React.JSX.Element {
  const { shelf } = state.around
  return (
    <section
      className={`m shelf ${shelf.length ? 'on' : ''}`}
      aria-label="File shelf"
      onDragOver={(event) => event.preventDefault()}
      onDrop={takeFiles}
    >
      <div
        className="files"
        draggable={shelf.length > 0}
        title={shelf.length ? 'Drag them out' : 'Drop files here or on the island'}
        onDragStart={(event) => {
          event.preventDefault()
          act({ do: 'drag-shelf' })
        }}
      >
        {FolderIcon}
        <b>{shelf.length > 1 ? `${shelf.length} files` : (shelf[0]?.name ?? 'Shelf')}</b>
      </div>
      {shelf.length > 0 && (
        <button
          type="button"
          className="pin left"
          aria-label="Empty the shelf"
          title="Empty the shelf"
          onClick={() => act({ do: 'clear-shelf' })}
        >
          {CloseIcon}
        </button>
      )}
      <Pin tool="shelf" state={state} />
    </section>
  )
}

function useMinutesTo(at: number | undefined): number | null {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(timer)
  }, [])
  return at === undefined ? null : Math.max(0, Math.ceil((at - now) / 60_000))
}

export function EventBlock({ state }: BlockProps): React.JSX.Element {
  const { event, calendar } = state.around
  const [link, setLink] = useState('')
  const minutes = useMinutesTo(event?.at)
  return (
    <section
      data-drag
      className={`m event ${calendar === 'ok' ? 'on' : ''}`}
      aria-label="Next event"
    >
      {calendar === 'none' ? (
        <form
          onSubmit={(submit) => {
            submit.preventDefault()
            if (link.trim()) act({ do: 'calendar', link: link.trim() })
            setLink('')
          }}
        >
          <input
            value={link}
            placeholder="Calendar link (.ics)"
            aria-label="Calendar link"
            title="The secret iCal link from your calendar's settings"
            spellCheck={false}
            onChange={(change) => setLink(change.target.value)}
          />
          <button type="submit" aria-label="Save" title="Save" disabled={!link.trim()}>
            {TickIcon}
          </button>
        </form>
      ) : (
        <>
          <h2>{minutes === null ? '–' : span(minutes)}</h2>
          <p>{calendar === 'failed' ? 'No answer' : (event?.title ?? 'Free this week')}</p>
          <button
            type="button"
            className="pin left"
            aria-label="Forget the calendar"
            title="Forget the calendar"
            onClick={() => act({ do: 'calendar', link: null })}
          >
            {CloseIcon}
          </button>
        </>
      )}
      <span className="big-icon">{CalendarIcon}</span>
      <Pin tool="event" state={state} />
    </section>
  )
}

export function AwayBlock({ state }: BlockProps): React.JSX.Element {
  const { on, seen } = state.around.away
  return (
    <section
      className={`m away ${on ? 'on' : ''} ${seen ? 'seen' : ''}`}
      aria-label="Walk-away lock"
    >
      <button
        type="button"
        data-drag
        className="all"
        aria-label="Lock when I walk away"
        title="Lock when I walk away"
        aria-pressed={on}
        onClick={() => act({ do: 'away' })}
      >
        <span className="eye">
          <i />
        </span>
      </button>
      <Pin tool="away" state={state} />
    </section>
  )
}

export function BluetoothBlock({ state }: BlockProps): React.JSX.Element {
  const { bluetooth } = state.around
  return (
    <section
      data-drag
      className={`m bluetooth ${bluetooth.length ? 'on' : ''}`}
      aria-label="Bluetooth batteries"
    >
      {bluetooth.length ? (
        <ul>
          {bluetooth.map(({ name, level }) => (
            <li key={name}>
              <b>{name}</b>
              <i>{level}%</i>
              <span>
                <u style={{ width: `${level}%` }} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <span className="big-icon">{HeadphonesIcon}</span>
      )}
      <Pin tool="bluetooth" state={state} />
    </section>
  )
}

export function AlertsBlock({ state }: BlockProps): React.JSX.Element {
  const { alerts, mic } = state.around
  return (
    <section className={`m alerts ${alerts ? 'on' : ''}`} aria-label="Quick alerts">
      <button
        type="button"
        data-drag
        className="all"
        aria-label="Tell me about downloads and the microphone"
        title="Tell me about downloads and the microphone"
        aria-pressed={alerts}
        onClick={() => act({ do: 'alerts' })}
      >
        <span className="big-icon">{mic ? MicIcon : BellIcon}</span>
        <b>{mic ?? ''}</b>
      </button>
      <Pin tool="alerts" state={state} />
    </section>
  )
}

export default function Around({ state }: { state: State }): React.JSX.Element {
  return (
    <main className="tools-board">
      <ShelfBlock state={state} />
      <EventBlock state={state} />
      <AlertsBlock state={state} />
      <AwayBlock state={state} />
      <BluetoothBlock state={state} />
    </main>
  )
}

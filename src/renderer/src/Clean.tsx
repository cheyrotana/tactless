import { useEffect, useRef, useState } from 'react'
import { bytes } from '../../shared/bytes'
import type { Card as CardData, State, Why } from '../../shared/types'
import { act } from './hooks'
import {
  BinIcon,
  CloseIcon,
  CodeIcon,
  CopyIcon,
  FolderIcon,
  FileIcon,
  HourglassIcon,
  InstallerIcon,
  LayersIcon,
  SearchIcon,
  TickIcon,
  UndoIcon,
  WarningIcon
} from './icons'

const REASONS: Record<Why, { text: string; color: string; icon: React.ReactNode }> = {
  cache: { text: 'Cache', color: 'orange', icon: LayersIcon },
  temp: { text: 'Temporary files', color: 'sun', icon: HourglassIcon },
  crash: { text: 'Crash report', color: 'coral', icon: WarningIcon },
  partial: { text: 'Unfinished download', color: 'sun', icon: HourglassIcon },
  copy: { text: 'Exact copy', color: 'pink', icon: CopyIcon },
  installed: { text: 'Already installed', color: 'purple', icon: InstallerIcon },
  installer: { text: 'Old installer', color: 'purple', icon: InstallerIcon },
  old: { text: 'Not opened for a year', color: 'blue', icon: FileIcon },
  project: { text: 'Old project', color: 'green', icon: CodeIcon }
}
const PICTURED = /\.(png|jpe?g|gif|webp|bmp|heic|mp4|mkv|mov|avi|webm|m4v|exe)$/i
const FAR = 90
const LEAVE_MS = 260

function Picture({ card }: { card: CardData }): React.JSX.Element {
  const [image, setImage] = useState<string | null>(null)
  const wanted = !card.folder && PICTURED.test(card.name)
  useEffect(() => {
    if (!wanted) return
    let gone = false
    void window.api.picture(card.path).then((found) => !gone && setImage(found))
    return () => {
      gone = true
    }
  }, [card.path, wanted])
  return (
    <span className="picture">{image ? <img src={image} alt="" /> : REASONS[card.why].icon}</span>
  )
}

function Round({
  label,
  onClick,
  children
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button type="button" className="round" aria-label={label} title={label} onClick={onClick}>
      {children}
    </button>
  )
}

export default function Clean({ state }: { state: State }): React.JSX.Element {
  const { phase, files, cards, choices, moved } = state.clean
  const [pull, setPull] = useState<number | null>(null)
  const [leaving, setLeaving] = useState<{ path: string; to: 'bin' | 'keep' } | null>(null)
  const from = useRef(0)
  const [seen, setSeen] = useState(choices.length)
  if (seen !== choices.length) {
    setSeen(choices.length)
    setLeaving(null)
  }

  const top = phase === 'ready' ? cards[choices.length] : undefined
  const going = leaving && top?.path === leaving.path ? leaving.to : null
  const pile = cards.reduce((sum, card, i) => sum + (choices[i] === 'bin' ? card.size : 0), 0)
  const kept = choices.filter((choice) => choice === 'keep').length
  const lean = going ?? (pull !== null && Math.abs(pull) > FAR ? (pull < 0 ? 'bin' : 'keep') : null)

  const swipe = (to: 'bin' | 'keep'): void => {
    if (!top || going) return
    setPull(null)
    setLeaving({ path: top.path, to })
    setTimeout(() => act({ do: 'swipe', path: top.path, to }), LEAVE_MS)
  }

  useEffect(() => {
    const key = (event: KeyboardEvent): void => {
      if (event.key === 'ArrowLeft') swipe('bin')
      if (event.key === 'ArrowRight') swipe('keep')
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })

  const place = (index: number): React.CSSProperties => {
    if (index > 0) return { transform: `translateY(${index * 20}px) scale(${1 - index * 0.06})` }
    if (going) {
      const way = going === 'bin' ? -1 : 1
      return { transform: `translateX(${way * 420}px) rotate(${way * 24}deg)`, opacity: 0 }
    }
    return pull === null
      ? {}
      : { transform: `translateX(${pull}px) rotate(${pull / 18}deg)`, transition: 'none' }
  }

  let deck: React.ReactNode
  if (phase === 'idle')
    deck = (
      <button
        type="button"
        className="start"
        aria-label="Look for files to clean"
        title="Look for files to clean"
        onClick={() => act({ do: 'scan' })}
      >
        {SearchIcon}
      </button>
    )
  else if (phase === 'scanning')
    deck = (
      <div className="big-number searching" role="status">
        <span className="lens">{SearchIcon}</span>
        {files.toLocaleString('en-US')}
        <small>files</small>
      </div>
    )
  else if (phase === 'binning')
    deck = (
      <div className="big-number" role="status">
        <span className="bin-open">{BinIcon}</span>
        {bytes(moved?.size ?? 0)}
      </div>
    )
  else if (top)
    deck = cards.slice(choices.length, choices.length + 3).map((card, i) => (
      <article
        key={card.path}
        className="card"
        style={{
          background: `var(--color-${REASONS[card.why].color})`,
          zIndex: 3 - i,
          ...place(i)
        }}
        aria-hidden={i > 0}
        title={card.effect ? `${card.path}\n${card.effect}` : card.path}
        onPointerDown={(event) => {
          if (i > 0 || going) return
          event.currentTarget.setPointerCapture(event.pointerId)
          from.current = event.clientX
          setPull(0)
        }}
        onPointerMove={(event) => i === 0 && pull !== null && setPull(event.clientX - from.current)}
        onPointerUp={() => {
          if (pull !== null && Math.abs(pull) > FAR) swipe(pull < 0 ? 'bin' : 'keep')
          else setPull(null)
        }}
        onPointerCancel={() => setPull(null)}
      >
        <h2>{card.name}</h2>
        <Picture card={card} />
        <b>{bytes(card.size)}</b>
        <p>{REASONS[card.why].text}</p>
      </article>
    ))
  else if (pile > 0)
    deck = (
      <button
        type="button"
        className="big-number empty"
        aria-label="Move to the Recycle Bin"
        title="Move to the Recycle Bin"
        onClick={() => act({ do: 'empty' })}
      >
        {BinIcon}
        {bytes(pile)}
      </button>
    )
  else
    deck = (
      <div className="big-number done" role="status">
        {TickIcon}
        {moved ? bytes(moved.size) : 'Clean'}
        {moved && (
          <small>{moved.left ? `Recycle Bin · ${moved.left} in use` : 'Recycle Bin'}</small>
        )}
      </div>
    )

  return (
    <main className="clean">
      <button
        type="button"
        className={`side bin ${lean === 'bin' ? 'hot' : ''}`}
        aria-label="Bin it"
        title="Bin it"
        disabled={!top}
        onClick={() => swipe('bin')}
      >
        <span className={lean === 'bin' ? 'bin-open' : ''}>{BinIcon}</span>
        {bytes(pile)}
      </button>
      <section className="deck">
        {deck}
        <div className="tools">
          {phase === 'scanning' && (
            <Round label="Stop" onClick={() => act({ do: 'stop' })}>
              {CloseIcon}
            </Round>
          )}
          {phase === 'ready' && choices.length > 0 && (
            <Round label="Undo" onClick={() => act({ do: 'undo' })}>
              {UndoIcon}
            </Round>
          )}
          {top && (
            <Round label="Show in folder" onClick={() => act({ do: 'reveal', path: top.path })}>
              {FolderIcon}
            </Round>
          )}
          {top && pile > 0 && (
            <Round
              label={`Move ${bytes(pile)} to the Recycle Bin`}
              onClick={() => act({ do: 'empty' })}
            >
              {BinIcon}
            </Round>
          )}
          {phase === 'ready' && !top && !!moved?.count && (
            <Round label="Open the Recycle Bin" onClick={() => act({ do: 'open-bin' })}>
              {BinIcon}
            </Round>
          )}
          {phase === 'ready' && !top && !pile && (
            <Round label="Look again" onClick={() => act({ do: 'scan' })}>
              {SearchIcon}
            </Round>
          )}
        </div>
      </section>
      <button
        type="button"
        className={`side keep ${lean === 'keep' ? 'hot' : ''}`}
        aria-label="Keep it"
        title="Keep it"
        disabled={!top}
        onClick={() => swipe('keep')}
      >
        <span>{TickIcon}</span>
        {kept}
      </button>
    </main>
  )
}

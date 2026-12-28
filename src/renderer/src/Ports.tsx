import { useEffect, useRef, useState } from 'react'
import { listPorts, sidesOf, watts, type Port, type PortKind } from '../../shared/ports'
import type { State } from '../../shared/types'
import { act } from './hooks'
import { BoltIcon, DriveIcon, HeadphonesIcon, MonitorIcon, NetworkIcon } from './icons'

const FACES: Record<PortKind, { color: string; icon: React.ReactNode }> = {
  power: { color: 'green', icon: BoltIcon },
  usb: { color: 'blue', icon: DriveIcon },
  screen: { color: 'purple', icon: MonitorIcon },
  audio: { color: 'pink', icon: HeadphonesIcon },
  cable: { color: 'orange', icon: NetworkIcon }
}
const colorOf = (port: Port): string => `var(--color-${FACES[port.kind].color})`
const LAPTOP = { width: 298, height: 214 }
const DRAG_FROM = 6

function useSize(): [React.RefObject<HTMLDivElement | null>, { width: number; height: number }] {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const watcher = new ResizeObserver(([{ contentRect }]) =>
      setSize({ width: contentRect.width, height: contentRect.height })
    )
    watcher.observe(box.current!)
    return () => watcher.disconnect()
  }, [])
  return [box, size]
}

function Cables({
  sides,
  laptop
}: {
  sides: [Port[], Port[]]
  laptop: boolean
}): React.JSX.Element {
  const [box, { width, height }] = useSize()
  const scale = Math.min(1, (width - 90) / LAPTOP.width, (height - 40) / LAPTOP.height)
  const half = (LAPTOP.width / 2) * scale
  const tall = LAPTOP.height * scale
  const cable = (port: Port, side: number, i: number): React.JSX.Element => {
    const { length } = sides[side]
    const from = side ? width + 8 : -8
    const to = width / 2 + (side ? half : -half)
    const start = ((i + 0.5) / length) * height
    const end = height / 2 + ((i + 1) / (length + 1) - 0.5) * tall * 0.9
    const out = side ? 1 : -1
    return (
      <g key={port.id} className={port.on ? 'in' : ''} style={{ color: colorOf(port) }}>
        <rect className="hole" x={to - 6} y={end - 13} width="12" height="26" rx="5" />
        <path
          className="cable"
          pathLength="1"
          d={`M${from} ${start}C${(from + to) / 2} ${start} ${(from + to) / 2} ${end} ${to + out * 24} ${end}`}
        />
        <g className="plug" style={{ '--from': `${out * 22}px` } as React.CSSProperties}>
          <rect x={to + (side ? 2 : -36)} y={end - 14} width="34" height="28" rx="9" />
        </g>
      </g>
    )
  }
  return (
    <div className="machine" ref={box}>
      {width > 0 && (
        <svg width={width} height={height} aria-hidden="true">
          {sides.map((ports, side) => ports.map((port, i) => cable(port, side, i)))}
          <g transform={`translate(${width / 2 - half} ${height / 2 - tall / 2}) scale(${scale})`}>
            <rect width={LAPTOP.width} height={LAPTOP.height} rx="22" fill="#f5ecdf" />
            {laptop ? (
              <>
                {Array.from({ length: 40 }, (_, i) => (
                  <rect
                    key={i}
                    x={18 + (i % 10) * 26.5}
                    y={28 + Math.floor(i / 10) * 22}
                    width="22"
                    height="18"
                    rx="4"
                    fill="#201813"
                  />
                ))}
                <rect x="94" y="128" width="110" height="70" rx="12" fill="#d9ccba" />
              </>
            ) : (
              <>
                <circle cx="149" cy="107" r="66" fill="#201813" />
                <circle cx="149" cy="107" r="22" fill="#d9ccba" />
              </>
            )}
          </g>
        </svg>
      )}
    </div>
  )
}

export default function Ports({ state }: { state: State }): React.JSX.Element {
  const board = useRef<HTMLElement>(null)
  const from = useRef<{ x: number; y: number } | null>(null)
  const [held, setHeld] = useState<{ id: string; x: number; y: number } | null>(null)
  if (!state.ports) return <main className="ports" />
  const { battery } = state.ports
  const sides = sidesOf(listPorts(state.ports), state.portSides)
  const place = (id: string, side: number, at: number): void =>
    act({ do: 'place-port', id, side: side ? 1 : 0, at })

  const drop = (id: string, event: React.PointerEvent): void => {
    const box = board.current!.getBoundingClientRect()
    const side = event.clientX > box.x + box.width / 2 ? 1 : 0
    const others = sides[side].filter((port) => port.id !== id).length + 1
    const at = Math.floor(((event.clientY - box.y) / box.height) * others)
    place(id, side, Math.min(others - 1, Math.max(0, at)))
  }
  const key = (event: React.KeyboardEvent, id: string, side: number, at: number): void => {
    if (event.key === 'ArrowUp') place(id, side, at - 1)
    else if (event.key === 'ArrowDown') place(id, side, at + 1)
    else if (event.key === 'ArrowLeft' && side) place(id, 0, at)
    else if (event.key === 'ArrowRight' && !side) place(id, 1, at)
    else return
    event.preventDefault()
  }

  const block = (port: Port, side: number, i: number): React.JSX.Element => {
    const moving = held?.id === port.id
    return (
      <div
        key={port.id}
        className={`m port ${port.on ? 'on' : ''} ${moving ? 'moving' : ''}`}
        role="button"
        tabIndex={0}
        aria-label={[port.name, port.fact].filter(Boolean).join(', ')}
        aria-roledescription="movable port"
        title="Drag it to where it is on your PC"
        style={
          {
            '--c': colorOf(port),
            ...(moving && { translate: `${held.x}px ${held.y}px` })
          } as React.CSSProperties
        }
        onKeyDown={(event) => key(event, port.id, side, i)}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          from.current = { x: event.clientX, y: event.clientY }
        }}
        onPointerMove={(event) => {
          if (!from.current) return
          const x = event.clientX - from.current.x
          const y = event.clientY - from.current.y
          if (held || Math.hypot(x, y) > DRAG_FROM) setHeld({ id: port.id, x, y })
        }}
        onPointerUp={(event) => {
          if (held) drop(port.id, event)
          from.current = null
          setHeld(null)
        }}
        onPointerCancel={() => {
          from.current = null
          setHeld(null)
        }}
      >
        <h2>{port.name}</h2>
        <p>{port.fact}</p>
        {FACES[port.kind].icon}
      </div>
    )
  }

  const numbers: [string, string, string][] = battery
    ? [
        [
          `${Math.min(100, Math.round((battery.left / battery.full) * 100))}%`,
          battery.charging ? 'Charging' : battery.plugged ? 'Plugged in' : 'On battery',
          'green'
        ],
        [
          battery.rate === null ? '–' : watts(battery.rate),
          battery.plugged ? 'Going in' : 'Going out',
          'orange'
        ],
        [
          battery.designed
            ? `${Math.min(100, Math.round((battery.full / battery.designed) * 100))}%`
            : '–',
          'Battery health',
          'pink'
        ],
        [`${(battery.volts / 1000).toFixed(1)} V`, 'Battery', 'blue']
      ]
    : []
  return (
    <main className="ports">
      <section ref={board} aria-label="Ports">
        <div className="column">{sides[0].map((port, i) => block(port, 0, i))}</div>
        <Cables sides={sides} laptop={!!battery} />
        <div className="column">{sides[1].map((port, i) => block(port, 1, i))}</div>
      </section>
      {battery && (
        <div className="numbers">
          {numbers.map(([value, label, color]) => (
            <div key={label} style={{ '--c': `var(--color-${color})` } as React.CSSProperties}>
              {value}
              <small>{label}</small>
            </div>
          ))}
        </div>
      )}
    </main>
  )
}

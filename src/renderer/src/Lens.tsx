import { useEffect, useRef, useState } from 'react'
import type { Seen } from '../../shared/types'
import { act } from './hooks'
import { CloseIcon, CopyIcon, PenIcon } from './icons'

const ZOOM = 11
const MOVES: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1]
}

type Paint = CanvasRenderingContext2D

function usePicture(): [
  React.RefObject<HTMLCanvasElement | null>,
  (Seen & { paint: Paint }) | null
] {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [seen, setSeen] = useState<(Seen & { paint: Paint }) | null>(null)
  useEffect(() => {
    void window.api.seen().then((next) => {
      if (!next) return
      const image = new Image()
      image.onload = () => {
        const board = canvas.current
        if (!board) return
        board.width = image.naturalWidth
        board.height = image.naturalHeight
        const paint = board.getContext('2d', { willReadFrequently: true })!
        paint.drawImage(image, 0, 0)
        setSeen({ ...next, paint })
      }
      image.src = next.picture
    })
  }, [])
  return [canvas, seen]
}

export function Lens(): React.JSX.Element {
  const [canvas, seen] = usePicture()
  const [at, setAt] = useState<[number, number]>([innerWidth / 2, innerHeight / 2])
  const [from, setFrom] = useState<[number, number] | null>(null)
  const colour = seen?.what === 'colour'

  const pixels = (x: number, y: number, size: number): ImageData => {
    const { paint } = seen!
    const board = paint.canvas
    const left = Math.floor((x / innerWidth) * board.width)
    const top = Math.floor((y / innerHeight) * board.height)
    const half = Math.floor(size / 2)
    return paint.getImageData(left - half, top - half, size, size)
  }
  const hexAt = (x: number, y: number): string =>
    `#${[...pixels(x, y, 1).data.slice(0, 3)].map((n) => n.toString(16).padStart(2, '0')).join('')}`

  const finish = ([x, y]: [number, number]): void => {
    if (!seen) return
    if (colour) return act({ do: 'take-colour', hex: hexAt(x, y) })
    if (!from) return setFrom([x, y])
    const [left, top] = [Math.min(from[0], x), Math.min(from[1], y)]
    act({
      do: 'take-box',
      box: {
        x: left / innerWidth,
        y: top / innerHeight,
        width: Math.abs(from[0] - x) / innerWidth,
        height: Math.abs(from[1] - y) / innerHeight
      }
    })
  }

  useEffect(() => {
    const key = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') return act({ do: 'close-lens' })
      if (event.key === 'Enter') return finish(at)
      const move = MOVES[event.key]
      if (!move) return
      event.preventDefault()
      const by = event.shiftKey ? 20 : 1
      setAt([
        Math.min(innerWidth - 1, Math.max(0, at[0] + move[0] * by)),
        Math.min(innerHeight - 1, Math.max(0, at[1] + move[1] * by))
      ])
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })

  const [x, y] = at
  const cells = seen && colour ? pixels(x, y, ZOOM).data : null
  return (
    <div
      className="screen-lens"
      onPointerDown={(event) => !colour && setFrom([event.clientX, event.clientY])}
      onPointerMove={(event) => setAt([event.clientX, event.clientY])}
      onPointerUp={(event) => finish([event.clientX, event.clientY])}
    >
      <canvas ref={canvas} />
      {seen && !colour && (
        <i
          className="box"
          style={
            from
              ? {
                  left: Math.min(from[0], x),
                  top: Math.min(from[1], y),
                  width: Math.abs(from[0] - x),
                  height: Math.abs(from[1] - y)
                }
              : { left: x, top: y, width: 0, height: 0 }
          }
        />
      )}
      {cells && (
        <div
          className="loupe"
          style={{
            left: x > innerWidth - 200 ? x - 176 : x + 20,
            top: y > innerHeight - 230 ? y - 206 : y + 20
          }}
        >
          <span>
            {Array.from({ length: ZOOM * ZOOM }, (_, i) => (
              <i
                key={i}
                className={i === (ZOOM * ZOOM - 1) / 2 ? 'middle' : ''}
                style={{ background: `rgb(${cells.slice(i * 4, i * 4 + 3).join()})` }}
              />
            ))}
          </span>
          <b>{hexAt(x, y)}</b>
        </div>
      )}
    </div>
  )
}

export function Shot(): React.JSX.Element {
  const [canvas] = usePicture()
  const [pen, setPen] = useState(false)
  const drawing = useRef(false)
  const line = (event: React.PointerEvent, start: boolean): void => {
    const board = canvas.current!
    const paint = board.getContext('2d')!
    const scale = board.width / innerWidth
    const [x, y] = [event.clientX * scale, event.clientY * scale]
    if (start) {
      paint.strokeStyle = '#f2483a'
      paint.lineWidth = 5 * scale
      paint.lineCap = paint.lineJoin = 'round'
      paint.beginPath()
      paint.moveTo(x, y)
    }
    paint.lineTo(x, y)
    paint.stroke()
  }
  return (
    <div className={`shot-window ${pen ? 'drawing' : ''}`} {...(!pen && { 'data-drag': true })}>
      <canvas
        ref={canvas}
        onPointerDown={(event) => {
          if (!pen) return
          event.currentTarget.setPointerCapture(event.pointerId)
          drawing.current = true
          line(event, true)
        }}
        onPointerMove={(event) => drawing.current && line(event, false)}
        onPointerUp={() => (drawing.current = false)}
        onPointerCancel={() => (drawing.current = false)}
      />
      <div className="shot-keys">
        <button
          type="button"
          aria-label="Draw"
          title="Draw"
          aria-pressed={pen}
          onClick={() => setPen(!pen)}
        >
          {PenIcon}
        </button>
        <button
          type="button"
          aria-label="Copy"
          title="Copy"
          onClick={() => act({ do: 'copy-shot', picture: canvas.current!.toDataURL('image/png') })}
        >
          {CopyIcon}
        </button>
        <button
          type="button"
          aria-label="Close"
          title="Close"
          onClick={() => act({ do: 'close-shot' })}
        >
          {CloseIcon}
        </button>
      </div>
    </div>
  )
}

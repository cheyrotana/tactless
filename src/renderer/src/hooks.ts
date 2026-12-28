import { useEffect, useRef, useState } from 'react'
import type { Action } from '../../shared/types'

export const act = (action: Action): void => window.api.act(action)

/** Lets clicks through to the app below, except on parts marked with data-hit. */
export function useHit(active: boolean): void {
  const on = useRef(false)
  useEffect(() => {
    if (!active) return
    const tell = (next: boolean): void => {
      if (next === on.current) return
      on.current = next
      act({ do: 'hit', on: next })
    }
    const move = (event: MouseEvent): void =>
      tell(event.target instanceof Element && !!event.target.closest('[data-hit]'))
    const leave = (): void => tell(false)
    document.addEventListener('mousemove', move)
    document.documentElement.addEventListener('mouseleave', leave)
    return () => {
      document.removeEventListener('mousemove', move)
      document.documentElement.removeEventListener('mouseleave', leave)
    }
  }, [active])
}

const DRAG_FROM = 5

/** Moves the whole window. Pressing a button or a dial inside it never does. */
export function useDrag(active: boolean): boolean {
  const [dragging, setDragging] = useState(false)
  useEffect(() => {
    if (!active) return
    let from: PointerEvent | null = null
    let moving = false
    const tell = (phase: 'start' | 'move' | 'end', { screenX, screenY }: PointerEvent): void =>
      act({ do: 'drag', phase, x: Math.round(screenX), y: Math.round(screenY) })
    const down = (event: PointerEvent): void => {
      if (event.button || !(event.target instanceof Element)) return
      if (
        event.target.closest('button:not([data-drag]), [role=slider]') ||
        !event.target.closest('[data-drag]')
      )
        return
      from = event
    }
    const move = (event: PointerEvent): void => {
      if (!from) return
      if (!moving) {
        const far = Math.hypot(event.screenX - from.screenX, event.screenY - from.screenY)
        if (far < DRAG_FROM) return
        moving = true
        // Not before: it would also take the click away from what was pressed.
        document.documentElement.setPointerCapture(event.pointerId)
        setDragging(true)
        tell('start', from)
      }
      tell('move', event)
    }
    const up = (event: PointerEvent): void => {
      if (moving) tell('end', event)
      from = null
      moving = false
      setDragging(false)
    }
    addEventListener('pointerdown', down)
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    return () => {
      removeEventListener('pointerdown', down)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
    }
  }, [active])
  return dragging
}

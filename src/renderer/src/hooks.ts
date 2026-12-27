import { useEffect, useRef } from 'react'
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

import { useEffect, useState } from 'react'
import type { State } from '../../shared/types'
import { act } from './hooks'
import { BinIcon, ClockIcon, RecordIcon, SwitchIcon } from './icons'

export function Wall(): React.JSX.Element {
  return <div className="wall" />
}

const now = (): string =>
  new Date()
    .toLocaleString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    })
    .replaceAll(',', '')

export function MenuBar(): React.JSX.Element {
  const [time, setTime] = useState(now)
  useEffect(() => {
    const timer = setInterval(() => setTime(now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return (
    <div className="menu">
      <span>🍐</span>
      <b>Tactless</b>
      <span>File</span>
      <span>Edit</span>
      <span>View</span>
      <span>Window</span>
      <i>{time}</i>
    </div>
  )
}

export function Dock({ state }: { state: State }): React.JSX.Element {
  const taskbar = window.screen.height - window.screen.availHeight
  const icons = [
    {
      label: 'Tactless',
      color: 'tactless',
      icon: null,
      on: true,
      press: () => act({ do: 'window', what: 'show' })
    },
    {
      label: 'Music',
      color: 'pink',
      icon: RecordIcon,
      on: state.music?.playing,
      press: () => act({ do: 'music', what: 'toggle' })
    },
    {
      label: 'Timer',
      color: 'orange',
      icon: ClockIcon,
      on: state.timer.running,
      press: () => act({ do: 'timer' })
    },
    {
      label: 'Keep awake',
      color: 'purple',
      icon: SwitchIcon,
      on: state.awake.on,
      press: () => act({ do: 'awake' })
    },
    {
      label: 'Bin the Mac',
      color: 'bin',
      icon: BinIcon,
      on: false,
      press: () => act({ do: 'mac', to: 0 })
    }
  ]
  return (
    <>
      <div
        className="wall strip"
        data-hit
        style={{ height: taskbar, backgroundSize: `100vw ${window.screen.height}px` }}
      />
      <div className="dock" data-hit>
        {icons.map(({ label, color, icon, on, press }) => (
          <button
            key={label}
            type="button"
            className={`${color} ${on ? 'on' : ''}`}
            style={{ '--c': `var(--color-${color})` } as React.CSSProperties}
            aria-label={label}
            title={label}
            onClick={press}
          >
            {icon}
          </button>
        ))}
      </div>
    </>
  )
}

import { useEffect, useState } from 'react'
import type { State, View } from '../../shared/types'
import Island from './Island'
import { Dock, MenuBar, Wall } from './MacScreen'
import Panel from './Panel'
import Picker from './Picker'
import { Music, Timer } from './blocks'
import { useDrag, useHit } from './hooks'

export default function App({ view, first }: { view: View; first: State }): React.JSX.Element {
  const [state, setState] = useState(first)
  useEffect(() => window.api.onState(setState), [])
  useHit(view === 'island' || view === 'dock')
  useDrag(view === 'music' || view === 'timer')
  useEffect(() => {
    document.documentElement.classList.toggle('mac', state.mac > 0)
  }, [state.mac])

  switch (view) {
    case 'panel':
      return <Panel state={state} />
    case 'island':
      return <Island state={state} />
    case 'music':
      return <Music state={state} />
    case 'timer':
      return <Timer state={state} />
    case 'picker':
      return <Picker state={state} />
    case 'wall':
      return <Wall />
    case 'menu':
      return <MenuBar />
    case 'dock':
      return <Dock state={state} />
  }
}

import { useEffect, useState } from 'react'
import { PINNABLE, type Pinnable, type State, type View } from '../../shared/types'
import { AlertsBlock, AwayBlock, BluetoothBlock, EventBlock, ShelfBlock } from './Around'
import { Colour, Focus, Mixer, Read, Shots, Socket, Spaces, Top } from './Desk'
import { CodesBlock, EdgeBlock } from './Hands'
import Island from './Island'
import { Lens, Shot } from './Lens'
import Panel from './Panel'
import Picker from './Picker'
import { Battery, Lid, Off } from './Power'
import Clipboard from './Clipboard'
import Repos from './Repos'
import { Awake, Music, System, Timer, Volume } from './blocks'
import { useDrag, useHit } from './hooks'

const WIDGETS: Record<Pinnable, (props: { state: State }) => React.JSX.Element> = {
  music: Music,
  timer: Timer,
  volume: Volume,
  system: System,
  repos: Repos,
  clips: Clipboard,
  awake: Awake,
  battery: Battery,
  off: Off,
  lid: Lid,
  mixer: Mixer,
  top: Top,
  focus: Focus,
  colour: Colour,
  shot: Shots,
  read: Read,
  socket: Socket,
  spaces: Spaces,
  edge: EdgeBlock,
  codes: CodesBlock,
  shelf: ShelfBlock,
  event: EventBlock,
  away: AwayBlock,
  bluetooth: BluetoothBlock,
  alerts: AlertsBlock
}
const isWidget = (view: View): view is Pinnable => (PINNABLE as readonly View[]).includes(view)

export default function App({ view, first }: { view: View; first: State }): React.JSX.Element {
  const [state, setState] = useState(first)
  useEffect(() => window.api.onState(setState), [])
  useHit(view === 'island')
  useDrag(isWidget(view) || view === 'shot-window')
  if (isWidget(view)) {
    const Widget = WIDGETS[view]
    return (
      <div className="widget">
        <Widget state={state} />
      </div>
    )
  }
  switch (view) {
    case 'panel':
      return <Panel state={state} />
    case 'island':
      return <Island state={state} />
    case 'picker':
      return <Picker state={state} />
    case 'lens':
      return <Lens />
    case 'shot-window':
      return <Shot />
  }
}

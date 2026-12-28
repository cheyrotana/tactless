import { useEffect, useState } from 'react'
import { PINNABLE, type Pinnable, type State, type View } from '../../shared/types'
import { AlertsBlock, AwayBlock, BluetoothBlock, EventBlock, ShelfBlock } from './Around'
import { Colour, Focus, Mixer, Read, Shots, Socket, Spaces, Top } from './Desk'
import {
  CodesBlock,
  EarBlock,
  EdgeBlock,
  NumpadBlock,
  PadBlock,
  ShapesBlock,
  SoundsBlock,
  Wheel,
  WheelBlock
} from './Hands'
import Island from './Island'
import { Lens, Shot } from './Lens'
import { Dock, MenuBar, Wall } from './MacScreen'
import Panel from './Panel'
import Picker from './Picker'
import { Alarm, Battery, Dark, Lid, Off, Wifi } from './Power'
import Clipboard from './Clipboard'
import Repos from './Repos'
import { Awake, Music, RedButton, System, Timer, Volume } from './blocks'
import { useDrag, useHit } from './hooks'

const WIDGETS: Record<Pinnable, (props: { state: State }) => React.JSX.Element> = {
  music: Music,
  timer: Timer,
  volume: Volume,
  system: System,
  repos: Repos,
  clips: Clipboard,
  awake: Awake,
  mac: RedButton,
  battery: Battery,
  alarm: Alarm,
  off: Off,
  wifi: Wifi,
  lid: Lid,
  dark: Dark,
  mixer: Mixer,
  top: Top,
  focus: Focus,
  colour: Colour,
  shot: Shots,
  read: Read,
  socket: Socket,
  spaces: Spaces,
  pad: PadBlock,
  shapes: ShapesBlock,
  numpad: NumpadBlock,
  wheel: WheelBlock,
  edge: EdgeBlock,
  codes: CodesBlock,
  sounds: SoundsBlock,
  ear: EarBlock,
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
  useHit(view === 'island' || view === 'dock')
  useDrag(isWidget(view) || view === 'shot-window')
  useEffect(() => {
    document.documentElement.classList.toggle('mac', state.mac > 0)
  }, [state.mac])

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
    case 'wheel-window':
      return <Wheel state={state} />
    case 'shot-window':
      return <Shot />
    case 'wall':
      return <Wall />
    case 'menu':
      return <MenuBar />
    case 'dock':
      return <Dock state={state} />
  }
}

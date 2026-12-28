import type { Ports, PortSides } from './types'

export type PortKind = 'power' | 'usb' | 'screen' | 'audio' | 'cable'
export type Port = { id: string; kind: PortKind; name: string; fact: string; on: boolean }

const USB_SPEEDS = ['USB 1.1', 'USB 1.1', 'USB 2.0', '5 Gb/s', '10 Gb/s']
const OUTPUTS: Record<number, string> = { 0: 'VGA', 4: 'DVI', 5: 'HDMI', 10: 'DisplayPort' }

export const watts = (milliwatts: number): string => {
  const value = milliwatts / 1000
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} W`
}
const bits = (speed: number): string =>
  speed >= 1e9 ? `${speed / 1e9} Gb/s` : `${speed / 1e6} Mb/s`

export function listPorts({ battery, usb, screens, audio, cable }: Ports): Port[] {
  const list: Port[] = []
  if (battery) {
    const { plugged, charging, rate } = battery
    const fact = !plugged ? '' : charging && rate ? `${watts(rate)} in` : 'Full'
    list.push({ id: 'power', kind: 'power', name: 'Charger', fact, on: plugged })
  }
  for (const { id, c, device } of usb) {
    const name = device?.name || (c ? 'USB-C' : 'USB')
    const fact = device ? (USB_SPEEDS[device.speed] ?? '') : ''
    list.push({ id, kind: 'usb', name, fact, on: !!device })
  }
  screens.forEach(({ name, output, width, height, hertz }, i) =>
    list.push({
      id: `screen${i}`,
      kind: 'screen',
      name: name || OUTPUTS[output] || 'Monitor',
      fact: `${width} × ${height} · ${hertz} Hz`,
      on: true
    })
  )
  if (!screens.length)
    list.push({ id: 'screen0', kind: 'screen', name: 'Monitor', fact: '', on: false })
  if (audio)
    list.push({
      id: 'audio',
      kind: 'audio',
      name: audio.plugged ? 'Headphones' : 'Audio',
      fact: '',
      on: audio.plugged
    })
  if (cable) {
    const fact = cable.plugged ? bits(cable.speed) : ''
    list.push({ id: 'cable', kind: 'cable', name: 'Network', fact, on: cable.plugged })
  }
  return list
}

/** Ports the user has not placed yet go to the emptier side. */
export function sidesOf(list: Port[], saved: PortSides): [Port[], Port[]] {
  const sides = saved.map((ids) =>
    ids.flatMap((id) => list.find((port) => port.id === id) ?? [])
  ) as [Port[], Port[]]
  for (const port of list)
    if (!saved.flat().includes(port.id)) sides[sides[1].length < sides[0].length ? 1 : 0].push(port)
  return sides
}

/** Moves one port to a place on a side, and gives back where all of them are. */
export function movePort(sides: PortSides, id: string, side: 0 | 1, at: number): PortSides {
  const next = sides.map((ids) => ids.filter((each) => each !== id)) as PortSides
  next[side].splice(Math.max(0, at), 0, id)
  return next
}

export type Change = { port: Port; plugged: boolean }

/** What was plugged in or pulled out between two looks. */
export function changesIn(before: Ports, now: Ports): Change[] {
  const old = listPorts(before)
  const list = listPorts(now)
  const was = new Map(old.map((port) => [port.id, port]))
  const isNow = new Set(list.map(({ id }) => id))
  return [
    ...list
      .filter((port) => port.on !== (was.get(port.id)?.on ?? false))
      .map((port) => ({ port: port.on ? port : (was.get(port.id) ?? port), plugged: port.on })),
    ...old
      .filter((port) => port.on && !isNow.has(port.id))
      .map((port) => ({ port, plugged: false }))
  ]
}

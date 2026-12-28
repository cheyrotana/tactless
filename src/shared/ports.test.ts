import { expect, test } from 'vitest'
import { changesIn, listPorts, movePort, sidesOf } from './ports'
import type { Ports } from './types'

const laptop: Ports = {
  battery: {
    plugged: true,
    charging: true,
    left: 5918,
    full: 19294,
    designed: 40466,
    rate: 12100,
    volts: 11782
  },
  usb: [
    { id: 'hub:1', c: false, device: null },
    { id: 'hub:2', c: true, device: { name: 'Extreme SSD', kind: 'USB', speed: 4, hub: false } }
  ],
  screens: [],
  audio: null,
  cable: { plugged: true, speed: 1e9 }
}
const names = (ports: Ports) => listPorts(ports).map(({ name, fact }) => `${name}|${fact}`)

test('lists what this PC has, and leaves out what Windows cannot tell', () => {
  expect(names(laptop)).toEqual([
    'Charger|12 W in',
    'USB|',
    'Extreme SSD|10 Gb/s',
    'Monitor|',
    'Network|1 Gb/s'
  ])
  expect(names({ ...laptop, battery: null })[0]).toBe('USB|')
  const screen = { name: 'LG', output: 5, width: 3840, height: 2160, hertz: 60 }
  expect(names({ ...laptop, screens: [screen] })[3]).toBe('LG|3840 × 2160 · 60 Hz')
})

test('a full battery is not said to be charging', () => {
  const battery = { ...laptop.battery!, charging: false, rate: 0 }
  expect(names({ ...laptop, battery })[0]).toBe('Charger|Full')
})

test('new ports fill both sides, and a moved one stays where it was put', () => {
  const list = listPorts(laptop)
  const ids = (sides: ReturnType<typeof sidesOf>) => sides.map((side) => side.map(({ id }) => id))
  const first = ids(sidesOf(list, [[], []]))
  expect(first).toEqual([
    ['power', 'hub:2', 'cable'],
    ['hub:1', 'screen0']
  ])
  const moved = movePort(first as [string[], string[]], 'cable', 1, 0)
  expect(moved).toEqual([
    ['power', 'hub:2'],
    ['cable', 'hub:1', 'screen0']
  ])
  expect(ids(sidesOf(list, moved))).toEqual(moved)
  expect(ids(sidesOf(list.slice(1), moved))[0]).toEqual(['hub:2'])
})

test('says what was plugged in, and names what was pulled out', () => {
  const unplugged: Ports = {
    ...laptop,
    battery: { ...laptop.battery!, plugged: false, charging: false },
    usb: [laptop.usb[0], { id: 'hub:2', c: true, device: null }]
  }
  const said = (a: Ports, b: Ports) => changesIn(a, b).map((c) => [c.port.name, c.plugged])
  expect(said(laptop, laptop)).toEqual([])
  expect(said(laptop, unplugged)).toEqual([
    ['Charger', false],
    ['Extreme SSD', false]
  ])
  expect(said(unplugged, laptop)).toEqual([
    ['Charger', true],
    ['Extreme SSD', true]
  ])
  const screen = { name: 'LG', output: 5, width: 1, height: 1, hertz: 60 }
  const two = { ...laptop, screens: [screen, { ...screen, name: 'Dell' }] }
  expect(said(two, { ...laptop, screens: [screen] })).toEqual([['Dell', false]])
})

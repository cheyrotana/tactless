import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PORT = 9333
const shots = process.argv[2]
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const electron = createRequire(import.meta.url)('electron')
const child = spawn(
  electron,
  [
    '.',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tactless-'))}`
  ],
  { stdio: 'inherit' }
)

const limit = setTimeout(() => {
  console.error('FAIL took longer than a minute')
  child.kill()
  process.exit(1)
}, 60_000)

const targets = async () => (await fetch(`http://127.0.0.1:${PORT}/json`)).json()
const views = async () =>
  (await targets()).map((t) => new URL(t.url).searchParams.get('view')).sort()

async function connect(view) {
  for (let i = 0; i < 50; i++) {
    const found = await targets().catch(() => [])
    const target = found.find((t) => t.url.endsWith(`view=${view}`))
    if (target) return attach(target)
    await wait(200)
  }
  throw new Error(`No ${view} window`)
}

async function attach(target) {
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((done) => (socket.onopen = done))
  const waiting = new Map()
  let id = 0
  socket.onmessage = ({ data }) => {
    const reply = JSON.parse(data)
    waiting.get(reply.id)?.(reply)
    waiting.delete(reply.id)
  }
  socket.onclose = () => {
    for (const done of waiting.values()) done({ result: { result: {} } })
  }
  const call = (method, params = {}) =>
    new Promise((done) => {
      waiting.set(++id, done)
      socket.send(JSON.stringify({ id, method, params }))
    })
  const run = async (expression) => {
    const { result } = await call('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception.description)
    return result.result.value
  }
  const mouse = (type, x, y, buttons = 1) =>
    call('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 })
  return {
    run,
    mouse,
    state: () => run('window.api.state()'),
    press: async (label) => {
      await run(`document.querySelector('[aria-label="${label}"]:is(button)').click()`)
      await wait(250)
    },
    key: async (key) => {
      await call('Input.dispatchKeyEvent', { type: 'keyDown', key })
      await call('Input.dispatchKeyEvent', { type: 'keyUp', key })
      await wait(150)
    },
    box: (selector) =>
      run(`(() => { const r = document.querySelector('${selector}').getBoundingClientRect()
        return { x: r.x, y: r.y, w: r.width, h: r.height } })()`),
    shot: async (name) => {
      if (!shots) return
      mkdirSync(shots, { recursive: true })
      const { result } = await call('Page.captureScreenshot')
      writeFileSync(join(shots, `${name}.png`), Buffer.from(result.data, 'base64'))
    }
  }
}

let failed = 0
function check(name, ok, detail = '') {
  if (!ok) failed++
  console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(detail))
}

try {
  const panel = await connect('panel')
  const island = await connect('island')
  await wait(2500)
  let state = await panel.state()
  check('volume is read from Windows', state.volume?.level >= 0, state.volume)
  check('system numbers are real', state.system.memory > 0 && state.system.disk > 0, state.system)
  await panel.shot('panel')
  await island.shot('island-quiet')

  const dial = await panel.box('.dial')
  const middle = [dial.x + dial.w / 2, dial.y + dial.h / 2]
  await panel.mouse('mousePressed', middle[0], dial.y + 20)
  for (let i = 0; i <= 8; i++) await panel.mouse('mouseMoved', middle[0] + i * 12, middle[1])
  await panel.mouse('mouseReleased', middle[0] + 96, middle[1])
  await wait(1300)
  state = await panel.state()
  check('turning the dial sets 15 minutes and starts', state.timer.minutes === 15, state.timer)
  check('the timer counts down', state.timer.running && state.timer.left < 900, state.timer)
  await island.shot('island-note')
  await wait(2500)
  await island.shot('island-small')
  check('the island stays on the timer', await island.run("island.className === 'small'"))
  await panel.run("document.querySelector('.dial').focus()")
  await panel.key(' ')
  check('space pauses the timer', !(await panel.state()).timer.running)
  await panel.key('ArrowUp')
  check('an arrow key moves the dial', (await panel.state()).timer.minutes === 16)

  await panel.press('Keep awake')
  check('keep awake turns on', (await panel.state()).awake)
  await panel.press('System')
  check('system turns off', !(await panel.state()).system.on)
  await panel.shot('panel-changed')
  await panel.press('System')
  await panel.press('Keep awake')

  await panel.run("document.querySelectorAll('.pin').forEach((pin) => pin.click())")
  const music = await connect('music')
  const timer = await connect('timer')
  await wait(900)
  await music.shot('widget-music')
  await timer.shot('widget-timer')
  check('both widgets open', (await views()).join() === 'island,music,panel,timer', await views())
  await timer.press('Take off the desktop')
  await wait(400)
  check('a widget can be taken off', !(await views()).includes('timer'), await views())

  await island.run(
    "island.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body }))"
  )
  await wait(800)
  check('pointing at the island opens it', await island.run("island.className.startsWith('open')"))
  await island.shot('island-open')
  await island.run(
    "island.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }))"
  )

  await panel.press('Do not press')
  await wait(500)
  check('first press makes a Mac window', (await panel.state()).mac === 1)
  check('the joke is shown', await panel.run("!!document.querySelector('dialog[open]')"))
  await panel.shot('mac-window')
  await panel.run("document.querySelector('dialog .go').click()")
  await wait(200)
  await panel.press('Do not press')
  const dock = await connect('dock')
  await wait(1500)
  check('second press covers the screen', (await views()).join().includes('dock'), await views())
  await dock.shot('mac-dock')
  await (await connect('menu')).shot('mac-menu')
  await island.shot('mac-island')
  if (shots) await wait(Number(process.env.HOLD ?? 0))
  await dock.press('Bin the Mac')
  await wait(500)
  check('the bin brings Windows back', (await panel.state()).mac === 0)
  check('no Mac window is left', !/wall|menu|dock/.test((await views()).join()), await views())
} catch (error) {
  failed++
  console.error(error)
} finally {
  clearTimeout(limit)
  child.kill()
}
console.log(failed ? `${failed} failed` : 'All passed')
process.exit(failed ? 1 : 0)

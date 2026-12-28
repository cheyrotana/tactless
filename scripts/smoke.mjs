import { execFileSync, spawn } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const PARTS = ['controls', 'desktop', 'desk', 'hands']
const part = process.env.SMOKE_PART
const shots = process.argv[2]
if (!part) {
  const codes = []
  const waiting = [...PARTS]
  const next = async () => {
    while (waiting.length) {
      const name = waiting.shift()
      const one = spawn(process.execPath, [...process.execArgv, ...process.argv.slice(1)], {
        stdio: 'inherit',
        env: { ...process.env, SMOKE_PART: name }
      })
      codes.push((await once(one, 'exit'))[0])
    }
  }
  await Promise.all([next(), next()])
  process.exit(codes.some(Boolean) ? 1 : 0)
}

let failed = 0
const PORT = 9333 + PARTS.indexOf(part)
const started = Date.now()
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const electron = createRequire(import.meta.url)('electron')
const sandbox = mkdtempSync(join(tmpdir(), 'tactless-files-'))
const put = (name, megabytes) => {
  const path = join(sandbox, name)
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, Buffer.alloc(megabytes * 1024 * 1024, name.includes('film') ? 1 : 2))
  return path
}
const film = put('Downloads/film.mp4', 7)
const filmCopy = put('Downloads/film (1).mp4', 7)
const secondCopy = put('Desktop/film (2).mp4', 7)
const cache = put('Local/pip/Cache/wheel.bin', 24)
for (const name of ['HRM/api', 'HRM/mobile', 'tidy']) {
  put(`Code/${name}/a.txt`, 0)
  execFileSync('git', ['init', '-q', '-b', 'dev', join(sandbox, 'Code', name)])
}
const git = (repo, ...args) =>
  execFileSync('git', ['-C', join(sandbox, 'Code', repo), ...args], { encoding: 'utf8' })
git('tidy', 'add', '.')
git('tidy', '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'first')
const pushed = git('tidy', 'rev-parse', 'HEAD').trim()
git('tidy', 'update-ref', 'refs/remotes/origin/dev', pushed)
const trainer = join(sandbox, `tactless-${part}.exe`)
function train() {
  copyFileSync(join(process.env.SystemRoot, 'System32', 'PING.EXE'), trainer)
  return spawn(trainer, ['-n', '120', '127.0.0.1'], { stdio: 'ignore' })
}
const training = part === 'controls' ? train() : null
const board = join(sandbox, 'clipboard.txt')
writeFileSync(board, '')
put('Documents/project/package.json', 0)
put('Documents/project/Downloads/film (3).mp4', 7)

const profile = mkdtempSync(join(tmpdir(), 'tactless-'))
const child = spawn(
  electron,
  [
    '.',
    `--remote-debugging-port=${PORT}`,
    '--disable-features=CalculateNativeWinOcclusion',
    '--disable-renderer-backgrounding',
    '--use-fake-device-for-media-stream',
    `--user-data-dir=${profile}`
  ],
  { stdio: 'inherit', env: { ...process.env, TACTLESS_SANDBOX: sandbox } }
)

const limit = setTimeout(() => {
  console.error('FAIL', part, 'got stuck')
  child.kill()
  process.exit(1)
}, 80_000)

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
    if (reply.method === 'Runtime.exceptionThrown') {
      failed++
      const { exception, text } = reply.params.exceptionDetails
      console.error('FAIL', part, 'page error:', exception?.description ?? text)
    }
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
  await call('Runtime.enable')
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
    drop: async (files, x, y) => {
      const data = { items: [], files, dragOperationsMask: 1 }
      for (const type of ['dragEnter', 'dragOver', 'drop'])
        await call('Input.dispatchDragEvent', { type, x, y, data })
    },
    state: () => run('window.api.state()'),
    press: async (label) => {
      const found = `document.querySelector('[aria-label="${label}"]:is(button)')`
      for (let i = 0; i < 30 && !(await run(`!!${found}`)); i++) await wait(100)
      if (!(await run(`!!${found}`)))
        throw new Error(`No ${label} button on: ${await run('document.body.innerText')}`)
      await run(`${found}.click()`)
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
    picture: async () => Buffer.from((await call('Page.captureScreenshot')).result.data, 'base64'),
    shot: async (name) => {
      if (!shots) return
      mkdirSync(shots, { recursive: true })
      const { result } = await call('Page.captureScreenshot')
      writeFileSync(join(shots, `${name}.png`), Buffer.from(result.data, 'base64'))
    }
  }
}

function check(name, ok, detail = '') {
  if (!ok) failed++
  const at = `${((Date.now() - started) / 1000).toFixed(1)}s`.padStart(6)
  console.log(ok ? 'ok  ' : 'FAIL', part, at, name, ok ? '' : JSON.stringify(detail))
}

const back = async (panel) => {
  await panel.run("document.querySelector('.back')?.click()")
  await wait(200)
}

async function openTool(panel, name) {
  await back(panel)
  await panel.run(`document.querySelector('[aria-label="All tools"]')?.click()`)
  await wait(200)
  await panel.run(`(document.querySelector('[aria-label="Open ${name}"]') ??
    document.querySelector('.tile [aria-label="${name}"]')).click()`)
  await wait(300)
}

const home = async (panel) => {
  await back(panel)
  await panel.run(`document.querySelector('[aria-label="Fewer tools"]')?.click()`)
  await wait(200)
}

async function controls(panel, island) {
  let state = await panel.state()
  check('volume is read from Windows', state.volume?.level >= 0, state.volume)
  check('system numbers are real', state.system.memory > 0 && state.system.disk > 0, state.system)
  for (let i = 0; i < 80 && !state.system.network; i++) {
    await wait(100)
    state = await panel.state()
  }
  const { gpu, network, busiest, biggest } = state.system
  check(
    'network and the busiest programs are real',
    network?.speed >= 0 && !!busiest?.name && biggest?.size > 1e6 && (gpu === null || gpu <= 100),
    state.system
  )
  const place = () =>
    panel.run(
      '[outerWidth, outerHeight, screen.availLeft + screen.availWidth - screenX - outerWidth, screen.availTop + screen.availHeight - screenY - outerHeight]'
    )
  const placed = await place()
  for (let i = 0; i < 4; i++) {
    await panel.run("window.api.act({ do: 'window', what: 'hide' })")
    await wait(120)
    await panel.run("window.api.act({ do: 'open', tool: null })")
    await wait(180)
  }
  const later = await place()
  check(
    'the panel stays in the right corner',
    later.slice(2).every((gap) => gap > 4 && gap < 16),
    later
  )
  check('and keeps its size', placed.join() === later.join(), [placed, later])
  await panel.shot('panel')
  await panel.press('Minimize')
  await wait(200)
  check(
    'the panel can be minimized',
    (await panel.run('document.visibilityState')) === 'hidden' && child.exitCode === null
  )
  await panel.run("window.api.act({ do: 'open', tool: null })")
  await wait(300)
  await island.shot('island-quiet')

  await openTool(panel, 'Timer')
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
  check(
    'the island leaves the timer out',
    !(await island.run("!!document.querySelector('.row i')"))
  )
  await panel.press('Put on the island')
  await wait(500)
  await island.shot('island-small')
  check(
    'until it is added',
    await island.run("/\\d:\\d\\d/.test(document.querySelector('.small i')?.textContent)")
  )
  await panel.run("document.querySelector('.dial').focus()")
  await panel.key(' ')
  check('space pauses the timer', !(await panel.state()).timer.running)
  await panel.key('ArrowUp')
  check('an arrow key moves the dial', (await panel.state()).timer.minutes === 16)

  await home(panel)
  await panel.press('Keep awake')
  check('keep awake turns on', (await panel.state()).awake.on)
  await openTool(panel, 'Computer')
  await panel.press('Computer')
  check('system turns off', !(await panel.state()).system.on)
  await panel.shot('panel-changed')
  await panel.press('Computer')
  await openTool(panel, 'Keep awake')
  await panel.press('Keep awake')
  await panel.run('document.querySelector(\'[aria-label="How long"]\').focus()')
  for (let i = 0; i < 4; i++) await panel.key('ArrowDown')
  state = await panel.state()
  check('the bar sets how long', !state.awake.on && state.awake.minutes === 60, state.awake)
  await panel.press('Keep awake')
  state = await panel.state()
  check('and it counts down from there', state.awake.on && state.awake.left === 60, state.awake)

  await panel.press('Until an app closes')
  const picker = await connect('picker')
  const type = (text) =>
    picker.run(`(() => {
      const input = document.querySelector('input')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '${text}')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })()`)
  const ready = () =>
    picker.run("document.visibilityState === 'visible' && !!document.querySelector('.found div')")
  for (let i = 0; i < 60 && !(await ready()); i++) await wait(100)
  await wait(400)
  await picker.shot('picker-apps')
  await type('tactless-contr')
  const first = () => picker.run("document.querySelector('.found div')?.textContent ?? ''")
  for (let i = 0; i < 60 && !(await first()).includes('tactless-controls'); i++) await wait(100)
  await picker.key('Enter')
  await wait(300)
  state = await panel.state()
  check('it can wait for an app', state.awake.app === 'tactless-controls', state.awake)
  await panel.shot('panel-awake')
  await wait(1700)
  check('and stays on while that runs', (await panel.state()).awake.on)
  training.kill()
  for (let i = 0; i < 40 && (await panel.state()).awake.on; i++) await wait(100)
  check('then turns itself off', !(await panel.state()).awake.on)

  for (const text of ['npm run dev', 'https://github.com/cheyrotana/tactless', 'git status']) {
    writeFileSync(board, text)
    await wait(350)
  }
  state = await panel.state()
  check(
    'what is copied is kept, newest first',
    state.clips.list.map((clip) => clip.text.slice(0, 5)).join() === 'git s,https,npm r',
    state.clips
  )
  const work = async () => Object.keys((await panel.state()).repos.work).length
  for (let i = 0; i < 60 && (await work()) < 3; i++) await wait(100)
  state = await panel.state()
  check(
    'repos are found, with what changed in them',
    state.repos.list.length === 3 &&
      Object.values(state.repos.work).every(({ branch }) => branch === 'dev') &&
      state.repos.work[join(sandbox, 'Code', 'HRM', 'api')].changed === 1,
    state.repos
  )
  await openTool(panel, 'Repos')
  await panel.run("document.querySelector('.knob').focus()")
  await panel.key('ArrowDown')
  check('the knob picks the next repo', (await panel.state()).repos.at === 1)
  await wait(700)
  await panel.shot('panel-more')

  await panel.press('Search repos')
  await wait(500)
  await type('hrm mob')
  await wait(150)
  await picker.shot('picker-repos')
  const way = (await panel.state()).repos.ways[1]
  await picker.key('Tab')
  await picker.key('Enter')
  await wait(300)
  const wrote = join(sandbox, 'opened.txt')
  check(
    'searching opens the right repo in the chosen app',
    existsSync(wrote) &&
      readFileSync(wrote, 'utf8') === `${way} ${join(sandbox, 'Code/HRM/mobile')}\n`,
    existsSync(wrote) && readFileSync(wrote, 'utf8')
  )
  await panel.press('Unsaved work')
  await wait(400)
  await picker.shot('picker-work')
  const rows = await picker.run(
    "[...document.querySelectorAll('.found div')].map((r) => r.innerText)"
  )
  check(
    'unsaved work lists only the repos that have some',
    rows.length === 2 && rows.every((row) => row.includes('1 changed')),
    rows
  )
  await picker.key('Escape')
  await openTool(panel, 'Clipboard')
  await panel.press('Search the clipboard')
  await wait(400)
  await picker.shot('picker-clips')
  await picker.key('ArrowDown')
  await picker.key('ArrowDown')
  await picker.key('Enter')
  await wait(300)
  check('an old copy can be copied again', readFileSync(board, 'utf8') === 'npm run dev')
  writeFileSync(board, [film, filmCopy].map((file) => pathToFileURL(file)).join('\n'))
  await wait(400)
  const { list } = (await panel.state()).clips
  check(
    'copied files are kept too',
    list[0].kind === 'files' && list[0].text === 'film.mp4, film (1).mp4',
    list
  )
  await panel.shot('panel-files')
  writeFileSync(board, 'something else')
  await wait(350)
  await panel.run("document.querySelectorAll('.clips button')[1].click()")
  await wait(300)
  check('and can be copied again', readFileSync(board, 'utf8').split('\n').length === 2)
  await panel.press('Forget everything')
  check('and all of it forgotten', (await panel.state()).clips.list.length === 0)
}

async function desk(panel, island) {
  const state = async () => (await panel.state()).desk
  const until = async (ok) => {
    for (let i = 0; i < 100; i++) {
      const now = await state()
      if (ok(now)) return now
      await wait(100)
    }
    return state()
  }
  writeFileSync(join(sandbox, 'screen.png'), await panel.picture())
  await openTool(panel, 'Port finder')

  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  await panel.run(`(() => {
    const input = document.querySelector('.socket input')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '${port}')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  let now = await until(({ port: found }) => found?.number === port)
  check('the program on a port is found', now.port?.id === process.pid, now.port)
  server.close()

  await openTool(panel, 'Focus')
  now = await until(({ open }) => open.length)
  if (now.open.length) {
    const [{ name, title }] = now.open
    await panel.press(`Keep ${title} open`)
    now = await until(({ keep }) => keep.length)
    check('an app can be chosen to stay open in Focus', now.keep[0]?.name === name, now)
    await wait(400)
    await panel.shot('focus-keep')
    await panel.press(`Keep ${title} open`)
    check('and let go again', !(await until(({ keep }) => !keep.length)).keep.length)
  }

  await openTool(panel, 'Workspaces')
  await panel.press('Save the open windows here')
  now = await until(({ spaces }) => spaces[0].length)
  if (now.spaces[0].length) {
    check('the open windows are saved as a workspace', true)
    await panel.shot('desk-on')
    await panel.press('Forget workspace 1')
    check('and forgotten', !(await state()).spaces[0].length)
  }

  await openTool(panel, 'Pick a colour')
  await panel.press('Copy a colour from the screen')
  let lens = await connect('lens')
  await until(({ lens: open }) => open === 'colour')
  for (let i = 0; i < 60 && !(await lens.run("!!document.querySelector('.loupe b')")); i++)
    await wait(100)
  await lens.shot('lens-colour')
  const hex = await lens.run("document.querySelector('.loupe b').textContent")
  await lens.key('Enter')
  now = await until(({ colour }) => colour)
  check('a colour is copied', now.colour === hex && readFileSync(board, 'utf8') === hex, [hex, now])
  await island.shot('island-colour')

  const box = async (label) => {
    await until(({ lens: open }) => !open)
    await panel.press(label)
    lens = await connect('lens')
    for (let i = 0; i < 60 && !(await lens.run("!!document.querySelector('.box')")); i++)
      await wait(100)
    const [w, h] = await lens.run('[innerWidth, innerHeight]')
    await lens.mouse('mousePressed', 4, 4)
    await lens.mouse('mouseMoved', w * 0.3, h * 0.4)
    await lens.shot(`lens-${label.split(' ')[0].toLowerCase()}`)
    await lens.mouse('mouseReleased', w * 0.6, h * 0.7)
  }
  await openTool(panel, 'Copy text')
  await box('Copy text from the screen')
  for (let i = 0; i < 100 && !/awake/i.test(readFileSync(board, 'utf8')); i++) await wait(100)
  const text = readFileSync(board, 'utf8')
  check('text on the screen is copied', /Music/.test(text) && /awake/i.test(text), text)

  await openTool(panel, 'Screenshot')
  await box('Pin a part of the screen')
  now = await until(({ shots }) => shots === 1)
  check('a part of the screen is pinned', now.shots === 1, now.shots)
  const shot = await connect('shot-window')
  await shot.press('Draw')
  await shot.mouse('mousePressed', 60, 60)
  await shot.mouse('mouseMoved', 160, 120)
  await shot.mouse('mouseReleased', 160, 120)
  await shot.shot('shot-window')
  await shot.press('Copy')
  await wait(200)
  check('and can be copied', /^picture \d/.test(readFileSync(board, 'utf8')))
  await shot.run("document.querySelector('[aria-label=Close]').click()")
  check('and closed', (await until(({ shots }) => !shots)).shots === 0)
  await panel.press('Pin a part of the screen')
  lens = await connect('lens')
  await wait(400)
  await lens.key('Escape')
  check('Escape closes the screen picture', !(await until(({ lens: open }) => !open)).lens)
}

async function around(panel, island) {
  const state = async () => (await panel.state()).around
  const until = async (ok) => {
    for (let i = 0; i < 60 && !ok(await state()); i++) await wait(100)
    return state()
  }
  const at = new Date(Date.now() + 8 * 60_000).toISOString().replace(/[-:]|\.\d+/g, '')
  writeFileSync(
    join(sandbox, 'calendar.ics'),
    `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:1\r\nSUMMARY:Networking class\r\nDTSTART:${at}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`
  )
  await island.run("document.querySelector('#island').click()")
  await wait(500)
  check(
    'the shelf is on the island before it holds anything',
    await island.run("!!document.querySelector('.shelf-empty')")
  )
  await island.shot('island-shelf-empty')
  const spot = await island.box('.shelf-empty')
  await island.drop([film, filmCopy, join(sandbox, 'gone.txt')], spot.x + 40, spot.y + 20)
  let now = await until(({ shelf }) => shelf.length)
  check(
    'files dropped on the island wait on the shelf, and missing ones do not',
    now.shelf.length === 2,
    now.shelf
  )

  await island.run("document.querySelector('#island').click()")
  await wait(300)
  await panel.run("window.api.act({ do: 'calendar', link: 'https://example.test/me.ics' })")
  now = await until(({ event }) => event)
  check('the next event is found', now.event?.title === 'Networking class', now)
  let said = ''
  for (let i = 0; i < 40 && !/Networking/.test(said); i++) {
    said = await island.run("document.querySelector('#island').innerText")
    await wait(50)
  }
  check('and the island says it', /Networking class[^]*8 min/.test(said), said)
  await island.shot('island-event')

  await openTool(panel, 'Lock when I leave')
  await island.run(`(() => {
    const devices = navigator.mediaDevices
    const ask = devices.getUserMedia.bind(devices)
    window.asked = 0
    devices.getUserMedia = async (what) => {
      if (++window.asked === 1) throw new DOMException('Busy', 'NotReadableError')
      return ask(what)
    }
  })()`)
  await panel.press('Lock when I walk away')
  for (let i = 0; i < 60 && (await island.run('window.asked')) < 2; i++) await wait(100)
  await wait(500)
  check('a busy camera is asked again', (await island.run('window.asked')) >= 2)
  now = await state()
  check('the camera is watched without locking', now.away.on && !now.away.seen, now.away)
  await panel.shot('around-on')
  await panel.press('Lock when I walk away')

  writeFileSync(join(sandbox, 'Downloads', 'notes.pdf'), Buffer.alloc(3000))
  said = ''
  for (let i = 0; i < 60 && !/notes/.test(said); i++) {
    said = await island.run("document.querySelector('#island').innerText")
    await wait(50)
  }
  check('a finished download is told', /notes\.pdf/.test(said), said)
  await wait(3500)
  await island.run("document.querySelector('#island').click()")
  await wait(600)
  await island.shot('island-shelf')
  await openTool(panel, 'Shelf')
  await panel.press('Empty the shelf')
  check('the shelf can be emptied', !(await state()).shelf.length)
  await openTool(panel, 'Next event')
  await panel.press('Forget the calendar')
  check('the calendar can be forgotten', (await state()).calendar === 'none')
}

async function hands(panel, island) {
  const state = async () => (await panel.state()).hands
  const { on } = await state()
  check('nothing listens until it is asked to', !Object.values(on).some(Boolean), on)

  const names = ['Edges', 'Short codes']
  const turnAll = async () => {
    await home(panel)
    await panel.press('All tools')
    for (const name of names) await panel.press(name)
  }
  await turnAll()
  let now = await state()
  check('all of them turn on', Object.values(now.on).filter(Boolean).length === names.length, now)

  const type = (label, text) =>
    panel.run(`(() => {
      const input = document.querySelector('[aria-label="${label}"]:is(input)')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '${text}')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })()`)
  await openTool(panel, 'Short codes')
  await type('Code', ';hi')
  await type('Text', 'Hello there')
  await panel.press('Save')
  now = await state()
  check('a short code is kept', now.codes.join() === ';hi,Hello there', now.codes)
  await wait(400)
  await panel.shot('hands-on')

  await openTool(panel, 'Short codes')
  await panel.press('Forget ;hi')
  check('a code can be forgotten', !(await state()).codes.length)
  await turnAll()
  check('and all turn off again', !Object.values((await state()).on).some(Boolean))
  await around(panel, island)
}

async function desktop(panel, island) {
  for (const name of ['Music', 'Volume', 'Computer', 'Repos', 'Clipboard', 'Keep awake', 'Timer']) {
    await openTool(panel, name)
    await panel.press('Put on the desktop')
  }
  await panel.press('Put on the island')
  const music = await connect('music')
  const timer = await connect('timer')
  await wait(900)
  await music.shot('widget-music')
  await timer.shot('widget-timer')
  check(
    'tools can be on the desktop',
    (await views()).join() === 'awake,clips,island,music,panel,repos,system,timer,volume',
    await views()
  )
  for (const name of ['volume', 'system', 'repos', 'clips', 'awake']) {
    const widget = await connect(name)
    await widget.shot(`widget-${name}`)
    await widget.press('Take off the desktop')
  }
  await timer.press('Take off the desktop')
  await wait(400)
  check('a widget can be taken off', !(await views()).includes('timer'), await views())

  const middleOf = async (selector) => {
    const box = await island.box(selector)
    return [box.x + box.w / 2, box.y + box.h / 2]
  }
  const opened = () => island.run("island.className.startsWith('open')")
  const click = async (at) => {
    await island.mouse('mousePressed', ...at)
    await island.mouse('mouseReleased', ...at)
    await wait(600)
  }
  await island.mouse('mouseMoved', ...(await middleOf('#island')), 0)
  await wait(700)
  check('pointing at the island does not open it', !(await opened()))
  await click(await middleOf('#island'))
  check('a click opens it', await opened())
  await island.shot('island-open')
  // It closes by itself when the real pointer is elsewhere, so this may need another try.
  const reopen = async () => {
    for (let i = 0; i < 4 && !(await opened()); i++) await click(await middleOf('#island'))
  }
  const onIsland = (tool) => island.run(`!!document.querySelector('[data-key="${tool}"]')`)
  await reopen()
  check('the timer is on it', await onIsland('timer'))
  await panel.press('Take off the island')
  await wait(500)
  await reopen()
  check('and it can be taken off', !(await onIsland('timer')))
  await island.shot('island-no-timer')
  await reopen()
  const rim = await island.box('#island')
  await click([rim.x + rim.w / 2, rim.y + 3])
  check('a second click closes it', !(await opened()))
  for (let i = 0; i < 4 && (await panel.state()).island.shown; i++) {
    await reopen()
    await island.run(`document.querySelector('[aria-label="Hide the island"]')?.click()`)
    await wait(200)
  }
  check('its own button hides it', !(await panel.state()).island.shown)
  await openTool(panel, 'Island')
  const picks = await panel.run("document.querySelectorAll('.picks button').length")
  check('most tools can be put on it', picks >= 20, picks)
  const missing = "document.querySelectorAll('.picks [aria-pressed=false]')"
  for (let left = await panel.run(`${missing}.length`); left > 0; left--) {
    await panel.run(`${missing}[0].click()`)
    for (let i = 0; i < 40 && (await panel.run(`${missing}.length`)) >= left; i++) await wait(25)
  }
  const chosen = (await panel.state()).island.tools.length
  check('and all of them were', chosen === picks, [chosen, picks])
  await panel.shot('tool-island')
  await home(panel)
  await panel.press('Island')
  await wait(400)
  check('and it comes back closed', (await panel.state()).island.shown && !(await opened()))
  await reopen()
  const [low, high] = await island.run(`(() => {
    const pill = document.querySelector('#island').getBoundingClientRect()
    const last = document.querySelector('.tool-keys').getBoundingClientRect()
    return [last.bottom, Math.min(pill.bottom, innerHeight)]
  })()`)
  check('all of them fit on it', low <= high + 1, [low, high])
  await island.shot('island-full')
  await openTool(panel, 'Mode')

  const mode = async (name) => {
    await panel.run(
      `[...document.querySelectorAll('.modes button')].find((b) => b.textContent === '${name}').click()`
    )
    await wait(700)
    return panel.state()
  }
  const usual = (await panel.state()).volume
  let state = await mode('Study')
  check(
    'Study sets the volume, the timer and keep awake',
    state.volume.level === 30 &&
      state.awake.on &&
      state.timer.running &&
      state.timer.minutes === 25,
    [state.volume, state.awake, state.timer]
  )
  state = await mode('Class')
  check(
    'Class mutes and stops that timer',
    state.volume.muted && state.awake.on && !state.timer.running
  )
  await panel.shot('panel-class')
  state = await mode('Everyday')
  check(
    'Everyday puts it all back',
    !state.awake.on && state.volume.level === usual.level && state.volume.muted === usual.muted,
    [usual, state.volume]
  )

  const drag = async (window, from, by) => {
    await window.mouse('mousePressed', ...from)
    for (let i = 1; i <= 6; i++)
      await window.mouse('mouseMoved', from[0] + by[0] / 6, from[1] + by[1] / 6)
    await window.mouse('mouseReleased', from[0], from[1])
    await wait(700)
  }
  const spot = (window) => window.run('[screenX, screenY]')
  const before = await spot(music)
  await drag(music, [30, 110], [-120, 90])
  const after = await spot(music)
  check('a widget can be dragged', after[0] < before[0] - 60 && after[1] > before[1] + 40, [
    before,
    after
  ])
  const pill = await island.box('#island')
  await drag(island, [pill.x + 60, pill.y + pill.h / 2], [0, 240])
  let { island: place } = await panel.state()
  check('the island can be dragged off the top', !place.glued, place)
  check('a drag does not open it', !(await opened()))
  await wait(1800)
  await island.shot('island-floating')
  await home(panel)
  await panel.press('Island')
  check('the island can be hidden', !(await panel.state()).island.shown)
  check('and it is off the screen', await island.run("document.visibilityState === 'hidden'"))
  await home(panel)
  await panel.press('Island')
  check('and shown again', (await panel.state()).island.shown)

  const phase = async (wanted) => {
    for (let i = 0; i < 150 && (await panel.state()).clean.phase !== wanted; i++) await wait(100)
    return (await panel.state()).clean
  }
  const { ports: plugged } = await panel.state()
  await openTool(panel, 'Turn off later')
  await panel.run("document.querySelector('[aria-label=Hour]').focus()")
  await panel.key('ArrowUp')
  await panel.press('Turn off later')
  const { off } = (await panel.state()).power
  check('the PC can be told when to turn off', off.on && off.hour === 2 && off.minute === 0, off)
  if (plugged?.battery) {
    await openTool(panel, 'Closed lid')
    await panel.press('Stay on with the lid shut')
    check('the lid can be told to do nothing', (await panel.state()).power.lid)
    await wait(500)
    await panel.shot('power-on')
    await panel.press('Stay on with the lid shut')
  }
  await openTool(panel, 'Turn off later')
  await panel.press('Turn off later')
  await wait(500)
  await panel.shot('power')
  check('nothing on it was left on', !(await panel.state()).power.off.on)
  await openTool(panel, 'Plugged in')
  for (let i = 0; i < 60 && !(await panel.state()).ports; i++) await wait(100)
  await wait(900)
  await panel.shot('ports')
  const plugs = () =>
    panel.run("[...document.querySelectorAll('.column')].map((c) => c.children.length)")
  const spots = await plugs()
  const { ports } = await panel.state()
  check(
    'the ports of this PC are shown',
    spots[0] + spots[1] >= ports.usb.length + 1 && spots[0] - spots[1] <= 1,
    [spots, ports]
  )
  await panel.run("document.querySelector('.port').focus()")
  await panel.key('ArrowRight')
  const moved = await plugs()
  check('a port can move to the other side', moved[1] === spots[1] + 1, [spots, moved])
  await openTool(panel, 'Clean up')
  await wait(500)
  await panel.shot('clean-start')
  await panel.press('Look for files to clean')
  let clean = await phase('ready')
  const names = clean.cards.map((card) => card.name)
  check(
    'only the cache and the extra copies are offered',
    names[0] === 'pip cache' && names.length === 3 && !names.includes('film (3).mp4'),
    names
  )
  await wait(900)
  await panel.shot('clean-card')
  const card = await panel.box('.card')
  const grip = [card.x + card.w / 2, card.y + 200]
  await panel.mouse('mousePressed', ...grip)
  for (let i = 1; i <= 6; i++) await panel.mouse('mouseMoved', grip[0] - i * 25, grip[1])
  await wait(300)
  await panel.shot('clean-swipe')
  await panel.mouse('mouseReleased', grip[0] - 150, grip[1])
  await wait(700)
  clean = (await panel.state()).clean
  check('swiping left marks it', clean.choices.join() === 'bin', clean.choices)
  check('and moves nothing yet', existsSync(cache))
  await panel.press('Undo')
  check('undo takes it back', (await panel.state()).clean.choices.length === 0)
  await panel.key('ArrowRight')
  await wait(500)
  await panel.key('ArrowLeft')
  await wait(500)
  await panel.key('ArrowLeft')
  await wait(500)
  clean = (await panel.state()).clean
  check('the arrow keys swipe', clean.choices.join() === 'keep,bin,bin', clean.choices)
  await panel.shot('clean-pile')
  await panel.press('Move to the Recycle Bin')
  clean = await phase('ready')
  await wait(400)
  await panel.shot('clean-done')
  check(
    'two files went to the bin',
    clean.moved?.count === 2 && clean.moved.left === 0,
    clean.moved
  )
  check(
    'one copy and the cache are still there',
    existsSync(cache) && [film, filmCopy, secondCopy].filter(existsSync).length === 1
  )
}

try {
  const panel = await connect('panel')
  const island = await connect('island')
  for (let i = 0; i < 100 && !(await panel.run("!!document.querySelector('.tile')")); i++)
    await wait(100)
  await wait(2000)
  await { controls, desktop, desk, hands }[part](panel, island)
  if (part === 'desktop') {
    void panel.press('Close Tactless')
    for (let i = 0; i < 50 && child.exitCode === null; i++) await wait(100)
    check('its close button closes Tactless', child.exitCode === 0, child.exitCode)
  }
} catch (error) {
  failed++
  console.error(error)
} finally {
  clearTimeout(limit)
  const closed = child.exitCode === null ? once(child, 'exit') : null
  child.kill()
  training?.kill()
  await closed
  await wait(500)
  for (const folder of [sandbox, profile])
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
console.log(part, failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)

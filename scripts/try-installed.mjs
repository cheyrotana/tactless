import { execFileSync, spawn } from 'node:child_process'
import { createReadStream, existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

// The third one is a folder with a newer version, to try updating to.
const [program, picture, newer] = process.argv.slice(2)
const PORT = 9340
const FEED = 9350
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const profile = mkdtempSync(join(tmpdir(), 'tactless-'))
const feed = createServer((request, reply) => {
  const file = join(newer, new URL(request.url, 'http://feed').pathname)
  if (!existsSync(file)) return reply.writeHead(404).end()
  reply.writeHead(200, { 'content-length': statSync(file).size })
  createReadStream(file).pipe(reply)
})
if (newer) {
  feed.listen(FEED, '127.0.0.1')
  writeFileSync(
    join(dirname(program), 'resources/app-update.yml'),
    `provider: generic\nurl: http://127.0.0.1:${FEED}\nupdaterCacheDirName: tactless-updater\n`
  )
}
const child = spawn(program, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`], {
  stdio: 'inherit',
  env: { ...process.env, TACTLESS_UPDATE_MS: '3000' }
})

async function find() {
  for (let i = 0; i < 100; i++) {
    const list = await fetch(`http://127.0.0.1:${PORT}/json`).then(
      (reply) => reply.json(),
      () => []
    )
    const panel = list.find(({ url }) => url.endsWith('view=panel'))
    if (panel) return panel
    await wait(200)
  }
  throw new Error('The panel never opened')
}

let failed = false
try {
  const socket = new WebSocket((await find()).webSocketDebuggerUrl)
  await new Promise((done) => (socket.onopen = done))
  let id = 0
  const call = (method, params = {}) =>
    new Promise((done) => {
      const mine = ++id
      const hear = ({ data }) => {
        const reply = JSON.parse(data)
        if (reply.id !== mine) return
        socket.removeEventListener('message', hear)
        done(reply.result)
      }
      socket.addEventListener('message', hear)
      socket.send(JSON.stringify({ id: mine, method, params }))
    })
  const run = async (expression) =>
    (await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result
      .value

  let state
  for (let i = 0; i < 100 && !state?.system.network; i++) {
    state = await run('window.api.state()')
    await wait(200)
  }
  const press = (name) => run(`document.querySelector('[aria-label="${name}"]').click()`)
  await press('All tools')
  await wait(500)
  const tools = await run("document.querySelectorAll('[data-tool]').length")
  await press('Fewer tools')
  await wait(500)
  // Only the helper program measures the network, so this also proves that it was installed.
  if (!state?.system.network) throw new Error('The helper is not running')
  if (tools < 15) throw new Error(`Only ${tools} tools are on the panel`)
  if (picture) {
    const { data } = await call('Page.captureScreenshot')
    writeFileSync(picture, Buffer.from(data, 'base64'))
  }
  console.log(`ok  the installed app works, with ${tools} tools and its helper`)

  if (newer) {
    for (let i = 0; i < 300 && !(await run('window.api.state()')).update; i++) await wait(200)
    const { update } = await run('window.api.state()')
    if (!update) throw new Error('The newer version was not downloaded')
    void press('Update')
    const ask = (command) =>
      execFileSync('powershell', ['-NoProfile', '-Command', command], { encoding: 'utf8' }).trim()
    let version, running
    for (let i = 0; i < 60 && !(version === update && running > 0); i++) {
      await wait(1000)
      version = existsSync(program)
        ? ask(`(Get-Item '${program}').VersionInfo.ProductVersion`).replace(
            /^(\d+\.\d+\.\d+).*/,
            '$1'
          )
        : ''
      running = Number(ask('@(Get-Process tactless -ErrorAction SilentlyContinue).Count'))
    }
    if (version !== update || !running)
      throw new Error(`It is ${version} instead of ${update}, with ${running} processes`)
    console.log(`ok  it updated itself to ${version} and opened again`)
  }
} catch (error) {
  failed = true
  console.error('FAIL', error)
} finally {
  if (child.exitCode === null) {
    const closed = new Promise((done) => child.once('exit', done))
    child.kill()
    await closed
  }
  feed.close()
  feed.closeAllConnections()
  await wait(500)
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
process.exit(failed ? 1 : 0)

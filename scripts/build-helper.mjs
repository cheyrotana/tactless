import { execFileSync } from 'node:child_process'
import { existsSync, renameSync, rmSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const sources = [
  'helper/Helper.cs',
  'helper/Ports.cs',
  'helper/Power.cs',
  'helper/Desk.cs',
  'helper/Hands.cs',
  'helper/Around.cs'
].map((file) => resolve(file))
const output = resolve('resources/helper.exe')
const fresh =
  existsSync(output) &&
  sources.every((source) => statSync(output).mtimeMs > statSync(source).mtimeMs)

if (process.platform === 'win32' && !fresh) {
  const windows = process.env.SystemRoot
  const net = join(windows, 'Microsoft.NET/Framework64/v4.0.30319')
  const metadata = join(windows, 'System32/WinMetadata')
  const references = [
    join(net, 'System.Runtime.dll'),
    join(net, 'System.Runtime.InteropServices.WindowsRuntime.dll'),
    join(net, 'System.Runtime.WindowsRuntime.dll'),
    join(net, 'System.Management.dll'),
    ...['Foundation', 'Devices', 'Globalization', 'Graphics', 'Media', 'Storage'].map((name) =>
      join(metadata, `Windows.${name}.winmd`)
    )
  ]
  // Windows can't overwrite a program that is running, but it can rename it.
  if (existsSync(output)) {
    const old = output.replace('.exe', '.old.exe')
    try {
      rmSync(old, { force: true })
    } catch {
      throw new Error('Close Tactless first: it is running with an older helper.')
    }
    renameSync(output, old)
  }
  execFileSync(
    join(net, 'csc.exe'),
    [
      '/nologo',
      '/target:winexe',
      '/optimize',
      `/out:${output}`,
      ...references.map((path) => `/r:${path}`),
      ...sources
    ],
    { stdio: 'inherit' }
  )
}

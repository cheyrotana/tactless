import { execFileSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const source = resolve('helper/Helper.cs')
const output = resolve('resources/helper.exe')
const fresh = existsSync(output) && statSync(output).mtimeMs > statSync(source).mtimeMs

if (process.platform === 'win32' && !fresh) {
  const windows = process.env.SystemRoot
  const net = join(windows, 'Microsoft.NET/Framework64/v4.0.30319')
  const metadata = join(windows, 'System32/WinMetadata')
  const references = [
    join(net, 'System.Runtime.dll'),
    join(net, 'System.Runtime.InteropServices.WindowsRuntime.dll'),
    join(net, 'System.Runtime.WindowsRuntime.dll'),
    ...['Foundation', 'Media', 'Storage'].map((name) => join(metadata, `Windows.${name}.winmd`))
  ]
  execFileSync(
    join(net, 'csc.exe'),
    [
      '/nologo',
      '/target:winexe',
      '/optimize',
      `/out:${output}`,
      ...references.map((path) => `/r:${path}`),
      source
    ],
    { stdio: 'inherit' }
  )
}

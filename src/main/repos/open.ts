import { spawn } from 'node:child_process'
import { existsSync, lstatSync } from 'node:fs'
import path from 'node:path'
import { WAYS, type Way } from '../../shared/types'

const onPath = (file: string): string | null =>
  (process.env['PATH'] ?? '')
    .split(path.delimiter)
    .filter(Boolean)
    .map((folder) => path.join(folder, file))
    .find((full) => existsSync(full)) ?? null

/** `code.cmd` on the PATH sits a few folders below the program itself. */
function editor(command: string, program: string): string | null {
  let folder = onPath(command)
  for (let i = 0; folder && i < 4; i++) {
    folder = path.dirname(folder)
    if (existsSync(path.join(folder, program))) return path.join(folder, program)
  }
  return null
}

// A shortcut to a store app: it can be started, but looks missing to existsSync.
const terminal = (): string | null => {
  const alias = path.join(process.env['LOCALAPPDATA'] ?? '', 'Microsoft/WindowsApps/wt.exe')
  return lstatSync(alias, { throwIfNoEntry: false }) ? alias : null
}

function commandFor(way: Way, repo: string): [string, string[]] | null {
  if (way === 'code' || way === 'cursor') {
    const program =
      way === 'code' ? editor('code.cmd', 'Code.exe') : editor('cursor.cmd', 'Cursor.exe')
    return program ? [program, [repo]] : null
  }
  const program = terminal()
  if (!program) return null
  // The terminal reads a plain semicolon as the start of its next command.
  const place = ['-d', repo.replaceAll(';', '\\;')]
  if (way === 'terminal') return [program, place]
  return onPath('claude.exe') || onPath('claude.cmd')
    ? [program, [...place, 'powershell.exe', '-NoExit', '-Command', 'claude']]
    : null
}

export const waysHere = (): Way[] => WAYS.filter((way) => commandFor(way, '.'))

export function openRepo(repo: string, way: Way): boolean {
  const command = commandFor(way, repo)
  if (!command || !existsSync(repo)) return false
  // What is opened must not think it was started by Tactless, npm or another Claude.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !/^(ELECTRON_|npm_|CLAUDECODE$|CLAUDE_CODE_ENTRYPOINT$|NODE_ENV)/i.test(name)
    )
  )
  const child = spawn(command[0], command[1], { detached: true, stdio: 'ignore', cwd: repo, env })
  child.on('error', () => {})
  child.unref()
  return true
}

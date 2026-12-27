import path from 'node:path'
import type { KnownFolders } from './types'

export const inside = (outer: string, target: string): boolean => {
  const rel = path.relative(outer, target)
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel)
}
const holds = (outer: string, target: string): boolean =>
  !path.relative(outer, target) || inside(outer, target)

const isDrive = (folder: string): boolean => path.dirname(folder) === folder

const SYSTEM = [
  /^[a-z]:\\(windows|windows\.old|\$[^\\]*|program files|program files \(x86\)|programdata|recovery|boot|efi|perflogs|msocache|config\.msi|system volume information|documents and settings)(\\|$)/,
  /^[a-z]:\\([^\\]+\.(sys|mui)|bootmgr|bootnxt)$/,
  /^[a-z]:\\users(\\[^\\]+)?$/,
  /^[a-z]:\\users\\[^\\]+\\ntuser[^\\]*$/
]
const APP_DATA = /\\appdata(\\|$)/
const TEMP = /\\appdata\\local\\temp(\\|$)/

/** System, app and main user folders, and whatever Tactless needs, never go to the bin. */
export function mustKeep(target: string, known: KnownFolders, own: string[]): boolean {
  const p = path.resolve(target)
  const lower = p.toLowerCase()
  return (
    isDrive(p) ||
    SYSTEM.some((rule) => rule.test(lower)) ||
    (/^[a-z]:\\users\\(?!public\\)/.test(lower) && !holds(known.home, p)) ||
    (APP_DATA.test(lower) && !TEMP.test(lower)) ||
    [...Object.values(known), ...own].some((folder) => holds(p, folder)) ||
    own.some((folder) => holds(folder, p))
  )
}

// The user folder looks like a project once an editor keeps its settings there (.vscode, .idea),
// and the temp folder is inside AppData: neither says anything about the files in it.
export const isPlain = (dir: string, known: KnownFolders): boolean =>
  isDrive(dir) ||
  /[\\/]appdata[\\/]local[\\/]temp$/i.test(dir) ||
  Object.values(known).some((folder) => holds(dir, folder))

const DUMP =
  /^(downloads?|desktop|useless|new folder( \(\d+\))?|misc|temp|tmp|unsorted|stuff|inbox|others?|random|to sort|sort)$/

const CODE_MARKERS = [
  '.git',
  'package.json',
  'pubspec.yaml',
  'build.gradle',
  'build.gradle.kts',
  'settings.gradle',
  'cargo.toml',
  'go.mod',
  'pyproject.toml',
  'setup.py',
  'requirements.txt',
  'composer.json',
  'gemfile',
  'cmakelists.txt',
  'makefile',
  'pom.xml',
  'node_modules',
  '.idea',
  '.vscode',
  'project.godot',
  'assets.meta'
]
const CODE_EXTS = ['.sln', '.csproj', '.vcxproj', '.xcodeproj', '.uproject', '.unity']
const APP_MARKERS = [
  'unins000.exe',
  'uninstall.exe',
  'steam.dll',
  'steamapps',
  'platform-tools',
  'build-tools',
  'source.properties',
  'riotclientservices.exe',
  'binaries',
  'resources.pak',
  'electron.exe',
  'app.asar',
  'bin',
  'lib',
  'jbr'
]
const NEVER = new Set([
  '$recycle.bin',
  'system volume information',
  'windows',
  'program files',
  'program files (x86)',
  'programdata',
  'appdata',
  'recovery',
  'steamapps',
  'steamlibrary',
  'riot games',
  'epic games',
  'node_modules',
  'msocache',
  'perflogs',
  'config.msi',
  'windowsapps',
  'xboxgames',
  'games'
])

/** True for a program, a game or a code project: taking one file out of it breaks it. */
export function keepTogether(name: string, entries: string[]): boolean {
  const n = name.toLowerCase()
  if (NEVER.has(n)) return true
  if (/appdata|(^|[ _-])cache$|^localcache$|^\.?config$/.test(n)) return true
  if (DUMP.test(n.trim())) return false
  const lower = entries.map((e) => e.toLowerCase())
  const set = new Set(lower)
  if (
    CODE_MARKERS.some((m) => set.has(m)) ||
    lower.some((e) => CODE_EXTS.some((x) => e.endsWith(x)))
  )
    return true
  const exe = lower.some((e) => e.endsWith('.exe'))
  const dll = lower.some((e) => e.endsWith('.dll'))
  // An installed program: its .exe sits with its .dll files, or with bin/lib folders.
  if ((exe && dll) || (exe && APP_MARKERS.some((m) => set.has(m)))) return true
  const STANDALONE = [
    'platform-tools',
    'build-tools',
    'source.properties',
    'steam.dll',
    'app.asar',
    'binaries',
    'product-info.json'
  ]
  if (STANDALONE.some((m) => set.has(m))) return true
  // A program's own layout: bin next to lib, jbr or plugins.
  if (set.has('bin') && (set.has('lib') || set.has('jbr') || set.has('plugins'))) return true
  if (lower.some((e) => e.startsWith('appmanifest_') || e.endsWith('.pak'))) return true
  return false
}

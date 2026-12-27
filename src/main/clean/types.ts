import type { Why } from '../../shared/types'

export type Item = {
  name: string
  path: string
  /** Space taken on the disk. `length` is what the files hold, which is more for cloud files. */
  size: number
  length: number
  files: number
  mtimeMs: number
  folder: boolean
}

export type Offer = Item & {
  why: Why
  /** For a copy: the one that stays. */
  keep?: { path: string; mtimeMs: number }
  effect?: string
  /** For a cache: a file that exists while its app is open. */
  lock?: string
}

export type KnownFolders = Record<
  'home' | 'downloads' | 'desktop' | 'documents' | 'pictures' | 'videos' | 'music',
  string
>

export type Places = {
  known: KnownFolders
  /** Folders Tactless itself needs. */
  own: string[]
  /** The user's temp folder, as a real path. */
  temp: string
  local: string | null
  roaming: string | null
  apps: string[]
}

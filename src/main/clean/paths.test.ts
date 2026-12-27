import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { mustKeep } from './paths'

const home = 'C:\\Users\\me'
const at = (n: string): string => path.join(home, n)
const known = {
  home,
  downloads: 'D:\\Stuff\\Download',
  desktop: at('Desktop'),
  documents: at('Documents'),
  pictures: at('Pictures'),
  videos: at('Videos'),
  music: at('Music')
}
const own = [at('TactlessApp')]
const kept = (p: string): boolean => mustKeep(p, known, own)

describe.runIf(process.platform === 'win32')('what may go to the bin', () => {
  it('keeps Windows, programs, user folders and anything that holds them', () => {
    for (const p of [
      'C:\\',
      'D:\\',
      'C:\\Windows',
      'C:\\Windows\\System32\\x.dll',
      'C:\\Windows.old',
      'C:\\$Recycle.Bin',
      'D:\\$RECYCLE.BIN\\x',
      'D:\\System Volume Information',
      'C:\\pagefile.sys',
      'C:\\Program Files\\App',
      'D:\\Program Files (x86)\\App',
      'C:\\Users',
      'C:\\Users\\someone',
      'C:\\Users\\me\\NTUSER.DAT',
      'C:\\Users\\me\\AppData\\Roaming\\App',
      'C:\\Users\\me\\Documents',
      'D:\\Stuff',
      'D:\\Stuff\\Download',
      'C:\\Users\\me\\Desktop\\..\\..\\..\\Windows'
    ])
      expect(kept(p), p).toBe(true)
  })

  it('keeps the main folders and Tactless itself, but not what the user put in them', () => {
    expect(kept(home)).toBe(true)
    expect(kept(known.downloads)).toBe(true)
    expect(kept(at('TactlessApp'))).toBe(true)
    expect(kept(path.join(at('TactlessApp'), 'settings.json'))).toBe(true)
    expect(kept(path.join(known.downloads, 'old.zip'))).toBe(false)
    expect(kept(at('Documents Old'))).toBe(false)
    expect(kept('D:\\Games\\Old game')).toBe(false)
  })
})

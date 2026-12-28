import { clipboard, ClipboardItem, nativeImage } from 'electron'
import { createHash } from 'node:crypto'
import { readFileSync, watchFile, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { Copied } from './clips'
import { sandbox } from './sandbox'

const board = sandbox && path.join(sandbox, 'clipboard.txt')
const PNG = 'image/png'

export async function readCopied(files: string[]): Promise<Copied | null> {
  if (board) {
    const text = readFileSync(board, 'utf8')
    return text.startsWith('file:')
      ? { files: text.split('\n').map((url) => fileURLToPath(url)) }
      : { text }
  }
  if (files.length) return { files }
  const text = await clipboard.readText()
  if (text) return { text }
  const item = (await clipboard.read()).find(({ types }) => types.includes(PNG))
  if (!item) return null
  const image = Buffer.from(await (await item.getType(PNG)).arrayBuffer())
  const { width, height } = nativeImage.createFromBuffer(image).getSize()
  const key = createHash('sha1').update(image).digest('hex')
  return width ? { image, key, size: `${width} × ${height}` } : null
}

export async function writeCopied(
  copied: Copied,
  writeFiles: (files: string[]) => void
): Promise<void> {
  if ('files' in copied) {
    if (board) writeFileSync(board, copied.files.map((file) => pathToFileURL(file)).join('\n'))
    else writeFiles(copied.files)
    return
  }
  if ('image' in copied) {
    if (board) return writeFileSync(board, `picture ${copied.size}`)
    const blob = new Blob([new Uint8Array(copied.image)], { type: PNG })
    await clipboard.write([new ClipboardItem({ [PNG]: blob })])
  } else if (board) writeFileSync(board, copied.text)
  else await clipboard.writeText(copied.text)
}

/** The tests copy by writing a file, so the clipboard of whoever runs them is left alone. */
export function watchTestBoard(copied: () => void): void {
  if (board) watchFile(board, { interval: 100 }, copied)
}

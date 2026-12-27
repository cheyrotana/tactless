import { foldersToScan } from './folders'
import { keepTogether } from './paths'
import { measure } from './sizes'
import { suggest } from './suggest'
import type { Item, Offer, Places } from './types'

export type Order = { drives: string[]; places: Places }
export type Report = { files: number } | { offers: Offer[] }

const tell = (report: Report): void => process.parentPort.postMessage(report)

process.parentPort.once('message', async ({ data }: { data: Order }) => {
  let files = 0
  const worth: Item[] = []
  for (const folder of await foldersToScan(data.drives, data.places)) {
    const { files: counted } = await measure(
      folder,
      (now) => tell({ files: files + now }),
      worth,
      keepTogether
    )
    files += counted
  }
  tell({ offers: await suggest(worth, data.places, (now) => tell({ files: files + now })) })
})

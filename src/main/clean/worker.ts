import { foldersToScan } from './folders'
import { keepTogether } from './paths'
import { oldProjects } from './projects'
import { measure } from './sizes'
import { suggest } from './suggest'
import type { Item, Offer, Places } from './types'

export type Order = { drives: string[]; repos: string[]; places: Places }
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
  const progress = (now: number): void => tell({ files: files + now })
  const offers = await suggest(worth, data.places, progress)
  const projects = await oldProjects(data.repos)
  tell({ offers: [...offers, ...projects].sort((a, b) => b.size - a.size) })
})

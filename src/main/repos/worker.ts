import { findRepos } from './find'

process.parentPort.once('message', async ({ data }: { data: string[] }) =>
  process.parentPort.postMessage(await findRepos(data))
)

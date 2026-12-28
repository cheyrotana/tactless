import type { RepoStatus } from './types'

export const unsaved = (status: RepoStatus | undefined): string =>
  [status?.changed && `${status.changed} changed`, status?.ahead && `${status.ahead} to push`]
    .filter(Boolean)
    .join(' · ')

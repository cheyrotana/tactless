import { execFile } from 'node:child_process'
import type { RepoStatus } from '../../shared/types'

export function readStatus(text: string): RepoStatus {
  const [head = '', ...files] = text.split('\n').filter(Boolean)
  const name = head.replace(/^## (No commits yet on )?/, '').split('...')[0]
  return {
    branch: name.startsWith('HEAD (') ? '' : name,
    changed: files.length,
    ahead: Number(/\[ahead (\d+)/.exec(head)?.[1] ?? 0)
  }
}

export const statusOf = (repo: string): Promise<RepoStatus | null> =>
  new Promise((done) =>
    execFile(
      'git',
      // A repo can name a program for git to start here. Only looking at it must not run one.
      ['-c', 'core.fsmonitor=false', '-C', repo, 'status', '--porcelain=v1', '--branch'],
      {
        timeout: 8000,
        windowsHide: true,
        maxBuffer: 8 * 1024 * 1024,
        env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' }
      },
      (error, stdout) => done(error ? null : readStatus(stdout))
    )
  )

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

const git = (repo: string, ...args: string[]): Promise<string | null> =>
  new Promise((done) =>
    execFile(
      'git',
      // A repo can name a program for git to start here. Only looking at it must not run one.
      ['-c', 'core.fsmonitor=false', '-C', repo, ...args],
      {
        timeout: 8000,
        windowsHide: true,
        maxBuffer: 8 * 1024 * 1024,
        env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1' }
      },
      (error, stdout) => done(error ? null : stdout)
    )
  )

export async function statusOf(repo: string): Promise<RepoStatus | null> {
  const text = await git(repo, 'status', '--porcelain=v1', '--branch')
  if (text === null) return null
  const status = readStatus(text)
  if (status.ahead || !(await git(repo, 'for-each-ref', '--count=1', 'refs/remotes'))) return status
  // A new branch that was never pushed has nothing to be ahead of.
  const count = await git(repo, 'rev-list', '--count', 'HEAD', '--not', '--remotes')
  return { ...status, ahead: Number(count ?? 0) }
}

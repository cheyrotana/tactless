import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { findRepos } from './find'
import { readStatus } from './status'

let root: string
beforeEach(() => void (root = mkdtempSync(path.join(tmpdir(), 'tactless-repos-'))))
afterEach(() => rmSync(root, { recursive: true, force: true }))

function repo(name: string, used: number) {
  mkdirSync(path.join(root, name, '.git', 'logs'), { recursive: true })
  for (const file of ['.git/index', '.git/logs/HEAD', '.git']) {
    const full = path.join(root, name, file)
    if (file !== '.git') writeFileSync(full, '')
    utimesSync(full, used, used)
  }
}

test('finds repos, the last used first, and does not look inside one', async () => {
  repo('HRM/api', 1000)
  repo('HRM/mobile', 3000)
  repo('HRM/api/inner', 9000)
  repo('cache', 2000)
  repo('Pub/Cache/git/package', 9000)
  repo('web/node_modules/thing', 9000)
  utimesSync(path.join(root, 'HRM/api/.git'), 1000, 1000)
  const found = await findRepos([root])
  expect(found.map((r) => `${r.group}/${r.name}`)).toEqual([
    'HRM/mobile',
    `${path.basename(root)}/cache`,
    'HRM/api'
  ])
})

test('reads the branch, the changed files and what was not pushed', () => {
  expect(readStatus('## main...origin/main [ahead 2, behind 1]\n M a.ts\n?? b.ts\n')).toEqual({
    branch: 'main',
    changed: 2,
    ahead: 2
  })
  expect(readStatus('## feat/x.y\n')).toEqual({ branch: 'feat/x.y', changed: 0, ahead: 0 })
  expect(readStatus('## No commits yet on dev\n')).toEqual({ branch: 'dev', changed: 0, ahead: 0 })
  expect(readStatus('## HEAD (no branch)\n').branch).toBe('')
})

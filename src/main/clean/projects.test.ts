import { execFileSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { oldProjects } from './projects'

let root: string
beforeEach(() => void (root = mkdtempSync(path.join(tmpdir(), 'tactless-projects-'))))
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }))

const MB = 1024 * 1024
function put(name: string, megabytes = 0): void {
  const file = path.join(root, name)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, Buffer.alloc(megabytes * MB, 1))
}
function age(folder: string, days: number): void {
  const then = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
  for (const entry of readdirSync(folder)) {
    const full = path.join(folder, entry)
    if (statSync(full).isDirectory()) age(full, days)
    else utimesSync(full, then, then)
  }
}
const git = (repo: string, ...args: string[]): void =>
  void execFileSync('git', [
    '-C',
    path.join(root, repo),
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@t',
    ...args
  ])

function project(repo: string, days: number): string {
  put(`${repo}/package.json`)
  writeFileSync(path.join(root, repo, '.gitignore'), 'node_modules\ndist\n')
  put(`${repo}/node_modules/big/index.js`, 21)
  put(`${repo}/web/package.json`)
  put(`${repo}/web/node_modules/other/index.js`, 22)
  git(repo, 'init', '-q')
  git(repo, 'add', '.')
  git(repo, 'commit', '-qm', 'first')
  age(path.join(root, repo), days)
  return path.join(root, repo)
}
const found = async (...repos: string[]): Promise<string[]> =>
  (await oldProjects(repos))
    .map((offer) => path.relative(root, offer.path).replaceAll('\\', '/'))
    .sort()

test('offers what can be made again, also in a folder inside the project', async () => {
  const repo = project('school', 90)
  expect(await found(repo)).toEqual(['school/node_modules', 'school/web/node_modules'])
  const [offer] = await oldProjects([repo])
  expect([offer.name, offer.effect]).toEqual([
    'school · node_modules',
    'npm install brings it back'
  ])
})

test('leaves projects alone that were used lately, also with only one new file', async () => {
  expect(await found(project('now', 10))).toEqual([])
  const repo = project('edited', 90)
  put('edited/web/new.js')
  expect(await found(repo)).toEqual([])
})

test('never offers a folder that git keeps, or that git does not ignore', async () => {
  const repo = project('kept', 90)
  put('kept/dist/app.js', 25)
  git('kept', 'add', '-f', 'dist/app.js')
  git('kept', 'commit', '-qm', 'dist')
  put('kept/web/build/mine.txt', 25)
  age(repo, 90)
  expect(await found(repo)).toEqual(['kept/node_modules', 'kept/web/node_modules'])
})

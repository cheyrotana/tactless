import { readFileSync } from 'node:fs'
import yaml from 'js-yaml'

const real = yaml.load(readFileSync(new URL('../electron-builder.yml', import.meta.url), 'utf8'))

/** A pretend newer version, so that updating can be tested before a release. */
export default {
  ...real,
  extraMetadata: { version: '99.0.0' },
  directories: { ...real.directories, output: 'next' },
  publish: { provider: 'generic', url: 'http://127.0.0.1:9350' }
}

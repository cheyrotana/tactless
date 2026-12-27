import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { 'original-fs': 'node:fs' } },
  test: { include: ['src/**/*.test.ts'], testTimeout: 20_000 }
})

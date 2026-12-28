import { app } from 'electron'
import { autoUpdater } from 'electron-updater'

const FIRST_CHECK_MS = 20_000
const EVERY_MS = 6 * 60 * 60 * 1000

/** Downloads a new version in the background. It is installed on restart, or when Tactless quits. */
export function watchForUpdates(ready: (version: string) => void): void {
  if (!app.isPackaged) return
  autoUpdater.logger = null
  autoUpdater.on('error', (error) => console.error('Update failed', error))
  autoUpdater.on('update-downloaded', ({ version }) => ready(version))
  const check = (): void => {
    autoUpdater
      .checkForUpdates()
      .catch((error) => console.error('Could not look for an update', error))
  }
  setTimeout(check, Number(process.env['TACTLESS_UPDATE_MS'] ?? FIRST_CHECK_MS))
  setInterval(check, EVERY_MS)
}

export const installUpdate = (): void => autoUpdater.quitAndInstall(false, true)

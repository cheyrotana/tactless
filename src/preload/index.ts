import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { Api } from '../shared/types'

const listen =
  <T>(channel: string) =>
  (listener: (value: T) => void): (() => void) => {
    const handler = (_: unknown, value: T): void => listener(value)
    ipcRenderer.on(channel, handler)
    return () => ipcRenderer.removeListener(channel, handler)
  }

const api: Api = {
  state: () => ipcRenderer.invoke('state'),
  picture: (path) => ipcRenderer.invoke('picture', path),
  paths: (files) => files.map((file) => webUtils.getPathForFile(file)).filter(Boolean),
  seen: () => ipcRenderer.invoke('seen'),
  act: (action) => ipcRenderer.send('act', action),
  onState: listen('state'),
  onKey: listen('key'),
  onNote: listen('note')
}

contextBridge.exposeInMainWorld('api', api)

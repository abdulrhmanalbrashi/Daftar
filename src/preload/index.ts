import { contextBridge, ipcRenderer } from 'electron'
import type { Api } from '../shared'

const api: Api = {
  loadWorkspace: () => ipcRenderer.invoke('workspace:load'),
  saveWorkspace: (ws) => ipcRenderer.send('workspace:save', ws),
  loadPage: (id) => ipcRenderer.invoke('page:load', id),
  savePage: (id, body) => ipcRenderer.send('page:save', id, body),
  deletePages: (ids) => ipcRenderer.invoke('page:delete', ids),
  search: (q) => ipcRenderer.invoke('search', q),
  saveImage: (bytes, mime) => ipcRenderer.invoke('image:save', bytes, mime),
  pickImage: () => ipcRenderer.invoke('image:pick'),
  importFiles: () => ipcRenderer.invoke('file:import'),
  exportPage: (req) => ipcRenderer.invoke('page:export', req),
  takeOpened: () => ipcRenderer.invoke('file:opened'),
  onOpened: (cb) => {
    const fn = () => cb()
    ipcRenderer.on('file-opened', fn)
    return () => ipcRenderer.off('file-opened', fn)
  },
  pickFiles: () => ipcRenderer.invoke('file:pick'),
  loadFile: (id) => ipcRenderer.invoke('file:load', id),
  autosaveFile: (id, text) => ipcRenderer.invoke('file:autosave', id, text),
  saveFile: (id, text) => ipcRenderer.invoke('file:save', id, text),
  closeFile: (id) => ipcRenderer.invoke('file:close', id),
  openDefaultApps: () => ipcRenderer.send('apps:default'),
  ready: () => ipcRenderer.send('ready'),
  setChrome: (dark) => ipcRenderer.send('chrome', dark),
  openDataFolder: () => ipcRenderer.send('data:open'),
  onSaveError: (cb) => {
    const fn = (_e: unknown, m: string) => cb(m)
    ipcRenderer.on('save-error', fn)
    return () => ipcRenderer.off('save-error', fn)
  }
}
contextBridge.exposeInMainWorld('api', api)

import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, protocol, shell, Tray } from 'electron'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, extname, join } from 'node:path'
import type { ExportRequest, ImportedFile, OpenedFile, PageBody, Workspace } from '../shared'
import { decode, pathsIn, TextFiles } from './files'
import { MIME, Storage } from './storage'

const ASSET = /daftar:\/\/asset\/([a-f0-9]{32}\.[a-z]{3,4})/g
let win: BrowserWindow | null = null
let storage: Storage
let files: TextFiles
let opened: OpenedFile[] = []
let tray: Tray | null = null
let quitting = false

// codeCache keeps the compiled interface between runs, which file:// pages do not get.
protocol.registerSchemesAsPrivileged([{ scheme: 'daftar', privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } }])
Menu.setApplicationMenu(null)
// Test windows sit off screen, where Windows would stop them from drawing.
if (process.env.DAFTAR_TEST) app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')
if (process.env.DAFTAR_DATA) app.setPath('userData', join(process.env.DAFTAR_DATA, 'electron'))

function openExternal(url: string): void {
  if (/^(https?|mailto):/i.test(url)) void shell.openExternal(url)
}

function showWindow(): void {
  if (!win) return createWindow()
  if (win.isMinimized()) win.restore()
  if (!process.env.DAFTAR_TEST) win.show()
  else win.showInactive()
}

/** "Instant open": the closed window stays loaded, and Windows starts it hidden at sign-in. Only the user turns it on. */
function applyInstant(on: boolean, ar: boolean): void {
  if (on === !!tray) return
  if (on) {
    tray = new Tray(join(__dirname, '../../build/icon.png'))
    tray.setToolTip('Daftar')
    tray.on('click', showWindow)
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: ar ? 'فتح دفتر' : 'Open Daftar', click: showWindow }, { label: ar ? 'إنهاء' : 'Quit', click: () => app.quit() }
    ]))
  } else { tray?.destroy(); tray = null }
  if (app.isPackaged && !process.env.DAFTAR_DATA) app.setLoginItemSettings({ openAtLogin: on, name: 'Daftar', args: ['--hidden'] })
}

function createWindow(hidden = false): void {
  const theme = storage.loadWorkspace()?.settings.theme ?? 'system'
  const dark = theme === 'dark' || (theme === 'system' && nativeTheme.shouldUseDarkColors)
  const test = !!process.env.DAFTAR_TEST // tests must not steal the user's focus
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 560, minHeight: 420, show: !test && !hidden, ...(test ? { x: -4000, y: 0 } : {}),
    title: 'Daftar', backgroundColor: dark ? '#191919' : '#ffffff', titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: dark ? '#d4d4d4' : '#37352f', height: 40 },
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: true, contextIsolation: true }
  })
  if (test && !hidden) win.showInactive()
  win.on('close', (e) => { if (tray && !quitting) { e.preventDefault(); win?.hide() } })
  for (const end of ['query-session-end', 'session-end'] as const) win.on(end as 'session-end', () => { quitting = true })
  win.on('closed', () => { win = null })
  win.webContents.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: 'deny' } })
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win?.webContents.getURL()) { e.preventDefault(); openExternal(url) }
  })
  win.webContents.session.setPermissionRequestHandler((_w, permission, cb) => cb(permission === 'clipboard-sanitized-write'))
  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void win.loadURL('daftar://app/index.html')
}

const TYPES: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', ...MIME }
/** daftar://app/ is the interface itself, daftar://asset/ the user's images. Nothing else on disk is reachable. */
async function serve(req: Request): Promise<Response> {
  try {
    const { host, pathname } = new URL(req.url)
    const name = pathname.slice(1)
    if (host === 'app' && !/^(assets\/)?[\w.-]+$/.test(name)) throw new Error('Invalid path')
    const data = await readFile(host === 'app' ? join(__dirname, '../renderer', name) : storage.assetPath(name))
    return new Response(data, { headers: { 'content-type': TYPES[extname(name).slice(1)] ?? 'application/octet-stream' } })
  } catch { return new Response(null, { status: 404 }) }
}

function guarded(save: () => void): void {
  try { save() } catch (e) { win?.webContents.send('save-error', (e as Error).message) }
}

const safeName = (s: string) => s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').trim().slice(0, 80) || 'Daftar'
const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

function htmlDocument(req: ExportRequest): string {
  const body = req.content.replace(ASSET, (_m, name: string) => {
    const mime = MIME[extname(name).slice(1)]
    return `data:${mime};base64,${readFileSync(storage.assetPath(name)).toString('base64')}`
  })
  return `<!doctype html><html dir="${req.dir}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: https:; style-src 'unsafe-inline'">
<title>${escapeHtml(req.title)}</title><style>
body{font:16px/1.65 "Segoe UI",Tahoma,sans-serif;color:#37352f;max-width:760px;margin:48px auto;padding:0 24px}
img{max-width:100%;border-radius:4px}figure{margin:1em 0}figcaption{color:#787774;font-size:14px}
pre{background:#f7f6f3;padding:16px;border-radius:6px;white-space:pre-wrap;direction:ltr;text-align:left}
blockquote{margin:0;border-inline-start:3px solid;padding-inline-start:14px}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:6px 9px;text-align:start}
[data-type=callout]{display:flex;gap:10px;background:#f1f1ef;padding:14px;border-radius:6px;margin:8px 0}
ul[data-type=taskList]{list-style:none;padding-inline-start:0}ul[data-type=taskList] li{display:flex;gap:8px}
p{margin:.35em 0;min-height:1em}hr{border:0;border-top:1px solid #ddd}
</style></head><body><h1>${escapeHtml(req.title)}</h1>${body}</body></html>`
}

async function exportPage(req: ExportRequest): Promise<string | null> {
  const { canceled, filePath } = await dialog.showSaveDialog(win!, {
    defaultPath: `${safeName(req.title)}.${req.kind}`,
    filters: [{ name: req.kind.toUpperCase(), extensions: [req.kind] }]
  })
  if (canceled || !filePath) return null
  if (req.kind === 'md') {
    const folder = `${basename(filePath, extname(filePath))}_images`
    const content = req.content.replace(ASSET, (_m, name: string) => {
      mkdirSync(join(dirname(filePath), folder), { recursive: true })
      copyFileSync(storage.assetPath(name), join(dirname(filePath), folder, name))
      return `${encodeURIComponent(folder)}/${name}`
    })
    writeFileSync(filePath, `# ${req.title}\n\n${content}\n`, 'utf8')
  } else if (req.kind === 'html') {
    writeFileSync(filePath, htmlDocument(req), 'utf8')
  } else {
    const dir = mkdtempSync(join(tmpdir(), 'daftar-'))
    const printer = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } })
    try {
      writeFileSync(join(dir, 'page.html'), htmlDocument(req), 'utf8')
      await printer.loadFile(join(dir, 'page.html'))
      writeFileSync(filePath, await printer.webContents.printToPDF({ printBackground: true, pageSize: 'A4' }))
    } finally {
      printer.destroy()
      rmSync(dir, { recursive: true, force: true })
    }
  }
  return filePath
}

function openFiles(paths: string[]): void {
  if (!paths.length) return
  opened.push(...paths.map((p) => files.register(p)))
  win?.webContents.send('file-opened')
}

const arabic = () => storage.loadWorkspace()?.settings.lang !== 'en'
async function ask(message: string, buttons: string[]): Promise<number> {
  return (await dialog.showMessageBox(win!, { type: 'question', message, buttons, defaultId: 0, cancelId: buttons.length - 1, noLink: true })).response
}

async function saveFile(id: string, text: string): Promise<boolean> {
  const ar = arabic()
  const name = files.name(id)
  const force: { recreate: boolean; overwrite?: boolean; utf8?: boolean } = { recreate: true }
  for (;;) {
    const r = files.save(id, text, force)
    if (r === 'saved') return true
    const no = ar ? 'إلغاء' : 'Cancel'
    const answer = r === 'changed'
      ? await ask(ar ? `غيّر برنامج آخر الملف «${name}» بعد فتحه. هل تريد الكتابة فوقه؟` : `Another program changed "${name}" after you opened it. Overwrite it?`, [ar ? 'الكتابة فوقه' : 'Overwrite', no])
      : await ask(ar ? `في النص أحرف لا يدعمها ترميز «${name}» القديم. هل تريد حفظه بترميز UTF-8؟` : `The text has characters that the old encoding of "${name}" cannot hold. Save it as UTF-8?`, [ar ? 'حفظ بترميز UTF-8' : 'Save as UTF-8', no])
    if (answer !== 0) return false
    if (r === 'changed') force.overwrite = true
    else force.utf8 = true
  }
}

function registerIpc(): void {
  ipcMain.once('ready', () => {
    if (!process.env.DAFTAR_BENCH) return void setTimeout(() => storage.texts, 1500)
    console.log(`ready ${Math.round(Date.now() - process.getCreationTime()!)}`)
    app.quit()
  })
  ipcMain.handle('file:opened', () => { const list = opened; opened = []; return list })
  ipcMain.handle('file:pick', async () => {
    const r = await dialog.showOpenDialog(win!, { properties: ['openFile', 'multiSelections'], filters: [
      { name: 'Text', extensions: ['txt', 'md', 'markdown', 'log', 'ini', 'csv', 'json', 'xml', 'yml', 'yaml'] }, { name: '*', extensions: ['*'] }] })
    openFiles(r.filePaths)
  })
  ipcMain.handle('file:load', (_e, id: string) => files.load(id))
  ipcMain.handle('file:autosave', (_e, id: string, text: string) => files.save(id, text))
  ipcMain.handle('file:save', (_e, id: string, text: string) => saveFile(id, text))
  ipcMain.handle('file:close', async (_e, id: string) => {
    const draft = files.hasDraft(id) ? files.load(id) : null
    let stuck = !!draft
    try { if (draft?.ok) stuck = files.save(id, draft.text) !== 'saved' } catch { /* read-only or locked: ask */ }
    if (stuck) {
      const ar = arabic()
      const answer = await ask(ar ? `هل تريد حفظ التغييرات في «${files.name(id)}»؟` : `Save changes to "${files.name(id)}"?`, ar ? ['حفظ', 'عدم الحفظ', 'إلغاء'] : ['Save', "Don't save", 'Cancel'])
      if (answer === 2 || (answer === 0 && draft?.ok && !(await saveFile(id, draft.text)))) return false
    }
    files.forget(id)
    return true
  })
  // Windows lets only the user change a default app, so this opens the page where they do it.
  ipcMain.on('apps:default', () => void shell.openExternal('ms-settings:defaultapps?registeredAppUser=Daftar'))
  ipcMain.handle('workspace:load', () => storage.loadWorkspace())
  ipcMain.on('workspace:save', (_e, ws: Workspace) => {
    guarded(() => storage.saveWorkspace(ws))
    applyInstant(!!ws.settings.instant, ws.settings.lang === 'ar')
  })
  ipcMain.handle('page:load', (_e, id: string) => storage.loadPage(id))
  ipcMain.on('page:save', (_e, id: string, body: PageBody) => guarded(() => storage.savePage(id, body)))
  ipcMain.handle('page:delete', (_e, ids: string[]) => storage.deletePages(ids))
  ipcMain.handle('search', (_e, q: string) => storage.search(q))
  ipcMain.handle('image:save', (_e, bytes: ArrayBuffer, mime: string) => storage.saveImage(new Uint8Array(bytes), mime))
  ipcMain.handle('image:pick', async () => {
    const r = await dialog.showOpenDialog(win!, {
      properties: ['openFile'], filters: [{ name: 'Images', extensions: Object.keys(MIME) }]
    })
    if (r.canceled) return null
    return storage.saveImage(readFileSync(r.filePaths[0]), MIME[extname(r.filePaths[0]).slice(1).toLowerCase()])
  })
  ipcMain.handle('file:import', async (): Promise<ImportedFile[]> => {
    const r = await dialog.showOpenDialog(win!, {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Text / Markdown', extensions: ['txt', 'md', 'markdown', 'log'] }]
    })
    return r.filePaths.map((p) => ({
      name: basename(p, extname(p)),
      kind: /\.(md|markdown)$/i.test(p) ? 'md' : 'txt',
      text: decode(readFileSync(p)).text
    }))
  })
  ipcMain.handle('page:export', (_e, req: ExportRequest) => exportPage(req))
  ipcMain.on('chrome', (_e, dark: boolean) => {
    win?.setTitleBarOverlay({ color: '#00000000', symbolColor: dark ? '#d4d4d4' : '#37352f', height: 40 })
    win?.setBackgroundColor(dark ? '#191919' : '#ffffff')
  })
  ipcMain.on('data:open', () => void shell.openPath(storage.root))
}

// Two processes writing the same notes would overwrite each other.
const owner = () => join(app.getPath('userData'), 'running.pid')
/** The lock outlives a closing or killed process for a moment. Waiting for it beats not opening at all. */
async function becomeOnly(): Promise<boolean> {
  for (let i = 0; i < 50; i++) {
    if (app.requestSingleInstanceLock()) return true
    try { process.kill(Number(readFileSync(owner(), 'utf8')), 0); return false } catch { /* it is on its way out */ }
    await new Promise((ok) => setTimeout(ok, 100))
  }
  return false
}

function start(): void {
  mkdirSync(app.getPath('userData'), { recursive: true })
  writeFileSync(owner(), String(process.pid))
  app.on('will-quit', () => rmSync(owner(), { force: true }))
  app.on('second-instance', (_e, argv, cwd) => {
    openFiles(pathsIn(argv, cwd))
    showWindow()
  })
  app.on('before-quit', () => { quitting = true })
  void app.whenReady().then(() => {
    app.setAppUserModelId('app.daftar.notes')
    storage = new Storage(process.env.DAFTAR_DATA || join(app.getPath('documents'), 'Daftar'))
    files = new TextFiles(storage.root)
    openFiles(pathsIn(process.argv, process.cwd()))
    protocol.handle('daftar', serve)
    registerIpc()
    const settings = storage.loadWorkspace()?.settings
    applyInstant(!!settings?.instant, settings?.lang !== 'en')
    createWindow(!!tray && process.argv.includes('--hidden'))
  })
  app.on('window-all-closed', () => app.quit())
}

void becomeOnly().then((only) => (only ? start() : app.exit()))

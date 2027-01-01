export type Dir = 'auto' | 'ltr' | 'rtl'
export type Lang = 'ar' | 'en'
export type Theme = 'system' | 'light' | 'dark'

export interface PageMeta {
  id: string
  title: string
  icon: string | null
  cover: string | null
  parentId: string | null
  order: number
  favorite: boolean
  trashedAt: number | null
  createdAt: number
  updatedAt: number
  font: 'sans' | 'serif' | 'mono'
  small: boolean
  full: boolean
  dir: Dir
  /** A text file outside the notes folder: a tab only, edited as plain text and saved back to its own path. */
  file?: boolean
}

export type Encoding = 'utf-8' | 'utf-8-bom' | 'utf-16le' | 'utf-16be' | 'windows-1256'
export type FileContent =
  | { ok: true; path: string; encoding: Encoding; eol: string; text: string; saved: string | null }
  | { ok: false; path: string; error: string }
export type SaveResult = 'saved' | 'changed' | 'encoding' | 'missing'
export interface OpenedFile { id: string; name: string }

export interface Settings {
  lang: Lang
  theme: Theme
  sidebar: boolean
  sidebarWidth: number
  zoom: number
  spellcheck: boolean
  /** Keep the closed window loaded in the background. */
  instant?: boolean
}

export interface Workspace {
  version: 1
  pages: Record<string, PageMeta>
  tabs: string[]
  active: string | null
  expanded: string[]
  settings: Settings
}

/** `markdown` is set only on a freshly imported page; the editor converts it on first open. */
export interface PageBody {
  doc: unknown | null
  text: string
  markdown?: string
}

export type PageResult = { ok: true; body: PageBody } | { ok: false; error: string }
export interface ImportedFile { name: string; kind: 'md' | 'txt'; text: string }
export type ExportKind = 'md' | 'html' | 'pdf'
export interface ExportRequest { kind: ExportKind; title: string; content: string; dir: 'ltr' | 'rtl' }

export interface Api {
  loadWorkspace(): Promise<Workspace | null>
  saveWorkspace(ws: Workspace): void
  loadPage(id: string): Promise<PageResult>
  savePage(id: string, body: PageBody): void
  deletePages(ids: string[]): Promise<void>
  search(query: string): Promise<{ id: string; snippet: string }[]>
  saveImage(bytes: ArrayBuffer, mime: string): Promise<string>
  pickImage(): Promise<string | null>
  importFiles(): Promise<ImportedFile[]>
  exportPage(req: ExportRequest): Promise<string | null>
  takeOpened(): Promise<OpenedFile[]>
  onOpened(cb: () => void): () => void
  pickFiles(): Promise<void>
  loadFile(id: string): Promise<FileContent>
  /** Saves without asking anything. Unless it answers 'saved', the text is kept in a draft. */
  autosaveFile(id: string, text: string): Promise<SaveResult>
  /** Asks when something is in the way. False when the user cancelled. */
  saveFile(id: string, text: string): Promise<boolean>
  /** Asks only about text that could not be saved. False keeps the tab open. */
  closeFile(id: string): Promise<boolean>
  openDefaultApps(): void
  /** The first page is on screen and can be typed in. */
  ready(): void
  setChrome(dark: boolean): void
  openDataFolder(): void
  onSaveError(cb: (message: string) => void): () => void
}

import { createHash } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fold } from '../fold'
import type { PageBody, PageMeta, PageResult, Workspace } from '../shared'

const EXT: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif',
  'image/webp': 'webp', 'image/avif': 'avif', 'image/bmp': 'bmp'
}
export const MIME = Object.fromEntries(Object.entries(EXT).map(([m, e]) => [e, m]))
MIME.jpeg = 'image/jpeg'

const SAFE_ID = /^[\w-]{1,64}$/
const SAFE_ASSET = /^[a-f0-9]{32}\.[a-z]{3,4}$/

/** Goes through a temp file that reaches the disk first, so neither a crash nor a power cut truncates a note. */
export function writeSafe(path: string, data: string): void {
  const fd = openSync(path + '.tmp', 'w')
  try { writeFileSync(fd, data, 'utf8'); fsyncSync(fd) } finally { closeSync(fd) }
  renameSync(path + '.tmp', path)
}

/** Plain JSON files on disk. */
export class Storage {
  private index: Map<string, string> | null = null

  constructor(readonly root: string) {
    for (const d of ['pages', 'assets']) mkdirSync(join(root, d), { recursive: true })
  }

  /** Text of every page, for search. Read on first use: opening the app must not wait for all the notes. */
  get texts(): Map<string, string> {
    if (this.index) return this.index
    this.index = new Map()
    for (const f of readdirSync(join(this.root, 'pages'))) {
      if (!f.endsWith('.json')) continue
      try {
        this.index.set(f.slice(0, -5), JSON.parse(readFileSync(join(this.root, 'pages', f), 'utf8')).text ?? '')
      } catch { /* surfaced to the user when the page is opened */ }
    }
    return this.index
  }

  private pagePath(id: string): string {
    if (!SAFE_ID.test(id)) throw new Error('Invalid page id')
    return join(this.root, 'pages', `${id}.json`)
  }

  assetPath(name: string): string {
    if (!SAFE_ASSET.test(name)) throw new Error('Invalid asset name')
    return join(this.root, 'assets', name)
  }

  loadWorkspace(): Workspace | null {
    const path = join(this.root, 'workspace.json')
    for (const p of [path, path + '.bak']) {
      try { return JSON.parse(readFileSync(p, 'utf8')) } catch { /* try the next copy */ }
    }
    if (existsSync(path)) renameSync(path, `${path}.corrupt-${Date.now()}`)
    const ids = [...this.texts.keys()]
    return ids.length ? this.rebuild(ids) : null
  }

  /** The index is lost but pages survive: list them again, titled by their first line. */
  private rebuild(ids: string[]): Workspace {
    const now = Date.now()
    const pages: Record<string, PageMeta> = {}
    ids.forEach((id, order) => {
      pages[id] = {
        id, order, title: (this.texts.get(id) ?? '').split('\n')[0].slice(0, 80), icon: null, cover: null,
        parentId: null, favorite: false, trashedAt: null, createdAt: now, updatedAt: now,
        font: 'sans', small: false, full: false, dir: 'auto'
      }
    })
    return {
      version: 1, pages, tabs: [ids[0]], active: ids[0], expanded: [],
      settings: { lang: 'ar', theme: 'system', sidebar: true, sidebarWidth: 260, zoom: 1, spellcheck: false }
    }
  }

  saveWorkspace(ws: Workspace): void {
    const path = join(this.root, 'workspace.json')
    if (existsSync(path)) {
      const old = readFileSync(path, 'utf8')
      try { JSON.parse(old); writeSafe(path + '.bak', old) } catch { /* keep the last good backup */ }
    }
    writeSafe(path, JSON.stringify(ws))
  }

  loadPage(id: string): PageResult {
    const path = this.pagePath(id)
    if (!existsSync(path)) return { ok: true, body: { doc: null, text: '' } }
    try { return { ok: true, body: JSON.parse(readFileSync(path, 'utf8')) } }
    catch (e) { return { ok: false, error: `${path}: ${(e as Error).message}` } }
  }

  savePage(id: string, body: PageBody): void {
    writeSafe(this.pagePath(id), JSON.stringify(body))
    this.index?.set(id, body.text)
  }

  deletePages(ids: string[]): void {
    for (const id of ids) { rmSync(this.pagePath(id), { force: true }); this.index?.delete(id) }
  }

  search(query: string): { id: string; snippet: string }[] {
    const q = fold(query.trim())
    if (!q) return []
    const out: { id: string; snippet: string }[] = []
    for (const [id, text] of this.texts) {
      const line = text.split('\n').find((l) => fold(l).includes(q))
      if (line === undefined) continue
      const at = Math.max(0, fold(line).indexOf(q) - 30)
      out.push({ id, snippet: (at ? '…' : '') + line.slice(at, at + 110) })
    }
    return out
  }

  saveImage(bytes: Uint8Array, mime: string): string {
    const ext = EXT[mime]
    if (!ext) throw new Error(`Unsupported image type: ${mime}`)
    const name = `${createHash('sha256').update(bytes).digest('hex').slice(0, 32)}.${ext}`
    if (!existsSync(this.assetPath(name))) writeFileSync(this.assetPath(name), bytes)
    return `daftar://asset/${name}`
  }
}

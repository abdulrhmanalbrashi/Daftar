import { useSyncExternalStore } from 'react'
import type { Api, PageBody, PageMeta, PageResult, Settings, Workspace } from '../../shared'
import { translate } from './i18n'
import { welcome } from './welcome'

declare global { interface Window { api: Api } }

let ws: Workspace
let saveTimer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

export const getWorkspace = () => ws
export function useWorkspace<T>(select: (w: Workspace) => T): T {
  return useSyncExternalStore(subscribe, () => select(ws))
}

function set(patch: Partial<Workspace>): void {
  ws = { ...ws, ...patch }
  emit()
  clearTimeout(saveTimer)
  saveTimer = setTimeout(flushWorkspace, 300)
}
export function flushWorkspace(): void {
  clearTimeout(saveTimer)
  saveTimer = undefined
  window.api.saveWorkspace(ws)
}

// ---- save status and toasts
type Status = 'saved' | 'saving' | 'failed'
let ui: { status: Status; toast: string | null } = { status: 'saved', toast: null }
let toastTimer: ReturnType<typeof setTimeout> | undefined
const setUi = (p: Partial<typeof ui>) => { ui = { ...ui, ...p }; emit() }
export const useUi = () => useSyncExternalStore(subscribe, () => ui)
export const setStatus = (status: Status) => { if (ui.status !== status) setUi({ status }) }
export function toast(message: string): void {
  clearTimeout(toastTimer)
  setUi({ toast: message })
  toastTimer = setTimeout(() => setUi({ toast: null }), 4000)
}

let markReady = () => {}
export const whenReady = new Promise<void>((ok) => { markReady = ok })
export const announceReady = () => { requestAnimationFrame(() => setTimeout(markReady)) }
void whenReady.then(() => window.api.ready())

// ---- pages
const newId = () => crypto.randomUUID()

function makePage(patch: Partial<PageMeta>): PageMeta {
  const now = Date.now()
  return {
    id: newId(), title: '', icon: null, cover: null, parentId: null, order: now, favorite: false, trashedAt: null,
    createdAt: now, updatedAt: now, font: 'sans', small: false, full: false, dir: 'auto', ...patch
  }
}

let first: { id: string; result: PageResult } | undefined
/** The page shown at startup, already read so that it is part of the first paint. */
export async function readFirst(id: string): Promise<void> { first = { id, result: await window.api.loadPage(id) } }
export function takeFirst(id: string): PageResult | null {
  const result = first?.id === id ? first.result : null
  first = undefined
  return result
}

export async function init(): Promise<void> {
  const loaded = await window.api.loadWorkspace()
  if (loaded) { ws = loaded; return }
  const page = makePage({ title: 'أهلًا بك في دفتر', icon: '👋', cover: 'g:0' })
  window.api.savePage(page.id, { doc: welcome, text: '' })
  ws = {
    version: 1, pages: { [page.id]: page }, tabs: [page.id], active: page.id, expanded: [],
    settings: { lang: 'ar', theme: 'system', sidebar: true, sidebarWidth: 260, zoom: 1, spellcheck: false }
  }
  flushWorkspace()
}

export const childrenOf = (w: Workspace, parentId: string | null): PageMeta[] =>
  Object.values(w.pages).filter((p) => p.parentId === parentId && !p.trashedAt && !p.file).sort((a, b) => a.order - b.order)

function descendants(id: string): string[] {
  return Object.values(ws.pages).filter((p) => p.parentId === id).flatMap((p) => [p.id, ...descendants(p.id)])
}

export function updatePage(id: string, patch: Partial<PageMeta>): void {
  if (ws.pages[id]) set({ pages: { ...ws.pages, [id]: { ...ws.pages[id], ...patch } } })
}
export const updateSettings = (patch: Partial<Settings>) => set({ settings: { ...ws.settings, ...patch } })

export function openPage(id: string): void {
  if (ws.pages[id]) set({ active: id, tabs: ws.tabs.includes(id) ? ws.tabs : [...ws.tabs, id] })
}
function withoutTabs(ids: string[]): Pick<Workspace, 'tabs' | 'active'> {
  const tabs = ws.tabs.filter((t) => !ids.includes(t))
  if (ws.active && !ids.includes(ws.active)) return { tabs, active: ws.active }
  const at = ws.tabs.indexOf(ws.active ?? '')
  return { tabs, active: tabs[Math.min(Math.max(at, 0), tabs.length - 1)] ?? null }
}
const closing = new Set<string>()
export async function closeTab(id: string): Promise<void> {
  if (!ws.pages[id]?.file) return set(withoutTabs([id]))
  if (closing.has(id)) return
  closing.add(id)
  try {
    flushEditors()
    if (!(await window.api.closeFile(id))) return
    const tabs = withoutTabs([id])
    const { [id]: _gone, ...pages } = ws.pages
    set({ pages, ...tabs })
  } catch (e) { toast((e as Error).message) } finally { closing.delete(id) }
}
/** Files opened from Explorer, the command line or the Open dialog. */
export async function takeOpened(): Promise<void> {
  for (const f of await window.api.takeOpened()) {
    if (!ws.pages[f.id]) set({ pages: { ...ws.pages, [f.id]: makePage({ id: f.id, title: f.name, file: true }) } })
    openPage(f.id)
  }
}
export function moveTab(id: string, before: string): void {
  const tabs = ws.tabs.filter((t) => t !== id)
  tabs.splice(tabs.indexOf(before), 0, id)
  set({ tabs })
}
export function cycleTab(step: number): void {
  if (!ws.tabs.length) return
  const at = ws.tabs.indexOf(ws.active ?? '')
  set({ active: ws.tabs[(at + step + ws.tabs.length) % ws.tabs.length] })
}

export function createPage(patch: Partial<PageMeta> = {}, body?: PageBody, open = true): string {
  const page = makePage(patch)
  if (body) window.api.savePage(page.id, body)
  const expanded = page.parentId && !ws.expanded.includes(page.parentId) ? [...ws.expanded, page.parentId] : ws.expanded
  set({ pages: { ...ws.pages, [page.id]: page }, expanded })
  if (open) openPage(page.id)
  return page.id
}
export async function duplicatePage(id: string): Promise<void> {
  flushEditors()
  const r = await window.api.loadPage(id)
  if (!r.ok) return toast(r.error)
  const { id: _id, createdAt: _c, updatedAt: _u, ...meta } = ws.pages[id]
  const title = `${translate(ws.settings.lang, 'copy')} ${meta.title || translate(ws.settings.lang, 'untitled')}`
  createPage({ ...meta, title, order: meta.order + 0.5, favorite: false }, r.body)
}
export function toggleExpanded(id: string): void {
  set({ expanded: ws.expanded.includes(id) ? ws.expanded.filter((x) => x !== id) : [...ws.expanded, id] })
}

/** Move a page next to, or inside, another one. Refuses to put a page inside its own descendants. */
export function movePage(id: string, target: string, where: 'before' | 'after' | 'inside'): void {
  if (id === target || descendants(id).includes(target)) return
  if (where === 'inside') {
    updatePage(id, { parentId: target, order: Date.now() })
    if (!ws.expanded.includes(target)) toggleExpanded(target)
    return
  }
  const parentId = ws.pages[target].parentId
  const list = childrenOf(ws, parentId).filter((p) => p.id !== id)
  list.splice(list.findIndex((p) => p.id === target) + (where === 'after' ? 1 : 0), 0, ws.pages[id])
  const pages = { ...ws.pages }
  list.forEach((p, order) => { pages[p.id] = { ...p, parentId, order } })
  set({ pages })
}

/** Children go to the trash with their parent and share its timestamp, so restoring brings back exactly that group. */
export function trashPage(id: string): void {
  const at = Date.now()
  const ids = [id, ...descendants(id).filter((d) => !ws.pages[d].trashedAt)]
  const pages = { ...ws.pages }
  for (const i of ids) pages[i] = { ...pages[i], trashedAt: at }
  set({ pages, ...withoutTabs(ids) })
}
export function restorePage(id: string): void {
  const at = ws.pages[id].trashedAt
  const pages = { ...ws.pages }
  for (const i of [id, ...descendants(id)]) if (pages[i].trashedAt === at) pages[i] = { ...pages[i], trashedAt: null }
  const parent = pages[id].parentId
  if (parent && (!pages[parent] || pages[parent].trashedAt)) pages[id] = { ...pages[id], parentId: null }
  set({ pages })
  openPage(id)
}
export async function deletePage(id: string): Promise<void> {
  const ids = [id, ...descendants(id)]
  const pages = { ...ws.pages }
  for (const i of ids) delete pages[i]
  set({ pages, ...withoutTabs(ids) })
  await window.api.deletePages(ids)
}

// ---- the open editor registers how to flush its pending edits
const flushers = new Set<() => void>()
export function registerFlush(fn: () => void): () => void { flushers.add(fn); return () => { flushers.delete(fn) } }
export const flushEditors = () => flushers.forEach((f) => f())

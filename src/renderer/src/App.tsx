import { FileText, PanelLeft, Plus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PageMeta } from '../../shared'
import { fold } from './fold'
import { useT } from './i18n'
import { FilePage } from './FilePage'
import { Sidebar } from './Sidebar'
import { closeTab, createPage, cycleTab, flushEditors, flushWorkspace, getWorkspace, moveTab, openPage, setStatus, takeOpened, toast, updateSettings, useUi, useWorkspace } from './store'
import { IconButton } from './ui'

// Not React.lazy: it holds back what it loaded for up to 300 ms once a fallback has been on screen.
let Page: typeof import('./Page').Page | undefined
export const loadPageView = () => import('./Page').then((m) => { Page = m.Page })
function NoteView({ page }: { page: PageMeta }) {
  const [, setLoaded] = useState(!!Page)
  useEffect(() => { if (!Page) void loadPageView().then(() => setLoaded(true)) }, [])
  return Page && <Page page={page} />
}

function Tabs() {
  const t = useT()
  const w = useWorkspace((x) => x)
  const drag = useRef<string | null>(null)
  return (
    <div className="titlebar">
      <IconButton label={t('toggleSidebar')} onClick={() => updateSettings({ sidebar: !w.settings.sidebar })}><PanelLeft size={17} className="flip" /></IconButton>
      <div className="tabs" role="tablist">
        {w.tabs.map((id) => {
          const p = w.pages[id]
          return p && (
            <div key={id} className={`tab${id === w.active ? ' active' : ''}`} draggable onDragStart={() => { drag.current = id }} onDragEnd={() => { drag.current = null }}
              onDragOver={(e) => { if (drag.current) e.preventDefault(); if (drag.current && drag.current !== id) moveTab(drag.current, id) }}
              onAuxClick={(e) => { if (e.button === 1) void closeTab(id) }}>
              <button type="button" role="tab" aria-selected={id === w.active} onClick={() => openPage(id)}>{p.icon ?? <FileText size={14} />}<span dir="auto">{p.title || t('untitled')}</span></button>
              <IconButton label={t('closeTab')} onClick={() => void closeTab(id)}><X size={13} /></IconButton>
            </div>
          )
        })}
        <IconButton label={t('newPage')} onClick={() => createPage()}><Plus size={17} /></IconButton>
      </div>
    </div>
  )
}

function SearchDialog({ onClose }: { onClose: () => void }) {
  const t = useT()
  const pages = useWorkspace((w) => w.pages)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<{ id: string; snippet: string }[]>([])
  const [at, setAt] = useState(0)
  useEffect(() => {
    let live = true
    flushEditors()
    void window.api.search(query).then((h) => { if (live) setHits(h) })
    setAt(0)
    return () => { live = false }
  }, [query])
  const results = useMemo(() => {
    const live = Object.values(pages).filter((p) => !p.trashedAt && !p.file).sort((a, b) => b.updatedAt - a.updatedAt)
    const q = fold(query.trim())
    if (!q) return live.slice(0, 12).map((p) => ({ p, snippet: '' }))
    const snippet = new Map(hits.map((h) => [h.id, h.snippet]))
    const named = live.filter((p) => fold(p.title).includes(q))
    return [...named, ...live.filter((p) => !named.includes(p) && snippet.has(p.id))].slice(0, 40).map((p) => ({ p, snippet: snippet.get(p.id) ?? '' }))
  }, [pages, query, hits])
  const go = (i: number) => { if (results[i]) { openPage(results[i].p.id); onClose() } }
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="search-dialog" role="dialog" aria-label={t('search')}>
        <input autoFocus dir={query ? 'auto' : undefined} value={query} placeholder={t('searchPages')} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => {
          if (e.key === 'Escape') onClose()
          else if (e.key === 'Enter') go(at)
          else if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(at + 1, results.length - 1)) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(at - 1, 0)) }
        }} />
        <div className="search-results">
          {results.length === 0 && <p className="empty">{t('noResults')}</p>}
          {results.map(({ p, snippet }, i) => (
            <button type="button" key={p.id} className={`menu-item${i === at ? ' active' : ''}`} onMouseMove={() => setAt(i)} onClick={() => go(i)}>
              <span className="menu-icon">{p.icon ?? <FileText size={16} />}</span>
              <span className="menu-label"><b dir="auto">{p.title || t('untitled')}</b>{snippet && <small dir="auto">{snippet}</small>}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export function App() {
  const t = useT()
  const settings = useWorkspace((w) => w.settings)
  const page = useWorkspace((w) => (w.active ? w.pages[w.active] : undefined))
  const { toast: message } = useUi()
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    document.documentElement.lang = settings.lang
    document.documentElement.dir = settings.lang === 'ar' ? 'rtl' : 'ltr'
  }, [settings.lang])
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && mq.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      window.api.setChrome(dark)
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [settings.theme])
  useEffect(() => window.api.onOpened(() => void takeOpened()), [])
  useEffect(() => window.api.onSaveError((m) => { setStatus('failed'); toast(`${t('saveFailed')}: ${m}`) }), [t])
  useEffect(() => {
    // `code` rather than `key`: on an Arabic layout Ctrl+K reports an Arabic letter.
    const key = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey) return
      const { zoom, sidebar } = getWorkspace().settings
      const setZoom = (z: number) => updateSettings({ zoom: Math.round(Math.max(0.6, Math.min(2, z)) * 10) / 10 })
      const run: Record<string, () => void> = {
        KeyK: () => setSearching(true), KeyN: () => createPage(), KeyT: () => createPage(), KeyO: () => void window.api.pickFiles(),
        KeyW: () => { const { active } = getWorkspace(); if (active) void closeTab(active) },
        Tab: () => cycleTab(e.shiftKey ? -1 : 1), Backslash: () => updateSettings({ sidebar: !sidebar }),
        Equal: () => setZoom(zoom + 0.1), Minus: () => setZoom(zoom - 0.1), Digit0: () => setZoom(1)
      }
      if (!run[e.code] || (e.shiftKey && !['Tab', 'Equal'].includes(e.code))) return
      e.preventDefault()
      e.stopPropagation()
      run[e.code]()
    }
    const leave = () => { flushEditors(); flushWorkspace() }
    addEventListener('keydown', key, true)
    const hide = () => { if (document.hidden) leave() }
    addEventListener('beforeunload', leave)
    document.addEventListener('visibilitychange', hide)
    return () => { document.removeEventListener('visibilitychange', hide); removeEventListener('keydown', key, true); removeEventListener('beforeunload', leave) }
  }, [])

  return (
    <div className="app">
      <Tabs />
      <div className="body">
        <Sidebar onSearch={() => setSearching(true)} />
        <main>{page?.file ? <FilePage key={page.id} page={page} /> : page ? <NoteView key={page.id} page={page} /> : (
          <div className="no-page"><span>📖</span><p>{t('emptyState')}</p><button type="button" className="primary" onClick={() => createPage()}>{t('newPage')}</button></div>
        )}</main>
      </div>
      {searching && <SearchDialog onClose={() => setSearching(false)} />}
      {message && <div className="toast" role="status"><bdi>{message}</bdi></div>}
    </div>
  )
}

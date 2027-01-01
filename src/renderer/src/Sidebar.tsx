import { ChevronRight, FileText, FolderOpen, Import, MoreHorizontal, Plus, Search, Settings as Gear, SquarePen, Star, Trash2, Copy } from 'lucide-react'
import { useState } from 'react'
import type { Lang, PageMeta, Theme } from '../../shared'
import { useT } from './i18n'
import { ConfirmDelete, Toggle } from './controls'
import { childrenOf, createPage, duplicatePage, movePage, openPage, restorePage, toast, toggleExpanded, trashPage, updatePage, updateSettings, useWorkspace } from './store'
import { IconButton, MenuItem, Popover, Segmented, rectOf } from './ui'

type Where = 'before' | 'after' | 'inside'
let dragged: string | null = null

function Row({ page, depth, tree }: { page: PageMeta; depth: number; tree: boolean }) {
  const t = useT()
  const w = useWorkspace((x) => x)
  const [menu, setMenu] = useState<DOMRect | null>(null)
  const [where, setWhere] = useState<Where | null>(null)
  const kids = tree ? childrenOf(w, page.id) : []
  const open = tree && w.expanded.includes(page.id)
  return <>
    <div className={`row${w.active === page.id ? ' active' : ''}${where ? ` drop-${where}` : ''}`} style={{ paddingInlineStart: 6 + depth * 14 }}
      draggable={tree} onDragStart={(e) => { dragged = page.id; e.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => { dragged = null }}
      onDragOver={(e) => {
        if (!tree || !dragged || dragged === page.id) return
        e.preventDefault()
        const r = rectOf(e)
        const y = (e.clientY - r.top) / r.height
        setWhere(y < 0.28 ? 'before' : y > 0.72 ? 'after' : 'inside')
      }}
      onDragLeave={() => setWhere(null)}
      onDrop={(e) => { e.preventDefault(); if (dragged && where) movePage(dragged, page.id, where); setWhere(null) }}>
      {tree && <button type="button" className={`chevron${open ? ' open' : ''}`} aria-expanded={open} aria-label={page.title || t('untitled')} onClick={() => toggleExpanded(page.id)}><ChevronRight size={14} /></button>}
      <button type="button" className="row-main" onClick={() => openPage(page.id)}>
        <span className="row-icon">{page.icon ?? <FileText size={16} />}</span><span className="row-title" dir="auto">{page.title || t('untitled')}</span>
      </button>
      <IconButton label={t('more')} onClick={(e) => setMenu(rectOf(e))}><MoreHorizontal size={15} /></IconButton>
      {tree && <IconButton label={t('addInside')} onClick={() => createPage({ parentId: page.id })}><Plus size={15} /></IconButton>}
    </div>
    {open && (kids.length ? kids.map((k) => <Row key={k.id} page={k} depth={depth + 1} tree />)
      : <p className="row-empty" style={{ paddingInlineStart: 34 + depth * 14 }}>{t('noPagesInside')}</p>)}
    {menu && <Popover anchor={menu} onClose={() => setMenu(null)}>
      <MenuItem icon={<Star size={16} />} label={t(page.favorite ? 'removeFavorite' : 'addFavorite')} onClick={() => { updatePage(page.id, { favorite: !page.favorite }); setMenu(null) }} />
      <MenuItem icon={<Copy size={16} />} label={t('duplicate')} onClick={() => { setMenu(null); void duplicatePage(page.id) }} />
      <MenuItem icon={<Trash2 size={16} />} danger label={t('moveToTrash')} onClick={() => { setMenu(null); trashPage(page.id) }} />
    </Popover>}
  </>
}

export function Sidebar({ onSearch }: { onSearch: () => void }) {
  const t = useT()
  const w = useWorkspace((x) => x)
  const [panel, setPanel] = useState<{ kind: 'trash' | 'settings'; anchor: DOMRect } | null>(null)
  const favorites = Object.values(w.pages).filter((p) => p.favorite && !p.trashedAt)
  const trash = Object.values(w.pages).filter((p) => p.trashedAt).sort((a, b) => b.trashedAt! - a.trashedAt!)

  const importFiles = async () => {
    try {
      for (const f of await window.api.importFiles()) {
        createPage({ title: f.name }, f.kind === 'md' ? { doc: null, text: '', markdown: f.text } : {
          text: f.text,
          doc: { type: 'doc', content: f.text.split(/\r?\n/).map((l) => ({ type: 'paragraph', ...(l ? { content: [{ type: 'text', text: l }] } : {}) })) }
        })
      }
    } catch (e) { toast(`${t('importFailed')}: ${(e as Error).message}`) }
  }
  const resize = (e: React.PointerEvent) => {
    e.preventDefault()
    const rtl = document.documentElement.dir === 'rtl'
    const move = (m: PointerEvent) => updateSettings({ sidebarWidth: Math.max(200, Math.min(440, rtl ? innerWidth - m.clientX : m.clientX)) })
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up) }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
  }
  return (
    <aside className={`sidebar${w.settings.sidebar ? '' : ' hidden'}`} style={{ width: w.settings.sidebar ? w.settings.sidebarWidth : 0 }} inert={!w.settings.sidebar}>
      <div className="sidebar-inner" style={{ width: w.settings.sidebarWidth }}>
        <MenuItem icon={<Search size={17} />} label={t('search')} hint="Ctrl+K" onClick={onSearch} />
        <MenuItem icon={<SquarePen size={17} />} label={t('newPage')} hint="Ctrl+N" onClick={() => createPage()} />
        <div className="tree">
          {favorites.length > 0 && <><h4>{t('favorites')}</h4>{favorites.map((p) => <Row key={p.id} page={p} depth={0} tree={false} />)}</>}
          <h4>{t('pages')}</h4>
          {childrenOf(w, null).map((p) => <Row key={p.id} page={p} depth={0} tree />)}
          <MenuItem icon={<Plus size={17} />} label={t('newPage')} onClick={() => createPage()} />
        </div>
        <div className="sidebar-foot">
          <MenuItem icon={<FileText size={17} />} label={t('openFile')} hint="Ctrl+O" onClick={() => void window.api.pickFiles()} />
          <MenuItem icon={<Import size={17} />} label={t('import')} hint=".txt .md" onClick={() => void importFiles()} />
          <div onClickCapture={(e) => setPanel({ kind: 'trash', anchor: rectOf(e) })}><MenuItem icon={<Trash2 size={17} />} label={t('trash')} hint={trash.length || undefined} onClick={() => {}} /></div>
          <div onClickCapture={(e) => setPanel({ kind: 'settings', anchor: rectOf(e) })}><MenuItem icon={<Gear size={17} />} label={t('settings')} onClick={() => {}} /></div>
        </div>
      </div>
      <div className="sidebar-resize" onPointerDown={resize} />
      {panel?.kind === 'trash' && <Popover anchor={panel.anchor} onClose={() => setPanel(null)} className="trash-panel">
        {trash.length === 0 && <p className="empty">{t('trashEmpty')}</p>}
        {trash.map((p) => <div className="trash-row" key={p.id}>
          <button type="button" className="row-main" onClick={() => openPage(p.id)}><span className="row-icon">{p.icon ?? <FileText size={16} />}</span><span className="row-title" dir="auto">{p.title || t('untitled')}</span></button>
          <button type="button" onClick={() => restorePage(p.id)}>{t('restore')}</button><ConfirmDelete id={p.id} />
        </div>)}
      </Popover>}
      {panel?.kind === 'settings' && <Popover anchor={panel.anchor} onClose={() => setPanel(null)} className="settings-panel">
        <h4>{t('language')}</h4>
        <Segmented<Lang> value={w.settings.lang} options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} onChange={(lang) => { setPanel(null); updateSettings({ lang }) }} />
        <h4>{t('theme')}</h4>
        <Segmented<Theme> value={w.settings.theme} options={(['system', 'light', 'dark'] as const).map((v) => ({ value: v, label: t(v) }))} onChange={(theme) => updateSettings({ theme })} />
        <Toggle label={t('spellcheck')} on={w.settings.spellcheck} onChange={(spellcheck) => updateSettings({ spellcheck })} />
        <Toggle label={t('instant')} on={!!w.settings.instant} onChange={(instant) => updateSettings({ instant })} />
        <MenuItem icon={<FileText size={16} />} label={t('defaultApp')} hint={t('open')} onClick={() => window.api.openDefaultApps()} />
        <MenuItem icon={<FolderOpen size={16} />} label={t('dataFolder')} hint={t('open')} onClick={() => window.api.openDataFolder()} />
      </Popover>}
    </aside>
  )
}

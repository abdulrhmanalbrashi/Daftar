import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import { ArrowDown, ArrowUp, Copy, FileDown, FileText, ImageIcon, MoreHorizontal, Search, Smile, Star, Trash2, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Dir, ExportKind, PageMeta, PageResult } from '../../shared'
import { detectDir } from './dir'
import { loadHighlight, NoteEditor } from './Editor'
import { randomEmoji } from './emoji'
import { EmojiPicker } from './EmojiPicker'
import { findGo, findState, replaceMatches } from './find'
import { ConfirmDelete, Toggle } from './controls'
import { useT } from './i18n'
import { duplicatePage, flushEditors, openPage, restorePage, toast, takeFirst, trashPage, updatePage, updateSettings, useUi, useWorkspace } from './store'
import { IconButton, MenuItem, Popover, Segmented, rectOf } from './ui'

export const COVERS = [
  'linear-gradient(120deg,#f6d365,#fda085)', 'linear-gradient(120deg,#a1c4fd,#c2e9fb)', 'linear-gradient(120deg,#84fab0,#8fd3f4)',
  'linear-gradient(120deg,#fbc2eb,#a6c1ee)', 'linear-gradient(120deg,#30cfd0,#330867)', 'linear-gradient(120deg,#e0c3fc,#8ec5fc)',
  'linear-gradient(120deg,#ff9a9e,#fecfef)', 'linear-gradient(120deg,#2c3e50,#4ca1af)', '#e9e5dd', '#d9e6e0', '#dfe5ee', '#37352f'
]
const coverStyle = (c: string) => c.startsWith('g:') ? { background: COVERS[+c.slice(2)] ?? COVERS[0] } : { backgroundImage: `url("${c}")` }

const needsGrammars = (r: PageResult) => r.ok && (r.body.markdown !== undefined || JSON.stringify(r.body.doc).includes('"codeBlock"'))

export function Page({ page }: { page: PageMeta }) {
  const t = useT()
  const settings = useWorkspace((w) => w.settings)
  const [result, setResult] = useState<PageResult | null>(() => { const r = takeFirst(page.id); return r && !needsGrammars(r) ? r : null })
  const [editor, setEditor] = useState<Editor | null>(null)
  const [finding, setFinding] = useState(false)
  const [picker, setPicker] = useState<{ kind: 'icon' | 'cover'; anchor: DOMRect } | null>(null)
  const title = useRef<HTMLTextAreaElement>(null)
  const trashed = !!page.trashedAt
  const dir = page.dir === 'auto' ? detectDir(page.title) ?? (settings.lang === 'ar' ? 'rtl' : 'ltr') : page.dir

  useEffect(() => { 
    if (result) return
    void window.api.loadPage(page.id).then(async (r) => {
      if (needsGrammars(r)) await loadHighlight()
      setResult(r)
    })
  }, [page.id])
  useEffect(() => { if (editor && !page.title && !trashed) title.current?.focus() }, [editor])
  useLayoutEffect(() => {
    const fit = () => { const el = title.current; if (el) { el.style.height = '0'; el.style.height = `${el.scrollHeight}px` } }
    fit()
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [page.title, page.full, settings.zoom, settings.sidebar, result])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.ctrlKey && e.code === 'KeyF') { e.preventDefault(); setFinding(true) } }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  return <>
    <TopBar page={page} editor={editor} dir={dir} />
    {trashed && <div className="trash-banner">{t('inTrash')}
      <button type="button" onClick={() => restorePage(page.id)}>{t('restore')}</button>
      <ConfirmDelete id={page.id} />
    </div>}
    {finding && editor && <FindBar editor={editor} onClose={() => { findGo(editor, '', 0); setFinding(false); editor.commands.focus() }} />}
    <div className="page-scroll">
      {page.cover && <div className="cover" style={coverStyle(page.cover)}>
        {!trashed && <button type="button" onClick={(e) => setPicker({ kind: 'cover', anchor: rectOf(e) })}>{t('changeCover')}</button>}
      </div>}
      <article className={`page font-${page.font}${page.small ? ' small' : ''}${page.full ? ' full' : ''}${page.cover ? ' with-cover' : ''}`}
        dir={dir} style={{ '--zoom': settings.zoom } as React.CSSProperties}>
        {page.icon && <button type="button" className="page-icon" disabled={trashed} onClick={(e) => setPicker({ kind: 'icon', anchor: rectOf(e) })}>{page.icon}</button>}
        {!trashed && <div className="page-adders">
          {!page.icon && <button type="button" onClick={() => void randomEmoji().then((icon) => updatePage(page.id, { icon }))}><Smile size={15} />{t('addIcon')}</button>}
          {!page.cover && <button type="button" onClick={() => updatePage(page.id, { cover: `g:${Math.floor(Math.random() * COVERS.length)}` })}><ImageIcon size={15} />{t('addCover')}</button>}
        </div>}
        <textarea ref={title} className="page-title" rows={1} value={page.title} readOnly={trashed} placeholder={t('untitled')} spellCheck={settings.spellcheck}
          onChange={(e) => updatePage(page.id, { title: e.target.value.replace(/\n/g, ' '), updatedAt: Date.now() })}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            const end = e.currentTarget.selectionStart === page.title.length
            if (e.key === 'Enter' || (e.key === 'ArrowDown' && end)) { e.preventDefault(); editor?.commands.focus('start') }
          }} />
        {result?.ok && <NoteEditor pageId={page.id} body={result.body} editable={!trashed} dir={dir} spellcheck={settings.spellcheck}
          onReady={setEditor} onBroken={(error) => setResult({ ok: false, error })} />}
        {result && !result.ok && <div className="page-error"><b>{t('pageError')}</b><code dir="ltr">{result.error}</code></div>}
      </article>
    </div>
    {editor && <StatusBar editor={editor} />}
    {picker?.kind === 'icon' && <EmojiPicker anchor={picker.anchor} onClose={() => setPicker(null)}
      onPick={(icon) => updatePage(page.id, { icon })} onRemove={() => updatePage(page.id, { icon: null })} />}
    {picker?.kind === 'cover' && <Popover anchor={picker.anchor} onClose={() => setPicker(null)} className="cover-picker">
      <div className="cover-grid">{COVERS.map((c, i) => <button type="button" key={c} aria-label={`${t('changeCover')} ${i + 1}`} style={{ background: c }} onClick={() => updatePage(page.id, { cover: `g:${i}` })} />)}</div>
      <MenuItem icon={<ImageIcon size={16} />} label={t('uploadImage')} onClick={async () => {
        setPicker(null)
        try { const cover = await window.api.pickImage(); if (cover) updatePage(page.id, { cover }) } catch { toast(t('imageFailed')) }
      }} />
      <MenuItem icon={<Trash2 size={16} />} label={t('remove')} onClick={() => { updatePage(page.id, { cover: null }); setPicker(null) }} />
    </Popover>}
  </>
}

function TopBar({ page, editor, dir }: { page: PageMeta; editor: Editor | null; dir: 'ltr' | 'rtl' }) {
  const t = useT()
  const pages = useWorkspace((w) => w.pages)
  const { status } = useUi()
  const [menu, setMenu] = useState<DOMRect | null>(null)
  const trail: PageMeta[] = []
  for (let p: PageMeta | undefined = page; p && trail.length < 20; p = p.parentId ? pages[p.parentId] : undefined) trail.unshift(p)

  const exportAs = async (kind: ExportKind) => {
    setMenu(null)
    if (!editor) return
    flushEditors()
    try {
      const path = await window.api.exportPage({ kind, dir, title: page.title || t('untitled'), content: kind === 'md' ? editor.getMarkdown() : editor.getHTML() })
      if (path) toast(`${t('exported')}: ${path}`)
    } catch (e) { toast(`${t('exportFailed')}: ${(e as Error).message}`) }
  }
  return (
    <header className="topbar">
      <nav className="crumbs">{trail.map((p, i) => <span key={p.id}>{i > 0 && <em>/</em>}
        <button type="button" onClick={() => openPage(p.id)}>{p.icon ?? <FileText size={15} />}<span dir="auto">{p.title || t('untitled')}</span></button></span>)}</nav>
      <span className={`save-state ${status}`}>{t(status === 'failed' ? 'saveFailed' : status)}</span>
      {!page.trashedAt && <>
        <IconButton label={t(page.favorite ? 'removeFavorite' : 'addFavorite')} active={page.favorite} className="star" onClick={() => updatePage(page.id, { favorite: !page.favorite })}>
          <Star size={17} fill={page.favorite ? 'currentColor' : 'none'} /></IconButton>
        <IconButton label={t('more')} onClick={(e) => setMenu(rectOf(e))}><MoreHorizontal size={18} /></IconButton>
      </>}
      {menu && <Popover anchor={menu} onClose={() => setMenu(null)} className="page-menu">
        <h4>{t('font')}</h4>
        <Segmented value={page.font} options={(['sans', 'serif', 'mono'] as const).map((f) => ({ value: f, label: <span className={`font-${f}`}>{t(f)}</span> }))} onChange={(font) => updatePage(page.id, { font })} />
        <h4>{t('pageDirection')}</h4>
        <Segmented<Dir> value={page.dir} options={[{ value: 'auto', label: t('autoDir') }, { value: 'rtl', label: 'RTL', title: t('rtlBlock') }, { value: 'ltr', label: 'LTR', title: t('ltrBlock') }]} onChange={(d) => updatePage(page.id, { dir: d })} />
        <Toggle label={t('smallText')} on={page.small} onChange={(small) => updatePage(page.id, { small })} />
        <Toggle label={t('fullWidth')} on={page.full} onChange={(full) => updatePage(page.id, { full })} />
        <hr />
        <MenuItem icon={<Search size={16} />} label={t('find')} hint="Ctrl+F" onClick={() => { setMenu(null); dispatchEvent(new KeyboardEvent('keydown', { ctrlKey: true, code: 'KeyF' })) }} />
        <MenuItem icon={<Copy size={16} />} label={t('duplicate')} onClick={() => { setMenu(null); void duplicatePage(page.id) }} />
        <MenuItem icon={<FileDown size={16} />} label={t('exportMd')} onClick={() => void exportAs('md')} />
        <MenuItem icon={<FileDown size={16} />} label={t('exportHtml')} onClick={() => void exportAs('html')} />
        <MenuItem icon={<FileDown size={16} />} label={t('exportPdf')} onClick={() => void exportAs('pdf')} />
        <hr />
        <MenuItem icon={<Trash2 size={16} />} danger label={t('moveToTrash')} onClick={() => { setMenu(null); trashPage(page.id) }} />
      </Popover>}
    </header>
  )
}

function FindBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const t = useT()
  const [query, setQuery] = useState('')
  const [text, setText] = useState('')
  const s = useEditorState({ editor, selector: ({ editor: e }) => { const f = findState(e); return { at: f.index, n: f.matches.length } } })
  const esc = (e: React.KeyboardEvent) => { if (e.key === 'Escape') onClose() }
  return (
    <div className="find-bar" onKeyDown={esc}>
      <input autoFocus dir={query ? 'auto' : undefined} placeholder={t('find')} value={query} onChange={(e) => { setQuery(e.target.value); findGo(editor, e.target.value, 0) }}
        onKeyDown={(e) => { if (e.key === 'Enter') findGo(editor, query, s.at + (e.shiftKey ? -1 : 1)) }} />
      <span className="find-count" dir="ltr">{s.n ? s.at + 1 : 0}/{s.n}</span>
      <IconButton label={t('previous')} onClick={() => findGo(editor, query, s.at - 1)}><ArrowUp size={16} /></IconButton>
      <IconButton label={t('next')} onClick={() => findGo(editor, query, s.at + 1)}><ArrowDown size={16} /></IconButton>
      {editor.isEditable && <>
        <input dir={text ? 'auto' : undefined} placeholder={t('replace')} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="button" disabled={!s.n} onClick={() => replaceMatches(editor, text, false)}>{t('replaceOne')}</button>
        <button type="button" disabled={!s.n} onClick={() => replaceMatches(editor, text, true)}>{t('replaceAll')}</button>
      </>}
      <IconButton label={t('close')} onClick={onClose}><X size={16} /></IconButton>
    </div>
  )
}

function StatusBar({ editor }: { editor: Editor }) {
  const t = useT()
  const settings = useWorkspace((w) => w.settings)
  const s = useEditorState({ editor, selector: ({ editor: e }) => {
    const text = e.getText({ blockSeparator: '\n' })
    return { words: text.match(/[\p{L}\p{N}]+(?:['’\p{M}][\p{L}\p{N}]*)*/gu)?.length ?? 0, chars: [...text.replace(/\n/g, '')].length }
  } })
  const num = (n: number) => n.toLocaleString('en')
  return (
    <footer className="statusbar">
      <span>{num(s.words)} {t('words')}</span><span>{num(s.chars)} {t('characters')}</span>
      <button type="button" title={t('zoom')} onClick={() => updateSettings({ zoom: 1 })} dir="ltr">{Math.round(settings.zoom * 100)}%</button>
    </footer>
  )
}

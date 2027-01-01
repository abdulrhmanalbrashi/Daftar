import { ArrowDown, ArrowUp, FileText, NotebookPen, Save, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FileContent, PageMeta, SaveResult } from '../../shared'
import { useT } from './i18n'
import { announceReady, createPage, registerFlush, toast, useWorkspace } from './store'
import { IconButton } from './ui'

const ENCODING = { 'utf-8': 'UTF-8', 'utf-8-bom': 'UTF-8 BOM', 'utf-16le': 'UTF-16 LE', 'utf-16be': 'UTF-16 BE', 'windows-1256': 'Windows-1256' }
const EOL: Record<string, string> = { '\r\n': 'CRLF', '\n': 'LF', '\r': 'CR' }

/** A plain text file, shown exactly as it is: block formatting would change it on save. */
export function FilePage({ page }: { page: PageMeta }) {
  const t = useT()
  const settings = useWorkspace((w) => w.settings)
  const [file, setFile] = useState<FileContent | null>(null)
  const [text, setText] = useState('')
  const [saved, setSaved] = useState<string | null>(null)
  const [finding, setFinding] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const live = useRef({ text: '', saved: null as string | null, ready: false })
  const [stuck, setStuck] = useState<Exclude<SaveResult, 'saved'> | 'failed' | null>(null)
  const dirty = text !== saved

  const take = (f: FileContent) => {
    setFile(f)
    if (!f.ok) return
    live.current = { text: f.text, saved: f.saved, ready: true }
    setText(f.text)
    setSaved(f.saved)
    setStuck(f.saved === null ? 'missing' : null)
  }
  const flush = () => {
    if (!timer.current) return
    clearTimeout(timer.current)
    timer.current = undefined
    const value = live.current.text
    window.api.autosaveFile(page.id, value).then((r) => {
      setStuck(r === 'saved' ? null : r)
      if (r === 'saved') { live.current.saved = value; setSaved(value) }
    }, () => setStuck('failed'))
  }
  const edit = (value: string) => {
    live.current.text = value
    setText(value)
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, 400)
  }
  const save = async () => {
    if (!live.current.ready) return
    clearTimeout(timer.current)
    timer.current = undefined
    const value = live.current.text
    try {
      if (!(await window.api.saveFile(page.id, value))) { timer.current = setTimeout(flush); return }
      live.current.saved = value
      setSaved(value)
      setStuck(null)
      const f = await window.api.loadFile(page.id)
      if (f.ok) setFile(f)
    } catch (e) { toast(`${t('saveFailed')}: ${(e as Error).message}`) }
  }

  useEffect(() => {
    let here = true
    window.api.loadFile(page.id).then((f) => { if (here) { take(f); announceReady() } }, (e: Error) => { if (here) setFile({ ok: false, path: page.title, error: e.message }) })
    const off = registerFlush(flush)
    return () => { here = false; flush(); off() }
  }, [page.id])
  useEffect(() => {
    // Show what another program wrote, unless there is text here that it does not have.
    const refresh = async () => {
      if (!live.current.ready || live.current.text !== live.current.saved) return
      const before = live.current.text
      const f = await window.api.loadFile(page.id)
      if (f.ok && f.saved !== null && f.text !== before && live.current.text === before) take(f)
    }
    addEventListener('focus', refresh)
    return () => removeEventListener('focus', refresh)
  }, [page.id])
  const loaded = !!file?.ok
  useEffect(() => { if (loaded) area.current?.focus() }, [loaded])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey || e.shiftKey) return
      if (e.code === 'KeyS') { e.preventDefault(); void save() }
      if (e.code === 'KeyF') { e.preventDefault(); setFinding(true) }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })

  const toNote = () => createPage({ title: page.title.replace(/\.[^.]+$/, '') }, /\.(md|markdown)$/i.test(page.title)
    ? { doc: null, text: '', markdown: text }
    : { text, doc: { type: 'doc', content: text.split('\n').map((l) => ({ type: 'paragraph', ...(l ? { content: [{ type: 'text', text: l }] } : {}) })) } })

  return <>
    <header className="topbar">
      <nav className="crumbs"><span><FileText size={15} />&nbsp;<bdi className="file-path" dir="ltr">{(file?.path ?? page.title).split('\\').map((part, i) => <span key={i}>{i > 0 && '\\'}<bdi dir="ltr">{part}</bdi></span>)}</bdi></span></nav>
      {file?.ok && <>
        <span className="save-state">{t(stuck ? 'unsaved' : dirty ? 'saving' : 'saved')}</span>
        <IconButton label={`${t('save')} (Ctrl+S)`} active={!!stuck} onClick={() => void save()}><Save size={17} /></IconButton>
        <IconButton label={t('toNote')} onClick={toNote}><NotebookPen size={17} /></IconButton>
      </>}
    </header>
    {file && !file.ok && <div className="page"><div className="page-error"><b>{t('fileError')}</b><code dir="ltr">{file.error}</code></div></div>}
    {file?.ok && <>
      {stuck && <div className="trash-banner">{t(stuck)}<button type="button" onClick={() => void save()}>{t('save')}</button></div>}
      {finding && <FileFind area={area} text={text} onClose={() => { setFinding(false); area.current?.focus() }} />}
      <textarea ref={area} className="file-text" value={text} spellCheck={settings.spellcheck} style={{ fontSize: 15 * settings.zoom }}
        dir={settings.lang === 'ar' ? 'rtl' : 'ltr'} aria-label={page.title} onChange={(e) => edit(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Tab' && !e.ctrlKey && !e.shiftKey && !e.altKey) { e.preventDefault(); document.execCommand('insertText', false, '\t') } }} />
      <footer className="statusbar"><span>{text.split('\n').length.toLocaleString('en')} {t('lines')}</span><span>{[...text].length.toLocaleString('en')} {t('characters')}</span>
        <span dir="ltr">{EOL[file.eol]}</span><span dir="ltr">{ENCODING[file.encoding]}</span></footer>
    </>}
  </>
}

function FileFind({ area, text, onClose }: { area: React.RefObject<HTMLTextAreaElement | null>; text: string; onClose: () => void }) {
  const t = useT()
  const [query, setQuery] = useState('')
  const [other, setOther] = useState('')
  const [at, setAt] = useState(0)
  const hits: number[] = []
  // Lower-casing can change a string's length, which would shift every position after it.
  const low = text.toLowerCase().length === text.length ? text.toLowerCase() : text
  const q = low === text ? query : query.toLowerCase()
  if (q) for (let i = low.indexOf(q); i >= 0; i = low.indexOf(q, i + q.length)) hits.push(i)
  const index = hits.length ? Math.min(at, hits.length - 1) : 0

  const go = (step: number) => {
    if (!hits.length) return
    const next = (index + step + hits.length) % hits.length
    setAt(next)
    const el = area.current!
    const back = document.activeElement as HTMLElement
    el.focus()
    el.setSelectionRange(hits[next], hits[next] + q.length)
    el.scrollTop = (text.slice(0, hits[next]).split('\n').length / text.split('\n').length) * el.scrollHeight - el.clientHeight / 2
    back.focus()
  }
  // execCommand keeps the change in the textarea's undo history.
  const put = (from: number, to: number, value: string) => {
    const el = area.current!
    el.focus()
    el.setSelectionRange(from, to)
    document.execCommand(value ? 'insertText' : 'delete', false, value)
  }
  const replaceAll = () => {
    let out = ''
    let last = 0
    for (const h of hits) { out += text.slice(last, h) + other; last = h + q.length }
    put(0, text.length, out + text.slice(last))
  }
  return (
    <div className="find-bar" onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
      <input autoFocus dir={query ? 'auto' : undefined} placeholder={t('find')} value={query} onChange={(e) => { setQuery(e.target.value); setAt(0) }}
        onKeyDown={(e) => { if (e.key === 'Enter') go(e.shiftKey ? -1 : area.current?.selectionStart === hits[index] ? 1 : 0) }} />
      <span className="find-count" dir="ltr">{hits.length ? index + 1 : 0}/{hits.length}</span>
      <IconButton label={t('previous')} onClick={() => go(-1)}><ArrowUp size={16} /></IconButton>
      <IconButton label={t('next')} onClick={() => go(1)}><ArrowDown size={16} /></IconButton>
      <input dir={other ? 'auto' : undefined} placeholder={t('replace')} value={other} onChange={(e) => setOther(e.target.value)} />
      <button type="button" disabled={!hits.length} onClick={() => put(hits[index], hits[index] + q.length, other)}>{t('replaceOne')}</button>
      <button type="button" disabled={!hits.length} onClick={replaceAll}>{t('replaceAll')}</button>
      <IconButton label={t('close')} onClick={onClose}><X size={16} /></IconButton>
    </div>
  )
}

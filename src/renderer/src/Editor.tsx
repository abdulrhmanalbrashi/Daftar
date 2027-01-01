import type { Editor } from '@tiptap/core'
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight'
import { Details, DetailsContent, DetailsSummary } from '@tiptap/extension-details'
import { DragHandle } from '@tiptap/extension-drag-handle-react'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Placeholder } from '@tiptap/extension-placeholder'
import { TableKit } from '@tiptap/extension-table'
import { TextAlign } from '@tiptap/extension-text-align'
import { Markdown } from '@tiptap/markdown'
import type { Node } from '@tiptap/pm/model'
import { NodeSelection } from '@tiptap/pm/state'
import { CellSelection } from '@tiptap/pm/tables'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import StarterKit from '@tiptap/starter-kit'
import { createLowlight } from 'lowlight'
import { AlignCenter, AlignLeft, AlignRight, Baseline, Bold, ChevronDown, Code, Copy, GripVertical, Italic, Link2, PilcrowLeft, PilcrowRight, Plus, Strikethrough, Trash2, Underline } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { PageBody } from '../../shared'
import { TURNS, selectBlock, shiftBlock } from './blocks'
import { confetti } from './confetti'
import { Direction, currentDir, setBlockDir, setFallbackDir } from './dir'
import { EmojiPicker } from './EmojiPicker'
import { Find } from './find'
import { translate, useT, type Key } from './i18n'
import { BLOCK_TONE_TYPES, BlockTone, Callout, ImageBlock, PageLink, TONES, ToneMark, setTone } from './nodes'
import { announceReady, getWorkspace, registerFlush, setStatus, updatePage } from './store'
import { SlashCommands } from './suggest'
import { IconButton, MenuItem, Popover, Segmented, rectOf } from './ui'

const lowlight = createLowlight()
let highlight: Promise<void> | undefined
/** The language grammars. A page with code waits for them; any other page opens without. */
export const loadHighlight = () => highlight ??= import('./languages').then((m) => { lowlight.register(m.default) })
const tr = (key: Key) => translate(getWorkspace().settings.lang, key)

const extensions = (fallback: 'ltr' | 'rtl') => [
  StarterKit.configure({
    codeBlock: false, heading: { levels: [1, 2, 3] },
    link: { openOnClick: true, defaultProtocol: 'https' },
    dropcursor: { color: 'var(--accent)', width: 3 }
  }),
  CodeBlockLowlight.configure({ lowlight }),
  TaskList, TaskItem.configure({ nested: true, a11y: { checkboxLabel: (node) => node.textContent || tr('todo') } }),
  Details.configure({ persist: true }), DetailsSummary, DetailsContent,
  TableKit.configure({ table: { resizable: true } }),
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  Placeholder.configure({
    includeChildren: true,
    placeholder: ({ node }) => node.type.name === 'heading' ? `${tr('heading')} ${node.attrs.level}`
      : node.type.name === 'detailsSummary' ? tr('toggleTitle') : node.type.name === 'codeBlock' ? '' : tr('placeholder')
  }),
  Markdown, Direction.configure({ fallback }), Find, ToneMark, BlockTone, Callout, ImageBlock, PageLink, SlashCommands
]

const todoCounts = (doc: Node) => {
  let total = 0, done = 0
  doc.descendants((n) => { if (n.type.name === 'taskItem') { total++; if (n.attrs.checked) done++ } })
  return { total, done }
}

export function NoteEditor({ pageId, body, editable, dir, spellcheck, onReady, onBroken }: {
  pageId: string; body: PageBody; editable: boolean; dir: 'ltr' | 'rtl'; spellcheck: boolean
  onReady: (e: Editor | null) => void; onBroken: (message: string) => void
}) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const broken = useRef(false)
  const todos = useRef({ total: 0, done: 0 })
  const [emojiAt, setEmojiAt] = useState<DOMRect | null>(null)

  const editor = useEditor({
    extensions: useMemo(() => extensions(dir), []),
    content: body.markdown ?? (body.doc as object | null) ?? '',
    contentType: body.markdown !== undefined ? 'markdown' : 'json',
    editable, enableContentCheck: true, immediatelyRender: true, shouldRerenderOnTransaction: false,
    // Never save over a file this version cannot fully read.
    onContentError: ({ error }) => { broken.current = true; onBroken(error.message) },
    onUpdate: ({ editor: e }) => {
      if (broken.current) return
      setStatus('saving')
      clearTimeout(timer.current)
      timer.current = setTimeout(() => save(e, true), 400)
      const now = todoCounts(e.state.doc)
      if (now.total > 1 && now.done === now.total && todos.current.done < todos.current.total && todos.current.total === now.total) confetti()
      todos.current = now
    }
  })

  const save = (e: Editor, touch: boolean) => {
    clearTimeout(timer.current)
    timer.current = undefined
    if (broken.current) return
    window.api.savePage(pageId, { doc: e.getJSON(), text: e.getText({ blockSeparator: '\n' }) })
    if (touch) updatePage(pageId, { updatedAt: Date.now() })
    setStatus('saved')
  }

  useEffect(() => {
    todos.current = todoCounts(editor.state.doc)
    if (!broken.current && (body.markdown !== undefined || (!body.text && body.doc))) save(editor, false)
    onReady(editor)
    announceReady()
    const flush = () => { if (timer.current) save(editor, true) }
    const off = registerFlush(flush)
    return () => { flush(); off(); onReady(null) }
  }, [editor])
  useEffect(() => setFallbackDir(editor, dir), [editor, dir])
  useEffect(() => { if (editor.isEditable !== editable) editor.setEditable(editable, false) }, [editor, editable])
  useEffect(() => { editor.view.dom.spellcheck = spellcheck }, [editor, spellcheck])
  useEffect(() => {
    const pick = () => {
      const c = editor.view.coordsAtPos(editor.state.selection.from)
      setEmojiAt(new DOMRect(c.left, c.top, 0, c.bottom - c.top))
    }
    const key = (e: KeyboardEvent) => {
      if (!e.ctrlKey || !e.shiftKey || !editor.isFocused) return
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); shiftBlock(editor, e.key === 'ArrowUp' ? -1 : 1) }
    }
    addEventListener('pick-emoji', pick)
    addEventListener('keydown', key, true)
    return () => { removeEventListener('pick-emoji', pick); removeEventListener('keydown', key, true) }
  }, [editor])

  return (
    <div className="editor">
      <EditorContent editor={editor} />
      {editable && <><BlockHandle editor={editor} /><TextBar editor={editor} /><TableBar editor={editor} /></>}
      {emojiAt && <EmojiPicker anchor={emojiAt} onClose={() => { setEmojiAt(null); editor.commands.focus() }}
        onPick={(c) => editor.chain().focus().insertContent(c).run()} />}
    </div>
  )
}

function Swatches({ color, bg, onChange, textToo }: {
  color?: string | null; bg?: string | null; textToo?: boolean; onChange: (p: { color?: string | null; bg?: string | null }) => void
}) {
  const t = useT()
  const row = (kind: 'color' | 'bg', value?: string | null) => (
    <div className="swatches">
      {[null, ...TONES].map((c) => (
        <button type="button" key={c ?? 'none'} className={value === c || (!value && !c) ? 'active' : ''} title={c ?? t('sans')}
          {...(c ? { [`data-${kind}`]: c } : {})} onMouseDown={(e) => e.preventDefault()} onClick={() => onChange({ [kind]: c })}>{kind === 'color' ? 'A' : ''}</button>
      ))}
    </div>
  )
  return <>{textToo && <><h4>{t('textColor')}</h4>{row('color', color)}</>}<h4>{t('background')}</h4>{row('bg', bg)}</>
}

function BlockHandle({ editor }: { editor: Editor }) {
  const t = useT()
  const hover = useRef<{ node: Node | null; pos: number }>({ node: null, pos: -1 })
  const [menu, setMenu] = useState<{ anchor: DOMRect; pos: number } | null>(null)
  const nested = useMemo(() => ({ edgeDetection: 'both' as const }), [])
  const config = useMemo(() => ({
    placement: 'left-start' as const, strategy: 'absolute' as const,
    middleware: [{
      // Handles sit where a line begins: on the right for right-to-left blocks.
      name: 'reading-side',
      fn: ({ x, y, rects }: { x: number; y: number; rects: { reference: { x: number; width: number }; floating: { height: number } } }) => {
        const { pos } = hover.current
        const dom = pos >= 0 ? editor.view.nodeDOM(pos) : null
        if (!(dom instanceof HTMLElement)) return { x, y }
        const rtl = getComputedStyle(dom).direction === 'rtl'
        const item = dom.tagName === 'LI'
        const first = dom.querySelector('p,h1,h2,h3,summary') ?? dom
        const line = parseFloat(getComputedStyle(first).lineHeight) || 26
        const gap = item ? 30 : 6
        return { x: rtl ? rects.reference.x + rects.reference.width + gap : x - gap, y: y + Math.max(0, (line - rects.floating.height) / 2) }
      }
    }]
  }), [editor])
  const onNodeChange = useMemo(() => ({ node, pos }: { node: Node | null; pos: number }) => { hover.current = { node, pos } }, [])
  const lock = (on: boolean) => editor.view.dispatch(editor.state.tr.setMeta('lockDragHandle', on))

  const add = () => {
    const { node, pos } = hover.current
    if (!node) return
    if (node.type.name === 'paragraph' && !node.content.size) return void editor.chain().focus(pos + 1).insertContent('/').run()
    // A new list item next to a list item, a new paragraph next to anything else.
    const item = ['listItem', 'taskItem'].includes(node.type.name)
    const at = pos + node.nodeSize
    editor.chain().insertContentAt(at, item ? { type: node.type.name, content: [{ type: 'paragraph' }] } : { type: 'paragraph' })
      .focus(at + (item ? 2 : 1)).insertContent(item ? '' : '/').run()
  }
  return <>
    <DragHandle editor={editor} nested={nested} computePositionConfig={config} onNodeChange={onNodeChange} className="drag-handle">
      <IconButton label={t('clickToAdd')} onClick={add}><Plus size={17} /></IconButton>
      <button type="button" className="icon-btn grip" title={t('dragHint')} aria-label={t('dragHint')} onClick={(e) => {
        if (hover.current.pos < 0) return
        setMenu({ anchor: rectOf(e), pos: hover.current.pos })
        lock(true)
      }}><GripVertical size={17} /></button>
    </DragHandle>
    {menu && <BlockMenu editor={editor} {...menu} onClose={() => { setMenu(null); lock(false) }} />}
  </>
}

function BlockMenu({ editor, anchor, pos, onClose }: { editor: Editor; anchor: DOMRect; pos: number; onClose: () => void }) {
  const t = useT()
  const node = editor.state.doc.nodeAt(pos)
  if (!node) return null
  const run = (fn: () => void) => () => { onClose(); fn() }
  /** Act on the whole block, then leave only a caret so the text toolbar does not pop up. */
  const onBlock = (fn: () => void) => { selectBlock(editor, pos); fn(); if (!node.isAtom) editor.commands.setTextSelection(editor.state.selection.to) }
  const tonable = BLOCK_TONE_TYPES.includes(node.type.name) || node.type.name === 'callout'
  return (
    <Popover anchor={anchor} onClose={onClose} className="block-menu">
      <MenuItem icon={<Trash2 size={16} />} label={t('delete')} danger onClick={run(() => editor.chain().deleteRange({ from: pos, to: pos + node.nodeSize }).focus().run())} />
      <MenuItem icon={<Copy size={16} />} label={t('duplicate')} onClick={run(() => editor.commands.insertContentAt(pos + node.nodeSize, node.toJSON()))} />
      {'dir' in node.attrs && <><h4>{t('direction')}</h4>
        <Segmented value={(node.attrs.dir ?? 'auto') as 'auto' | 'rtl' | 'ltr'}
          options={[{ value: 'auto', label: t('autoDir') }, { value: 'rtl', label: <PilcrowLeft size={16} />, title: t('rtlBlock') }, { value: 'ltr', label: <PilcrowRight size={16} />, title: t('ltrBlock') }]}
          onChange={(v) => { onBlock(() => setBlockDir(editor, v === 'auto' ? null : v)); onClose() }} /></>}
      {tonable && <Swatches bg={node.attrs.tone} onChange={({ bg }) => {
        editor.view.dispatch(editor.state.tr.setNodeAttribute(pos, 'tone', bg ?? (node.type.name === 'callout' ? 'gray' : null)))
        onClose()
      }} />}
      {!node.isAtom && node.type.name !== 'table' && <><h4>{t('turnInto')}</h4>
        {TURNS.map((b) => <MenuItem key={b.key} icon={b.icon} label={t(b.key)} onClick={run(() => onBlock(() => b.turn!(editor)))} />)}</>}
    </Popover>
  )
}

const activeBlock = (e: Editor): Key =>
  e.isActive('taskList') ? 'todo' : e.isActive('bulletList') ? 'bullet' : e.isActive('orderedList') ? 'numbered'
    : e.isActive('heading', { level: 1 }) ? 'h1' : e.isActive('heading', { level: 2 }) ? 'h2' : e.isActive('heading', { level: 3 }) ? 'h3'
      : e.isActive('callout') ? 'callout' : e.isActive('details') ? 'toggle' : e.isActive('blockquote') ? 'quote' : 'text'

function TextBar({ editor }: { editor: Editor }) {
  const t = useT()
  const [panel, setPanel] = useState<{ kind: 'turn' | 'color'; anchor: DOMRect } | null>(null)
  const [link, setLink] = useState<string | null>(null)
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'), italic: e.isActive('italic'), underline: e.isActive('underline'), strike: e.isActive('strike'), code: e.isActive('code'),
      link: e.isActive('link'), block: activeBlock(e), dir: currentDir(e.state), tone: e.getAttributes('tone') as { color?: string; bg?: string },
      align: (['left', 'center', 'right'] as const).find((a) => e.isActive({ textAlign: a })) ?? null
    })
  })
  useEffect(() => {
    const reset = () => { setLink(null); setPanel(null) }
    editor.on('selectionUpdate', reset)
    return () => { editor.off('selectionUpdate', reset) }
  }, [editor])
  const mark = (on: boolean, label: Key, icon: ReactNode, run: () => void) => <IconButton label={t(label)} active={on} onClick={run}>{icon}</IconButton>
  const c = () => editor.chain().focus()
  const setAlign = (a: 'left' | 'center' | 'right') => s.align === a ? c().unsetTextAlign().run() : c().setTextAlign(a).run()
  const applyLink = () => {
    const href = (link ?? '').trim()
    if (!href) c().extendMarkRange('link').unsetLink().run()
    else c().extendMarkRange('link').setLink({ href: /^[a-z][\w+.-]*:/i.test(href) ? href : `https://${href}` }).run()
    setLink(null)
  }
  return (
    <BubbleMenu editor={editor} className="text-bar" options={{ placement: 'top', offset: 8 }}
      shouldShow={({ editor: e, state }) => !(state.selection instanceof NodeSelection) && !(state.selection instanceof CellSelection) && !state.selection.empty && !e.isActive('codeBlock')
        && state.doc.textBetween(state.selection.from, state.selection.to).length > 0}>
      {link !== null ? (
        <form className="link-form" onSubmit={(e) => { e.preventDefault(); applyLink() }}>
          <input autoFocus dir="ltr" value={link} placeholder={t('linkPlaceholder')} onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') { setLink(null); editor.commands.focus() } }} />
          <button type="submit">{t('apply')}</button>
        </form>
      ) : <>
        <button type="button" className="turn-btn" onMouseDown={(e) => e.preventDefault()} onClick={(e) => setPanel({ kind: 'turn', anchor: rectOf(e) })}>{t(s.block)}<ChevronDown size={14} /></button>
        <i />
        {mark(s.bold, 'bold', <Bold size={16} />, () => c().toggleBold().run())}
        {mark(s.italic, 'italic', <Italic size={16} />, () => c().toggleItalic().run())}
        {mark(s.underline, 'underline', <Underline size={16} />, () => c().toggleUnderline().run())}
        {mark(s.strike, 'strike', <Strikethrough size={16} />, () => c().toggleStrike().run())}
        {mark(s.code, 'inlineCode', <Code size={16} />, () => c().toggleCode().run())}
        {mark(s.link, 'link', <Link2 size={16} />, () => setLink(editor.getAttributes('link').href ?? ''))}
        <IconButton label={t('color')} onClick={(e) => setPanel({ kind: 'color', anchor: rectOf(e) })}><Baseline size={16} /></IconButton>
        <i />
        {mark(s.dir === 'rtl', 'rtlBlock', <PilcrowLeft size={16} />, () => { setBlockDir(editor, 'rtl') })}
        {mark(s.dir === 'ltr', 'ltrBlock', <PilcrowRight size={16} />, () => { setBlockDir(editor, 'ltr') })}
        <i />
        <span className="align-group">{mark(s.align === 'left', 'alignStart', <AlignLeft size={16} />, () => setAlign('left'))}
        {mark(s.align === 'center', 'alignCenter', <AlignCenter size={16} />, () => setAlign('center'))}
        {mark(s.align === 'right', 'alignEnd', <AlignRight size={16} />, () => setAlign('right'))}</span>
      </>}
      {panel?.kind === 'turn' && <Popover anchor={panel.anchor} onClose={() => setPanel(null)}>
        {TURNS.map((b) => <MenuItem key={b.key} icon={b.icon} label={t(b.key)} active={b.key === s.block} onClick={() => { b.turn!(editor); setPanel(null) }} />)}
      </Popover>}
      {panel?.kind === 'color' && <Popover anchor={panel.anchor} onClose={() => setPanel(null)}>
        <Swatches textToo color={s.tone.color} bg={s.tone.bg} onChange={(p) => { setTone(editor, p); setPanel(null) }} />
      </Popover>}
    </BubbleMenu>
  )
}

function tableDom(editor: Editor): HTMLElement | null {
  const { $from } = editor.state.selection
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === 'table') return editor.view.nodeDOM($from.before(d)) as HTMLElement
  return null
}
function TableBar({ editor }: { editor: Editor }) {
  const t = useT()
  const c = () => editor.chain().focus()
  return (
    <BubbleMenu editor={editor} pluginKey="tableBar" className="text-bar table-bar" options={{ placement: 'bottom', offset: 8 }}
      getReferencedVirtualElement={() => tableDom(editor)}
      shouldShow={({ editor: e, state }) => e.isActive('table') && (state.selection.empty || state.selection instanceof CellSelection)}>
      {([['addRow', () => c().addRowAfter().run()], ['addColumn', () => c().addColumnAfter().run()], ['deleteRow', () => c().deleteRow().run()],
        ['deleteColumn', () => c().deleteColumn().run()], ['deleteTable', () => c().deleteTable().run()]] as [Key, () => boolean][])
        .map(([k, run]) => <button type="button" key={k} onMouseDown={(e) => e.preventDefault()} onClick={run}>{t(k)}</button>)}
    </BubbleMenu>
  )
}

import { Extension, Mark, Node, mergeAttributes, type Editor } from '@tiptap/core'
import Image from '@tiptap/extension-image'
import { Plugin } from '@tiptap/pm/state'
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import { AlignCenter, AlignLeft, AlignRight, FileText, ImagePlus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { EmojiPicker } from './EmojiPicker'
import { translate, useT } from './i18n'
import { getWorkspace, openPage, toast, useWorkspace } from './store'
import { IconButton, rectOf } from './ui'

export const TONES = ['gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red'] as const
const tone = (v: string | null) => (v && (TONES as readonly string[]).includes(v) ? v : null)

/** Colours are stored by name, not hex, so the same note reads well in both themes. */
export const ToneMark = Mark.create({
  name: 'tone',
  addAttributes: () => ({
    color: { default: null, parseHTML: (e) => tone(e.getAttribute('data-color')), renderHTML: (a) => (a.color ? { 'data-color': a.color } : {}) },
    bg: { default: null, parseHTML: (e) => tone(e.getAttribute('data-bg')), renderHTML: (a) => (a.bg ? { 'data-bg': a.bg } : {}) }
  }),
  parseHTML: () => [{ tag: 'span[data-color]' }, { tag: 'span[data-bg]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', HTMLAttributes, 0],
  renderMarkdown: (node, h) => h.renderChildren(node.content ?? [])
})
export function setTone(editor: Editor, patch: { color?: string | null; bg?: string | null }): void {
  const next = { color: null, bg: null, ...editor.getAttributes('tone'), ...patch }
  const chain = editor.chain().focus()
  if (next.color || next.bg) chain.setMark('tone', next).run()
  else chain.unsetMark('tone').run()
}

export const BLOCK_TONE_TYPES = ['paragraph', 'heading', 'blockquote', 'bulletList', 'orderedList', 'taskList', 'listItem', 'taskItem', 'details']
export const BlockTone = Extension.create({
  name: 'blockTone',
  addGlobalAttributes: () => [{
    types: BLOCK_TONE_TYPES,
    attributes: {
      tone: { default: null, parseHTML: (e) => tone(e.getAttribute('data-tone')), renderHTML: (a) => (a.tone ? { 'data-tone': a.tone } : {}) }
    }
  }]
})

// ---- callout
function CalloutView({ node, updateAttributes, editor }: NodeViewProps) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  return (
    <NodeViewWrapper className="callout" data-tone={node.attrs.tone}>
      <button type="button" className="callout-icon" contentEditable={false} disabled={!editor.isEditable}
        onClick={(e) => setAnchor(rectOf(e))}>{node.attrs.icon}</button>
      <NodeViewContent className="callout-body" />
      {anchor && <EmojiPicker anchor={anchor} onPick={(icon) => updateAttributes({ icon })} onClose={() => setAnchor(null)} />}
    </NodeViewWrapper>
  )
}
export const Callout = Node.create({
  name: 'callout', group: 'block', content: 'block+', defining: true,
  addAttributes: () => ({
    icon: { default: '💡', parseHTML: (e) => e.getAttribute('data-icon') ?? '💡', renderHTML: (a) => ({ 'data-icon': a.icon }) },
    tone: { default: 'gray', parseHTML: (e) => tone(e.getAttribute('data-tone')) ?? 'gray', renderHTML: (a) => ({ 'data-tone': a.tone }) }
  }),
  parseHTML: () => [{ tag: 'div[data-type=callout]', contentElement: '.callout-body' }],
  renderHTML: ({ node, HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'callout' }),
    ['span', {}, node.attrs.icon], ['div', { class: 'callout-body' }, 0]],
  renderMarkdown: (node, h) => `${node.attrs?.icon} ${h.renderChildren(node.content ?? [], '\n\n')}`.split('\n').map((l) => `> ${l}`.trimEnd()).join('\n'),
  addNodeView: () => ReactNodeViewRenderer(CalloutView)
})

// ---- image
export async function storeImage(file: File): Promise<string | null> {
  try { return await window.api.saveImage(await file.arrayBuffer(), file.type) }
  catch { toast(translate(getWorkspace().settings.lang, 'imageFailed')); return null }
}
async function insertImages(editor: Editor, files: File[], at: number): Promise<void> {
  for (const f of files) {
    const src = await storeImage(f)
    if (!src || editor.isDestroyed) continue
    const pos = Math.min(at, editor.state.doc.content.size)
    editor.commands.insertContentAt(pos, { type: 'image', attrs: { src } })
    at = pos + 1
  }
}
const imagesIn = (d: DataTransfer | null) => [...(d?.files ?? [])].filter((f) => f.type.startsWith('image/'))

function ImageView({ node, updateAttributes, editor, selected, deleteNode }: NodeViewProps) {
  const t = useT()
  const frame = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const [over, setOver] = useState(false)
  const { src, alt, width, align } = node.attrs
  const choose = async () => {
    try { const s = await window.api.pickImage(); if (s) updateAttributes({ src: s }) }
    catch { toast(t('imageFailed')) }
  }
  const resize = (e: React.PointerEvent, side: 1 | -1) => {
    e.preventDefault()
    const box = frame.current!
    const full = box.parentElement!.clientWidth
    const start = box.offsetWidth
    const x0 = e.clientX
    const grow = align === 'center' ? 2 : 1
    let value = width
    const move = (m: PointerEvent) => {
      value = Math.round(Math.max(12, Math.min(100, ((start + (m.clientX - x0) * side * grow) / full) * 100)))
      setDrag(value)
    }
    const up = () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      setDrag(null)
      updateAttributes({ width: value })
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
  }
  if (!src) {
    return (
      <NodeViewWrapper>
        <button type="button" className={`image-empty${over ? ' over' : ''}`} contentEditable={false} onClick={() => void choose()}
          onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
          onDrop={async (e) => {
            e.preventDefault(); e.stopPropagation(); setOver(false)
            const f = imagesIn(e.dataTransfer)[0]
            const s = f && await storeImage(f)
            if (s) updateAttributes({ src: s })
          }}><ImagePlus size={20} />{t('imageDrop')}</button>
      </NodeViewWrapper>
    )
  }
  return (
    <NodeViewWrapper className={`image-block ${align}${selected ? ' selected' : ''}`}>
      <div className="image-frame" ref={frame} style={{ width: `${drag ?? width}%` }} contentEditable={false}>
        <img src={src} alt={alt ?? ''} data-drag-handle draggable />
        {editor.isEditable && <>
          <span className="resize left" onPointerDown={(e) => resize(e, -1)} />
          <span className="resize right" onPointerDown={(e) => resize(e, 1)} />
          <div className="image-tools">
            <IconButton label={t('alignStart')} active={align === 'left'} onClick={() => updateAttributes({ align: 'left' })}><AlignLeft size={15} /></IconButton>
            <IconButton label={t('alignCenter')} active={align === 'center'} onClick={() => updateAttributes({ align: 'center' })}><AlignCenter size={15} /></IconButton>
            <IconButton label={t('alignEnd')} active={align === 'right'} onClick={() => updateAttributes({ align: 'right' })}><AlignRight size={15} /></IconButton>
            <IconButton label={t('delete')} onClick={deleteNode}><Trash2 size={15} /></IconButton>
          </div>
        </>}
        {(alt || (selected && editor.isEditable)) && (
          <input className="caption" dir={alt ? 'auto' : undefined} value={alt ?? ''} placeholder={t('caption')} readOnly={!editor.isEditable}
            onChange={(e) => updateAttributes({ alt: e.target.value })} />
        )}
      </div>
    </NodeViewWrapper>
  )
}
export const ImageBlock = Image.extend({
  addAttributes() {
    return {
      src: { default: null }, alt: { default: null }, title: { default: null },
      width: { default: 100, parseHTML: (e) => parseInt(e.style.width) || 100, renderHTML: (a) => ({ style: `width:${a.width}%` }) },
      align: { default: 'center', parseHTML: (e) => e.getAttribute('data-align') ?? 'center', renderHTML: (a) => ({ 'data-align': a.align }) }
    }
  },
  addNodeView: () => ReactNodeViewRenderer(ImageView, {
    stopEvent: ({ event }) => (event.target as HTMLElement).tagName === 'INPUT' || (event.target as HTMLElement).classList.contains('resize')
  }),
  addProseMirrorPlugins() {
    const { editor } = this
    return [new Plugin({
      props: {
        handlePaste: (view, e) => {
          const files = imagesIn(e.clipboardData)
          // Office puts a picture of the text next to the text itself; prefer the text.
          if (!files.length || e.clipboardData?.getData('text/plain')) return false
          void insertImages(editor, files, view.state.selection.to)
          return true
        },
        handleDrop: (view, e) => {
          const files = imagesIn(e.dataTransfer)
          if (!files.length) return false
          e.preventDefault()
          void insertImages(editor, files, view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos ?? view.state.selection.to)
          return true
        }
      }
    })]
  }
})

// ---- link to another page
function PageLinkView({ node }: NodeViewProps) {
  const t = useT()
  const page = useWorkspace((w) => w.pages[node.attrs.id])
  const gone = !page || !!page.trashedAt
  return (
    <NodeViewWrapper>
      <button type="button" className={`page-link${gone ? ' gone' : ''}`} contentEditable={false} disabled={!page} onClick={() => openPage(node.attrs.id)}>
        <span>{page?.icon ?? <FileText size={18} />}</span><b dir="auto">{page ? page.title || t('untitled') : t('deletedPage')}</b>
      </button>
    </NodeViewWrapper>
  )
}
const pageTitle = (id: string) => getWorkspace().pages[id]?.title || translate(getWorkspace().settings.lang, 'untitled')
export const PageLink = Node.create({
  name: 'pageLink', group: 'block', atom: true,
  addAttributes: () => ({ id: { default: null, parseHTML: (e) => e.getAttribute('data-id'), renderHTML: (a) => ({ 'data-id': a.id }) } }),
  parseHTML: () => [{ tag: 'p[data-type=page-link]', priority: 60 }],
  renderHTML: ({ node, HTMLAttributes }) => ['p', mergeAttributes(HTMLAttributes, { 'data-type': 'page-link' }), `📄 ${pageTitle(node.attrs.id)}`],
  renderMarkdown: (node) => `📄 ${pageTitle(node.attrs?.id)}`,
  addNodeView: () => ReactNodeViewRenderer(PageLinkView)
})

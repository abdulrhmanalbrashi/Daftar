import type { Editor, Range } from '@tiptap/core'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import { CalendarDays, ChevronRight, Code2, FilePlus2, Heading1, Heading2, Heading3, ImageIcon, Lightbulb, List, ListOrdered, ListTodo, Minus, PilcrowLeft, PilcrowRight, Quote, Smile, Table2, Type } from 'lucide-react'
import type { ReactNode } from 'react'
import { setBlockDir } from './dir'
import { fold } from './fold'
import { both, type Key } from './i18n'
import { createPage, getWorkspace } from './store'

export interface Block {
  key: Key; group: Key; icon: ReactNode; words: string; hint?: string
  /** Present when existing text can become this block. */
  turn?: (e: Editor) => void
  insert?: (e: Editor) => void
}
const s = 18
const clean = (e: Editor) => e.chain().focus().clearNodes()

export const BLOCKS: Block[] = [
  { key: 'text', group: 'basic', icon: <Type size={s} />, words: 'paragraph plain فقرة', turn: (e) => clean(e).setParagraph().run() },
  { key: 'h1', group: 'basic', icon: <Heading1 size={s} />, words: 'title h1 كبير', hint: '#', turn: (e) => clean(e).setHeading({ level: 1 }).run() },
  { key: 'h2', group: 'basic', icon: <Heading2 size={s} />, words: 'h2 متوسط', hint: '##', turn: (e) => clean(e).setHeading({ level: 2 }).run() },
  { key: 'h3', group: 'basic', icon: <Heading3 size={s} />, words: 'h3 صغير', hint: '###', turn: (e) => clean(e).setHeading({ level: 3 }).run() },
  { key: 'todo', group: 'basic', icon: <ListTodo size={s} />, words: 'task checkbox مهمة', hint: '[]', turn: (e) => clean(e).toggleTaskList().run() },
  { key: 'bullet', group: 'basic', icon: <List size={s} />, words: 'unordered نقاط', hint: '-', turn: (e) => clean(e).toggleBulletList().run() },
  { key: 'numbered', group: 'basic', icon: <ListOrdered size={s} />, words: 'ordered ارقام', hint: '1.', turn: (e) => clean(e).toggleOrderedList().run() },
  { key: 'toggle', group: 'basic', icon: <ChevronRight size={s} />, words: 'details collapse طي', turn: (e) => clean(e).setDetails().run() },
  { key: 'quote', group: 'basic', icon: <Quote size={s} />, words: 'blockquote', hint: '>', turn: (e) => clean(e).setBlockquote().run() },
  { key: 'callout', group: 'basic', icon: <Lightbulb size={s} />, words: 'note info ملاحظة', turn: (e) => clean(e).wrapIn('callout').run() },
  { key: 'divider', group: 'basic', icon: <Minus size={s} />, words: 'line hr خط', hint: '---', insert: (e) => e.chain().focus().setHorizontalRule().run() },
  { key: 'subpage', group: 'basic', icon: <FilePlus2 size={s} />, words: 'page صفحة', insert: (e) => {
    const parentId = getWorkspace().active
    const id = createPage({ parentId }, undefined, false)
    e.chain().focus().insertContent({ type: 'pageLink', attrs: { id } }).run()
  } },
  { key: 'image', group: 'media', icon: <ImageIcon size={s} />, words: 'picture photo صور', insert: (e) => e.chain().focus().insertContent({ type: 'image' }).run() },
  { key: 'table', group: 'media', icon: <Table2 size={s} />, words: 'grid', insert: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { key: 'code', group: 'media', icon: <Code2 size={s} />, words: 'snippet برمجة', hint: '```', turn: (e) => clean(e).setCodeBlock().run() },
  { key: 'emoji', group: 'advanced', icon: <Smile size={s} />, words: 'smile وجه', hint: ':', insert: (e) => { e.commands.focus(); dispatchEvent(new CustomEvent('pick-emoji')) } },
  { key: 'date', group: 'advanced', icon: <CalendarDays size={s} />, words: 'today اليوم', insert: (e) => {
    const lang = getWorkspace().settings.lang
    e.chain().focus().insertContent(new Date().toLocaleDateString(lang === 'ar' ? 'ar' : 'en', { dateStyle: 'long' })).run()
  } },
  { key: 'rtlBlock', group: 'advanced', icon: <PilcrowLeft size={s} />, words: 'rtl arabic عربي', insert: (e) => { setBlockDir(e, 'rtl'); e.commands.focus() } },
  { key: 'ltrBlock', group: 'advanced', icon: <PilcrowRight size={s} />, words: 'ltr english انجليزي', insert: (e) => { setBlockDir(e, 'ltr'); e.commands.focus() } }
]
export const TURNS = BLOCKS.filter((b) => b.turn)

export function filterBlocks(query: string): Block[] {
  // Names have spaces ("Heading 1"), but "/ " is just a slash in a sentence.
  if (query.startsWith(' ')) return []
  const q = fold(query.trim())
  if (!q) return BLOCKS
  // Matches at the start of a word come first: "طي" is the toggle, not the middle of "نقطية".
  const hay = (b: Block) => ` ${fold(`${both(b.key)} ${b.words}`)}`
  const hits = BLOCKS.filter((b) => hay(b).includes(q))
  return [...hits.filter((b) => hay(b).includes(` ${q}`)), ...hits.filter((b) => !hay(b).includes(` ${q}`))]
}
export function runBlock(editor: Editor, range: Range, block: Block): void {
  editor.chain().focus().deleteRange(range).run()
  ;(block.insert ?? block.turn)!(editor)
}

/** Put the selection in the block at `pos`, so the ordinary commands act on it. */
export function selectBlock(editor: Editor, pos: number): void {
  const { doc, tr } = editor.state
  const node = doc.nodeAt(pos)
  if (!node) return
  if (node.isAtom || !node.textContent) {
    const near = TextSelection.near(doc.resolve(pos + 1))
    editor.view.dispatch(tr.setSelection(node.isAtom ? NodeSelection.create(doc, pos) : near))
    return
  }
  const from = TextSelection.near(doc.resolve(pos + 1), 1).from
  const to = TextSelection.near(doc.resolve(pos + node.nodeSize - 1), -1).to
  editor.view.dispatch(tr.setSelection(TextSelection.create(doc, from, Math.max(from, to))))
}

/** Swap the current top-level block with its neighbour. */
export function shiftBlock(editor: Editor, step: 1 | -1): boolean {
  const { $from } = editor.state.selection
  const { doc, tr } = editor.state
  const index = $from.index(0)
  const other = index + step
  if (other < 0 || other >= doc.childCount) return true
  const node = doc.child(index)
  const start = $from.posAtIndex(index, 0)
  const offset = editor.state.selection.from - start
  const target = step < 0 ? start - doc.child(other).nodeSize : start + doc.child(other).nodeSize
  tr.delete(start, start + node.nodeSize).insert(target, node)
  tr.setSelection(TextSelection.near(tr.doc.resolve(target + Math.max(1, offset))))
  editor.view.dispatch(tr.scrollIntoView())
  return true
}

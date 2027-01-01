import { Extension, type Editor } from '@tiptap/core'
import type { Node } from '@tiptap/pm/model'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

interface FindState { query: string; index: number; matches: { from: number; to: number }[]; set: DecorationSet }
const key = new PluginKey<FindState>('find')
const EMPTY: FindState = { query: '', index: 0, matches: [], set: DecorationSet.empty }

function search(doc: Node, query: string, index: number): FindState {
  if (!query) return EMPTY
  const q = query.toLowerCase()
  const matches: FindState['matches'] = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    // One placeholder per inline atom keeps string offsets equal to document offsets.
    const text = node.textBetween(0, node.content.size, '', '\uFFFC').toLowerCase()
    for (let i = text.indexOf(q); i >= 0; i = text.indexOf(q, i + q.length)) {
      matches.push({ from: pos + 1 + i, to: pos + 1 + i + q.length })
    }
    return false
  })
  const at = matches.length ? ((index % matches.length) + matches.length) % matches.length : 0
  const set = DecorationSet.create(doc, matches.map((m, i) =>
    Decoration.inline(m.from, m.to, { class: i === at ? 'find-hit current' : 'find-hit' })))
  return { query, index: at, matches, set }
}

export const Find = Extension.create({
  name: 'find',
  addProseMirrorPlugins: () => [new Plugin<FindState>({
    key,
    state: {
      init: () => EMPTY,
      apply(tr, prev) {
        const meta = tr.getMeta(key) as { query: string; index: number } | undefined
        if (meta) return search(tr.doc, meta.query, meta.index)
        return tr.docChanged && prev.query ? search(tr.doc, prev.query, prev.index) : prev
      }
    },
    props: { decorations: (s) => key.getState(s)?.set }
  })]
})

export const findState = (e: Editor) => key.getState(e.state) ?? EMPTY
export function findGo(e: Editor, query: string, index: number): void {
  e.view.dispatch(e.state.tr.setMeta(key, { query, index }))
  const s = findState(e)
  const m = s.matches[s.index]
  if (!m) return
  e.view.dispatch(e.state.tr.setSelection(TextSelection.create(e.state.doc, m.from, m.to)))
  const el = e.view.domAtPos(m.from).node
  ;(el instanceof Element ? el : el.parentElement)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
}
export function replaceMatches(e: Editor, text: string, all: boolean): void {
  const s = findState(e)
  const tr = e.state.tr
  for (const m of (all ? [...s.matches] : s.matches.slice(s.index, s.index + 1)).reverse()) tr.insertText(text, m.from, m.to)
  if (tr.docChanged) e.view.dispatch(tr)
}

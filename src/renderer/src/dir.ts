import { Extension, type Editor } from '@tiptap/core'
import type { Node } from '@tiptap/pm/model'
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

const CONTAINERS = ['bulletList', 'orderedList', 'taskList', 'blockquote', 'callout', 'details', 'table']
const DIR_TYPES = ['paragraph', 'heading', 'detailsSummary', ...CONTAINERS]
const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/
const STRONG = /\p{L}/u

/** Direction of the first letter, or null when there is none. */
export function detectDir(text: string): 'ltr' | 'rtl' | null {
  const m = STRONG.exec(text)
  return m ? (RTL.test(m[0]) ? 'rtl' : 'ltr') : null
}

const key = new PluginKey<{ fallback: 'ltr' | 'rtl'; set: DecorationSet }>('direction')

/**
 * `dir="auto"` in the browser sends an empty line to the left even on an Arabic page. So each block's
 * direction is computed here: explicit choice, then first letter, then its container or the page.
 */
function build(doc: Node, fallback: 'ltr' | 'rtl'): DecorationSet {
  const out: Decoration[] = []
  const visit = (parent: Node, start: number, inherited: 'ltr' | 'rtl') => {
    parent.forEach((node, offset) => {
      const pos = start + offset
      let dir = inherited
      if (DIR_TYPES.includes(node.type.name)) {
        dir = node.attrs.dir ?? detectDir(node.textContent) ?? inherited
        out.push(Decoration.node(pos, pos + node.nodeSize, { dir }))
      }
      if (!node.isTextblock && !node.isLeaf) visit(node, pos + 1, dir)
    })
  }
  visit(doc, 0, fallback)
  return DecorationSet.create(doc, out)
}

export const Direction = Extension.create<{ fallback: 'ltr' | 'rtl' }>({
  name: 'direction',
  addOptions: () => ({ fallback: 'rtl' }),
  addGlobalAttributes: () => [{
    types: DIR_TYPES,
    attributes: {
      dir: {
        default: null,
        parseHTML: (el) => (['ltr', 'rtl'].includes(el.getAttribute('dir') ?? '') ? el.getAttribute('dir') : null),
        renderHTML: (a) => (a.dir ? { dir: a.dir } : {})
      }
    }
  }],
  addKeyboardShortcuts() {
    return {
      'Mod-Shift-x': () => setBlockDir(this.editor, currentDir(this.editor.state) === 'rtl' ? 'ltr' : 'rtl')
    }
  },
  addProseMirrorPlugins() {
    const { fallback } = this.options
    return [new Plugin({
      key,
      state: {
        init: (_c, state) => ({ fallback, set: build(state.doc, fallback) }),
        apply: (tr, prev) => {
          const next = tr.getMeta(key) ?? prev.fallback
          return tr.docChanged || next !== prev.fallback ? { fallback: next, set: build(tr.doc, next) } : prev
        }
      },
      props: { decorations: (s) => key.getState(s)?.set }
    })]
  }
})

export function setFallbackDir(editor: Editor, dir: 'ltr' | 'rtl'): void {
  if (key.getState(editor.state)?.fallback !== dir) {
    editor.view.dispatch(editor.state.tr.setMeta(key, dir).setMeta('addToHistory', false))
  }
}
export function setBlockDir(editor: Editor, dir: 'ltr' | 'rtl' | null): boolean {
  const { state } = editor
  const tr = state.tr
  state.doc.nodesBetween(state.selection.from, state.selection.to, (node, pos) => {
    if (DIR_TYPES.includes(node.type.name)) tr.setNodeAttribute(pos, 'dir', dir)
  })
  editor.view.dispatch(tr)
  return true
}
export function currentDir(state: EditorState): 'ltr' | 'rtl' {
  const s = key.getState(state)
  const { $from } = state.selection
  for (let d = $from.depth; d > 0; d--) {
    if (!DIR_TYPES.includes($from.node(d).type.name)) continue
    const pos = $from.before(d)
    const hit = s?.set.find(pos, pos + 1).find((x) => x.from === pos)
    const dir = (hit as unknown as { type: { attrs: { dir?: 'ltr' | 'rtl' } } } | undefined)?.type.attrs.dir
    if (dir) return dir
  }
  return s?.fallback ?? 'rtl'
}

import { Extension, type Editor } from '@tiptap/core'
import { PluginKey } from '@tiptap/pm/state'
import { ReactRenderer } from '@tiptap/react'
import Suggestion, { type SuggestionKeyDownProps, type SuggestionProps } from '@tiptap/suggestion'
import { Fragment, useEffect, useImperativeHandle, useRef, useState, type Ref, type ReactNode } from 'react'
import { filterBlocks, runBlock, type Block } from './blocks'
import { rememberEmoji, searchEmoji, type Emoji } from './emoji'
import { useT } from './i18n'

interface Handle { onKeyDown: (e: KeyboardEvent) => boolean }
type ListProps<I> = Pick<SuggestionProps<I>, 'items' | 'command'> & { ref?: Ref<Handle> }

function List<I>({ items, command, ref, row, group, className = '' }: ListProps<I> & {
  row: (item: I) => ReactNode; group?: (item: I) => string; className?: string
}) {
  const t = useT()
  const [at, setAt] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => setAt(0), [items])
  useEffect(() => { box.current?.querySelector('.active')?.scrollIntoView({ block: 'nearest' }) }, [at])
  useImperativeHandle(ref, () => ({
    onKeyDown: (e) => {
      if (!items.length) return false
      if (e.key === 'ArrowDown') setAt((at + 1) % items.length)
      else if (e.key === 'ArrowUp') setAt((at - 1 + items.length) % items.length)
      else if (e.key === 'Enter' || e.key === 'Tab') command(items[at] ?? items[0])
      else return false
      return true
    }
  }))
  return (
    <div className={`popover suggest ${className}`} ref={box}>
      {items.length === 0 && <p className="empty">{t('noResults')}</p>}
      {items.map((item, i) => {
        const g = group?.(item)
        return (
          <Fragment key={i}>
            {g && g !== (i ? group?.(items[i - 1]) : undefined) && <h4>{g}</h4>}
            <button type="button" className={`menu-item${i === at ? ' active' : ''}`} onMouseMove={() => setAt(i)}
              onMouseDown={(e) => e.preventDefault()} onClick={() => command(item)}>{row(item)}</button>
          </Fragment>
        )
      })}
    </div>
  )
}
function SlashList(props: ListProps<Block>) {
  const t = useT()
  return <List {...props} group={(b) => t(b.group)} row={(b) => <>
    <span className="menu-icon">{b.icon}</span><span className="menu-label">{t(b.key)}</span>{b.hint && <span className="menu-hint">{b.hint}</span>}
  </>} />
}
function EmojiList(props: ListProps<Emoji>) {
  return <List {...props} className="emoji-suggest" row={(e) => <><span className="menu-icon emoji">{e.char}</span><span className="menu-label" dir="ltr">{e.label}</span></>} />
}

function render<I>(Component: (p: ListProps<I>) => ReactNode, hideEmpty: boolean) {
  return () => {
    let view: ReactRenderer<Handle> | undefined
    let unmount: (() => void) | undefined
    const close = () => { unmount?.(); view?.destroy(); view = unmount = undefined }
    const show = (p: SuggestionProps<I>) => {
      if (hideEmpty && !p.items.length) return close()
      if (view) return view.updateProps({ items: p.items, command: p.command })
      view = new ReactRenderer(Component as never, { editor: p.editor, props: { items: p.items, command: p.command } })
      unmount = p.mount(view.element as HTMLElement)
    }
    return {
      onStart: show, onUpdate: show, onExit: close,
      onKeyDown: ({ event }: SuggestionKeyDownProps) => view?.ref?.onKeyDown(event) ?? false
    }
  }
}
const allow = ({ editor }: { editor: Editor }) => !editor.isActive('codeBlock')

export const SlashCommands = Extension.create({
  name: 'slash',
  addKeyboardShortcuts() {
    // The slash key types a letter on Arabic layouts, so open the menu by shortcut as well.
    return { 'Mod-/': () => openSlash(this.editor) }
  },
  addProseMirrorPlugins() {
    return [
      Suggestion<Block>({
        editor: this.editor, pluginKey: new PluginKey('slash'), char: '/', allowSpaces: true, placement: 'bottom-start', allow,
        items: ({ query }) => filterBlocks(query), render: render(SlashList, true),
        command: ({ editor, range, props }) => runBlock(editor, range, props)
      }),
      Suggestion<Emoji>({
        editor: this.editor, pluginKey: new PluginKey('emoji'), char: ':', minQueryLength: 2, placement: 'bottom-start', allow,
        items: ({ query }) => (query.length < 2 ? [] : searchEmoji(query, 8)), render: render(EmojiList, true),
        command: ({ editor, range, props }) => {
          rememberEmoji(props.char)
          editor.chain().focus().insertContentAt(range, `${props.char} `).run()
        }
      })
    ]
  }
})
export function openSlash(editor: Editor): boolean {
  const { $from } = editor.state.selection
  const before = $from.parent.textBetween(0, $from.parentOffset, '', ' ')
  return editor.chain().focus().insertContent(!before || before.endsWith(' ') ? '/' : ' /').run()
}

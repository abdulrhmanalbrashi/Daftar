import { useEffect, useMemo, useRef, useState } from 'react'
import { Shuffle, Trash2 } from 'lucide-react'
import { EMOJI, GROUPS, loadEmoji, randomEmoji, recentEmoji, rememberEmoji, searchEmoji } from './emoji'
import { useT } from './i18n'
import { IconButton, Popover } from './ui'

export function EmojiPicker({ anchor, onPick, onClose, onRemove }: {
  anchor: DOMRect; onPick: (char: string) => void; onClose: () => void; onRemove?: () => void
}) {
  const t = useT()
  const [query, setQuery] = useState('')
  const body = useRef<HTMLDivElement>(null)
  const [, setLoaded] = useState(EMOJI.length > 0)
  useEffect(() => { void loadEmoji().then(() => setLoaded(true)) }, [])
  const recent = useMemo(recentEmoji, [])
  const pick = (c: string) => { rememberEmoji(c); onPick(c); onClose() }
  const grid = (chars: { char: string; label?: string }[]) => (
    <div className="emoji-grid">
      {chars.map((e) => <button type="button" key={e.char} title={e.label} onClick={() => pick(e.char)}>{e.char}</button>)}
    </div>
  )
  const found = query ? searchEmoji(query) : null
  return (
    <Popover anchor={anchor} onClose={onClose} className="emoji-picker">
      <div className="emoji-top">
        <input autoFocus value={query} dir={query ? 'auto' : undefined} placeholder={t('searchEmoji')} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && found?.[0]) pick(found[0].char) }} />
        <IconButton label={t('random')} onClick={() => void randomEmoji().then(pick)}><Shuffle size={16} /></IconButton>
        {onRemove && <IconButton label={t('remove')} onClick={() => { onRemove(); onClose() }}><Trash2 size={16} /></IconButton>}
      </div>
      <div className="emoji-body" ref={body}>
        {found ? (found.length ? grid(found) : <p className="empty">{t('noResults')}</p>) : <>
          {recent.length > 0 && <section><h4>{t('recent')}</h4>{grid(recent.map((char) => ({ char })))}</section>}
          {GROUPS.map((g) => (
            <section key={g.group} data-group={g.group}><h4>{t(g.key)}</h4>{grid(EMOJI.filter((e) => e.group === g.group))}</section>
          ))}
        </>}
      </div>
      {!found && <div className="emoji-tabs">
        {GROUPS.map((g) => (
          <IconButton key={g.group} label={t(g.key)} onClick={() => body.current?.querySelector(`[data-group="${g.group}"]`)?.scrollIntoView()}>{g.icon}</IconButton>
        ))}
      </div>}
    </Popover>
  )
}

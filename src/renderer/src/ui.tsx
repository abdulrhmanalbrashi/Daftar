import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export type Anchor = DOMRect | null
export const rectOf = (e: { currentTarget: Element }): DOMRect => e.currentTarget.getBoundingClientRect()

/** Floating panel under an anchor, aligned to its reading-start edge and kept inside the window. */
export function Popover({ anchor, onClose, children, className = '' }: {
  anchor: DOMRect; onClose: () => void; children: ReactNode; className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const close = useRef(onClose)
  close.current = onClose

  useLayoutEffect(() => {
    const el = ref.current!
    const place = () => {
      const { offsetWidth: w, offsetHeight: h } = el
      const rtl = document.documentElement.dir === 'rtl'
      const left = rtl ? anchor.right - w : anchor.left
      const below = anchor.bottom + 4
      const top = below + h > innerHeight - 8 && anchor.top - h - 4 > 8 ? anchor.top - h - 4 : below
      setPos({ left: Math.max(8, Math.min(left, innerWidth - w - 8)), top: Math.max(8, Math.min(top, innerHeight - h - 8)) })
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(el)
    return () => ro.disconnect()
  }, [anchor])

  useEffect(() => {
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) close.current() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close.current() } }
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('pointerdown', down, true); document.removeEventListener('keydown', key, true) }
  }, [])

  return createPortal(
    <div ref={ref} className={`popover ${className}`} style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}
      onMouseDown={(e) => { if (!(e.target as Element).closest('input,textarea')) e.preventDefault() }}>{children}</div>,
    document.body
  )
}

export function MenuItem({ icon, label, hint, onClick, active, danger }: {
  icon?: ReactNode; label: string; hint?: ReactNode; onClick: () => void; active?: boolean; danger?: boolean
}) {
  return (
    <button type="button" className={`menu-item${active ? ' active' : ''}${danger ? ' danger' : ''}`}
      onMouseDown={(e) => e.preventDefault()} onClick={onClick}>
      {icon !== undefined && <span className="menu-icon">{icon}</span>}
      <span className="menu-label">{label}</span>
      {hint && <span className="menu-hint">{hint}</span>}
    </button>
  )
}

export function IconButton({ label, onClick, children, active, className = '' }: {
  label: string; onClick: (e: React.MouseEvent<HTMLButtonElement>) => void; children: ReactNode; active?: boolean; className?: string
}) {
  return (
    <button type="button" className={`icon-btn ${active ? 'active' : ''} ${className}`} title={label} aria-label={label}
      aria-pressed={active} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>{children}</button>
  )
}

export function Segmented<T extends string>({ value, options, onChange }: {
  value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void
}) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button type="button" key={o.value} className={o.value === value ? 'active' : ''} aria-pressed={o.value === value}
          title={o.title} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  )
}

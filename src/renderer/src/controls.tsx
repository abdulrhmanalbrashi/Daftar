import { useState } from 'react'
import { useT } from './i18n'
import { deletePage } from './store'

export function ConfirmDelete({ id }: { id: string }) {
  const t = useT()
  const [sure, setSure] = useState(false)
  return <button type="button" className="danger" onBlur={() => setSure(false)} onClick={() => sure ? void deletePage(id) : setSure(true)}>{sure ? t('confirmDelete') : t('deleteForever')}</button>
}

export function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={on} className="toggle-row" onClick={() => onChange(!on)}><span>{label}</span><i className={on ? 'on' : ''} /></button>
}

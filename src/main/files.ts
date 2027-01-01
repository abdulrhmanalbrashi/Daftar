import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import type { Encoding, FileContent, SaveResult } from '../shared'
import { writeSafe } from './storage'

interface Entry { path: string; encoding: Encoding; eol: string; mtime: number }
const MAX = 20 * 1024 * 1024
const BOM: Partial<Record<Encoding, number[]>> = { 'utf-8-bom': [0xef, 0xbb, 0xbf], 'utf-16le': [0xff, 0xfe], 'utf-16be': [0xfe, 0xff] }

export function decode(buf: Uint8Array): { text: string; encoding: Encoding } {
  for (const [encoding, bom] of Object.entries(BOM) as [Encoding, number[]][]) {
    if (bom.every((b, i) => buf[i] === b)) return { encoding, text: new TextDecoder(encoding === 'utf-8-bom' ? 'utf-8' : encoding).decode(buf) }
  }
  try { return { encoding: 'utf-8', text: new TextDecoder('utf-8', { fatal: true }).decode(buf) } }
  catch { return { encoding: 'windows-1256', text: new TextDecoder('windows-1256').decode(buf) } }
}

/** Null when Windows-1256 has no byte for some character. */
export function encode(text: string, encoding: Encoding): Buffer | null {
  if (encoding === 'windows-1256') {
    const table = new Map([...new TextDecoder('windows-1256').decode(Uint8Array.from({ length: 256 }, (_, i) => i))].map((c, i) => [c, i]))
    const bytes = [...text].map((c) => table.get(c))
    return bytes.includes(undefined) ? null : Buffer.from(bytes as number[])
  }
  const body = Buffer.from(text, encoding.startsWith('utf-16') ? 'utf16le' : 'utf8')
  return Buffer.concat([Buffer.from(BOM[encoding] ?? []), encoding === 'utf-16be' ? body.swap16() : body])
}

/**
 * Text files that live outside the notes folder. The window refers to them by id only, so it can never
 * name a path of its own. Unsaved text is kept as a draft until it is saved or discarded.
 */
export class TextFiles {
  private entries: Record<string, Entry> = {}
  private dir: string

  constructor(root: string) {
    this.dir = join(root, 'drafts')
    mkdirSync(this.dir, { recursive: true })
    try { this.entries = JSON.parse(readFileSync(join(this.dir, 'files.json'), 'utf8')) } catch { /* none open */ }
  }

  private persist(): void {
    writeSafe(join(this.dir, 'files.json'), JSON.stringify(this.entries))
  }
  private entry(id: string): Entry {
    if (!Object.hasOwn(this.entries, id)) throw new Error('Unknown file')
    return this.entries[id]
  }
  private draftPath = (id: string) => join(this.dir, `${id}.txt`)

  register(input: string): { id: string; name: string } {
    const path = resolve(input)
    const known = Object.keys(this.entries).find((id) => this.entries[id].path.toLowerCase() === path.toLowerCase())
    if (known) return { id: known, name: basename(path) }
    const id = randomUUID()
    this.entries[id] = { path, encoding: 'utf-8', eol: '\r\n', mtime: 0 }
    this.persist()
    return { id, name: basename(path) }
  }
  name = (id: string) => basename(this.entry(id).path)
  hasDraft = (id: string) => existsSync(this.draftPath(id))

  load(id: string): FileContent {
    const e = this.entry(id)
    const draft = this.hasDraft(id) ? readFileSync(this.draftPath(id), 'utf8') : null
    try {
      const stat = statSync(e.path)
      if (stat.size > MAX) throw new Error('The file is larger than 20 MB')
      const { text, encoding } = decode(readFileSync(e.path))
      if (text.includes('\0')) throw new Error('This is not a text file')
      const crlf = text.split('\r\n').length - 1
      // A draft keeps the time it was based on, so saving it can notice changes made elsewhere.
      if (draft === null) e.mtime = stat.mtimeMs
      e.encoding = encoding
      e.eol = crlf === 0 && /[\r\n]/.test(text) ? (text.includes('\n') ? '\n' : '\r') : '\r\n'
      this.persist()
      const normal = text.replace(/\r\n?/g, '\n')
      return { ok: true, path: e.path, encoding, eol: e.eol, saved: normal, text: draft ?? normal }
    } catch (err) {
      // The file is gone or unreadable, but unsaved text must still be reachable.
      if (draft !== null) return { ok: true, path: e.path, encoding: e.encoding, eol: e.eol, saved: null, text: draft }
      return { ok: false, path: e.path, error: (err as Error).message }
    }
  }

  /** Text that cannot go into the file yet stays in a draft, whatever this returns or throws. */
  save(id: string, text: string, force: { recreate?: boolean; overwrite?: boolean; utf8?: boolean } = {}): SaveResult {
    const e = this.entry(id)
    writeSafe(this.draftPath(id), text)
    if (!existsSync(e.path)) { if (!force.recreate) return 'missing' }
    else if (!force.overwrite && statSync(e.path).mtimeMs !== e.mtime) return 'changed'
    const encoding = force.utf8 ? 'utf-8' : e.encoding
    const bytes = encode(text.replace(/\n/g, e.eol), encoding)
    if (!bytes) return 'encoding'
    // Writing in place keeps the file's permissions and links.
    writeFileSync(e.path, bytes, { flush: true })
    e.encoding = encoding
    e.mtime = statSync(e.path).mtimeMs
    rmSync(this.draftPath(id), { force: true })
    this.persist()
    return 'saved'
  }

  forget(id: string): void {
    rmSync(this.draftPath(id), { force: true })
    delete this.entries[id]
    this.persist()
  }
}

/** File paths among command-line arguments, as sent by Explorer or a terminal. */
export function pathsIn(argv: string[], cwd: string): string[] {
  return argv.slice(1).filter((a) => a && !a.startsWith('-')).map((a) => resolve(cwd, a))
    .filter((p) => { try { return statSync(p).isFile() } catch { return false } })
}

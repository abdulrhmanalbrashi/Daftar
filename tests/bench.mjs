// Time from process start to a page that can be typed in: node tests/bench.mjs [Daftar.exe]
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const exe = process.argv[2] ?? join(import.meta.dirname, '../dist/win-unpacked/Daftar.exe')
const data = mkdtempSync(join(tmpdir(), 'daftar-bench-'))
const file = join(data, 'note.txt')
writeFileSync(file, 'hello\r\n'.repeat(200))
const run = (args) => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300) // let the previous run finish closing
  const r = spawnSync(exe, args, { env: { ...process.env, DAFTAR_DATA: data, DAFTAR_TEST: '1', DAFTAR_BENCH: '1' }, encoding: 'utf8', timeout: 15000 })
  if (!/ready/.test(r.stdout)) console.log('no answer', r.status, r.signal, r.error?.code ?? '', r.stderr.slice(0, 300))
  return Number(/ready (\d+)/.exec(r.stdout)?.[1] ?? NaN)
}
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1]
console.log('first run ', run([]), 'ms')
const index = join(data, 'workspace.json')
const ws = JSON.parse(readFileSync(index, 'utf8'))
/** Opens on one page holding the given lines. */
const note = (icon, lines) => {
  const id = Object.keys(ws.pages)[0]
  writeFileSync(index, JSON.stringify({ ...ws, pages: { [id]: { ...ws.pages[id], title: 'ملاحظة', icon, cover: null } } }))
  const doc = { type: 'doc', content: lines.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })) }
  writeFileSync(join(data, 'pages', `${id}.json`), JSON.stringify({ doc, text: lines.join('\n') }))
}
for (const [name, args, setup] of [
  ['welcome page', []],
  ['plain note  ', [], () => note(null, Array(40).fill('سطر عادي من ملاحظة يومية'))],
  ['emoji note  ', [], () => note('👋', Array(40).fill('سطر عادي 🎉 من ملاحظة يومية'))],
  ['text file   ', [file]]
]) {
  setup?.()
  run(args)
  const t = Array.from({ length: 7 }, () => run(args))
  console.log(name, 'median', median(t), 'ms  ', t.join(' '))
}
rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })

// Each scenario runs the built app in its own data folder, all at once.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import electronPath from 'electron'
import { _electron } from 'playwright-core'

const shots = join(import.meta.dirname, 'shots')
mkdirSync(shots, { recursive: true })
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAGCAIAAAB1kpiRAAAAFUlEQVR4nGP8z4APMOGVHbHSQ0waAEAIAQvhDBvVAAAAAElFTkSuQmCC'

const running = new Map()
async function launch(data, files = []) {
  const app = await _electron.launch({ executablePath: electronPath, args: ['.', ...files], env: { ...process.env, DAFTAR_DATA: data, DAFTAR_TEST: '1' } })
  running.set(data, app)
  return app
}
async function open(data, files) {
  const app = await launch(data, files)
  const page = await app.firstWindow()
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.waitForSelector(files ? '.file-text' : '.tiptap')
  return { app, page, errors, shot: (n) => page.screenshot({ path: join(shots, `${n}.png`) }) }
}
const index = (data) => JSON.parse(readFileSync(join(data, 'workspace.json'), 'utf8'))
const body = (data, id) => JSON.parse(readFileSync(join(data, 'pages', `${id}.json`), 'utf8'))
async function fresh(page, title) {
  await page.keyboard.press('Control+n')
  await page.waitForFunction(() => document.activeElement?.classList.contains('page-title') && !document.activeElement.value)
  await page.keyboard.type(title)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.activeElement?.classList.contains('tiptap'))
}
async function slash(page, query) {
  await page.keyboard.type(`/${query}`)
  await page.waitForSelector('.suggest .menu-item')
  await page.keyboard.press('Enter')
}

const scenarios = {
  async welcome(data) {
    const s = await open(data)
    assert.equal(await s.page.evaluate(() => document.documentElement.dir), 'rtl')
    assert.ok(await s.page.locator('.callout').count())
    await s.page.waitForTimeout(500)
    await s.shot('welcome')
    await s.page.locator('.tiptap h2').first().hover()
    await s.page.waitForTimeout(250)
    const g = await s.page.evaluate(() => {
      const h = document.querySelector('.drag-handle').getBoundingClientRect(), b = document.querySelector('.tiptap h2').getBoundingClientRect()
      return { handle: h.left, right: b.right, off: Math.abs((h.top + h.bottom) / 2 - (b.top + b.bottom) / 2) }
    })
    assert.ok(g.handle >= g.right, `handle on the right of RTL blocks: ${JSON.stringify(g)}`)
    assert.ok(g.off < 8, `handle lines up with its block: ${JSON.stringify(g)}`)
    await s.page.locator('.grip').click()
    await s.page.waitForSelector('.block-menu')
    await s.shot('block-menu')
    return s
  },

  async blocksAndDirection(data) {
    const s = await open(data)
    const { page } = s
    await fresh(page, 'اختبار')
    const dir = () => page.evaluate(() => getComputedStyle(document.querySelector('.tiptap > p:last-of-type')).direction)
    assert.equal(await dir(), 'rtl', 'an empty line follows the Arabic page')
    await page.keyboard.type('مرحبا world')
    await page.keyboard.press('Enter')
    await page.keyboard.type('Hello عالم')
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.tiptap > p')].slice(0, 2).map((p) => getComputedStyle(p).direction).join()), 'rtl,ltr')
    await page.keyboard.press('Control+Shift+X')
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelectorAll('.tiptap > p')[1]).direction), 'rtl', 'manual direction wins')
    for (const [q, sel] of [['عنوان 1', 'h1'], ['مهام', 'ul[data-type=taskList]'], ['تنبيه', '.callout'], ['quote', 'blockquote'], ['طي', 'div[data-type=details]'], ['جدول', 'table'], ['كود', 'pre'], ['فاصل', 'hr']]) {
      await page.evaluate(() => { const e = document.querySelector('.tiptap').editor; e.chain().insertContentAt(e.state.doc.content.size, { type: 'paragraph' }).focus('end').run() })
      await slash(page, q)
      assert.ok(await page.locator(`.tiptap ${sel}`).count(), `/${q} inserts ${sel}`)
    }
    await page.evaluate(() => document.querySelector('.tiptap').editor.chain().insertContentAt(0, { type: 'paragraph' }).focus('start').run())
    await page.keyboard.type(':قلب')
    await page.waitForSelector('.emoji-suggest .menu-item')
    await page.keyboard.press('Enter')
    assert.match(await page.locator('.tiptap > p').first().innerText(), /\p{Extended_Pictographic}/u)
    await page.waitForTimeout(700)
    await s.shot('blocks')
    const id = index(data).active
    assert.ok(body(data, id).doc.content.some((n) => n.attrs?.dir === 'rtl'), 'manual direction is saved')
    return s
  },

  async handles(data) {
    const s = await open(data)
    const { page } = s
    await fresh(page, 'سحب')
    for (const line of ['واحد', 'اثنان', 'ثلاثة']) { await page.keyboard.type(line); if (line !== 'ثلاثة') await page.keyboard.press('Enter') }
    const lines = () => page.evaluate(() => [...document.querySelectorAll('.tiptap > *')].map((e) => e.innerText.trim()).filter(Boolean).join())
    await page.keyboard.press('Control+Shift+ArrowUp')
    assert.equal(await lines(), 'واحد,ثلاثة,اثنان', 'keyboard move')
    const block = (text) => page.locator('.tiptap > *', { hasText: text })
    await block('واحد').hover()
    await page.waitForTimeout(200)
    const grip = await page.locator('.grip').boundingBox()
    const target = await block('اثنان').boundingBox()
    await page.mouse.move(grip.x + 10, grip.y + 12)
    await page.mouse.down()
    await page.mouse.move(grip.x - 40, grip.y + 30, { steps: 4 })
    await page.mouse.move(target.x + target.width - 30, target.y + target.height - 3, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(200)
    assert.equal(await lines(), 'ثلاثة,اثنان,واحد', 'drag moves the block')
    await block('اثنان').hover()
    await page.waitForTimeout(200)
    await page.locator('.grip').click()
    await page.locator('.block-menu').getByText('قائمة مهام').click()
    assert.equal(await page.locator('.tiptap ul[data-type=taskList] li p').innerText(), 'اثنان')
    await block('ثلاثة').hover()
    await page.waitForTimeout(200)
    await page.locator('.drag-handle').getByLabel('إضافة كتلة').click()
    await page.waitForSelector('.suggest')
    await page.waitForTimeout(200)
    await s.shot('slash')
    await page.keyboard.press('Escape')
    return s
  },

  async confetti(data) {
    const s = await open(data)
    const boxes = s.page.locator('.tiptap li input')
    for (let i = 1; i < await boxes.count(); i++) await boxes.nth(i).click()
    await s.page.waitForSelector('canvas.confetti')
    await s.shot('confetti')
    return s
  },

  async formatting(data) {
    const s = await open(data)
    const { page } = s
    await fresh(page, 'Formatting')
    await page.keyboard.type('Select me')
    await page.keyboard.press('Control+a')
    await page.waitForSelector('.text-bar')
    await page.waitForTimeout(250)
    await s.shot('text-bar')
    await page.getByLabel('غامق').click()
    assert.equal(await page.locator('.tiptap strong').innerText(), 'Select me')
    await page.getByLabel('اللون', { exact: true }).click()
    await page.locator('.popover [data-color=red]').click()
    assert.equal(await page.locator('.tiptap span[data-color=red]').count(), 1)
    await page.getByLabel('رابط').click()
    await page.locator('.link-form input').fill('example.com')
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('.tiptap a').getAttribute('href'), 'https://example.com')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')
    await page.keyboard.type('aa bb aa')
    await page.keyboard.press('Control+f')
    await page.keyboard.type('aa')
    assert.equal(await page.locator('.find-count').innerText(), '1/2')
    await page.locator('.find-bar input').nth(1).fill('cc')
    await page.getByText('استبدال الكل').click()
    assert.match(await page.locator('.tiptap').innerText(), /cc bb cc/)
    await page.keyboard.press('Escape')
    // markdown export keeps the text of custom marks and blocks
    const md = await page.evaluate(() => {
      const e = document.querySelector('.tiptap').editor
      e.chain().focus('end').insertContent([{ type: 'callout', attrs: { icon: '🔥' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hot' }] }] },
        { type: 'details', content: [{ type: 'detailsSummary', content: [{ type: 'text', text: 'sum' }] }, { type: 'detailsContent', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'inner' }] }] }] }]).run()
      return e.getMarkdown()
    })
    for (const part of ['Select me', '> 🔥 hot', 'sum', 'inner']) assert.ok(md.includes(part), `markdown has "${part}":\n${md}`)
    return s
  },

  async imagesAndExport(data) {
    const s = await open(data)
    const { page, app } = s
    await fresh(page, 'صور')
    await page.evaluate((b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
      const d = new DataTransfer()
      d.items.add(new File([bytes], 'x.png', { type: 'image/png' }))
      document.querySelector('.tiptap').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }))
    }, PNG)
    await page.waitForFunction(() => document.querySelector('.image-frame img')?.naturalWidth === 10)
    assert.equal(readdirSync(join(data, 'assets')).length, 1)
    const frame = await page.locator('.image-frame').boundingBox()
    await page.mouse.move(frame.x + frame.width - 8, frame.y + frame.height / 2)
    await page.mouse.down()
    await page.mouse.move(frame.x + frame.width - 150, frame.y + frame.height / 2, { steps: 5 })
    await page.mouse.up()
    assert.ok((await page.locator('.image-frame').boundingBox()).width < frame.width - 100, 'image resizes')
    await s.shot('image')
    for (const kind of ['md', 'html', 'pdf']) {
      const out = join(data, `export.${kind}`)
      await app.evaluate(({ dialog }, filePath) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath }) }, out)
      await page.locator('.topbar').getByLabel('المزيد').click()
      await page.getByText({ md: 'تصدير Markdown', html: 'تصدير HTML', pdf: 'تصدير PDF' }[kind]).click()
      for (let i = 0; i < 60 && !existsSync(out); i++) await page.waitForTimeout(100)
      assert.ok(existsSync(out), `${kind} written`)
      await page.waitForTimeout(300)
    }
    assert.match(readFileSync(join(data, 'export.md'), 'utf8'), /!\[.*\]\(export_images\/[a-f0-9]+\.png\)/)
    assert.equal(readdirSync(join(data, 'export_images')).length, 1)
    assert.match(readFileSync(join(data, 'export.html'), 'utf8'), /<img[^>]+src="data:image\/png;base64/)
    assert.equal(readFileSync(join(data, 'export.pdf')).subarray(0, 5).toString(), '%PDF-')
    return s
  },

  async pagesAndPersistence(data) {
    let s = await open(data)
    let { page } = s
    await fresh(page, 'أب')
    await page.keyboard.type('نص عن أحمَد ')
    await slash(page, 'صفحة فرعية')
    await page.locator('.page-link').click()
    await page.waitForFunction(() => document.activeElement?.classList.contains('page-title'))
    await page.keyboard.type('ابن')
    await page.keyboard.press('Control+k')
    await page.keyboard.type('احمد')
    await page.waitForSelector('.search-results small')
    assert.match(await page.locator('.search-results').innerText(), /أب/)
    await s.shot('search')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.querySelector('.page-title').value === 'أب')
    await page.keyboard.press('Control+b')
    await page.locator('.tiptap > p').first().click()
    await page.keyboard.press('End')
    await page.keyboard.type(' آخر')
    await s.app.close() // closes inside the save delay, so this checks the flush
    const w = index(data)
    const parent = Object.values(w.pages).find((p) => p.title === 'أب')
    const child = Object.values(w.pages).find((p) => p.title === 'ابن')
    assert.equal(child.parentId, parent.id)
    assert.match(body(data, parent.id).text, /آخر/)

    s = await open(data); page = s.page
    await page.waitForFunction(() => document.querySelector('.page-title').value === 'أب')
    await page.locator('.topbar').getByLabel('المزيد').click()
    await page.getByText('نقل إلى السلة').click()
    await page.waitForTimeout(500)
    assert.ok(index(data).pages[child.id].trashedAt, 'child goes to the trash with its parent')
    await page.getByText('سلة المحذوفات').click()
    await page.locator('.trash-row', { hasText: 'أب' }).getByText('استعادة').click()
    await page.waitForTimeout(500)
    assert.equal(index(data).pages[child.id].trashedAt, null, 'and comes back with it')
    return s
  },

  async textFiles(data) {
    const dir = join(data, 'ملفات نصية')
    mkdirSync(dir)
    const old = join(dir, 'قديم.txt'), wide = join(dir, 'wide.txt'), unix = join(dir, 'unix.md')
    const marhaba = [0xe3, 0xd1, 0xcd, 0xc8, 0xc7]
    writeFileSync(old, Buffer.from([...marhaba, 13, 10, ...marhaba]))
    writeFileSync(wide, Buffer.from('\ufeffone', 'utf16le'))
    writeFileSync(unix, '# a\n\n* x\n')
    let s = await open(data, [old])
    let { page, app } = s
    const area = page.locator('.file-text')
    const answer = (n) => app.evaluate(({ dialog }, response) => { dialog.showMessageBox = async () => ({ response }) }, n)
    const shown = (v) => page.waitForFunction((x) => document.querySelector('.file-text')?.value === x, v)
    const state = (v) => page.waitForFunction((x) => document.querySelector('.save-state')?.textContent === x, v)
    await shown('مرحبا\nمرحبا')
    const until = async (check, what) => {
      for (let i = 0; i < 60; i++) { if (check()) return; await page.waitForTimeout(50) }
      assert.fail(what)
    }
    const text = (path) => readFileSync(path, 'utf8')
    await area.press('Control+End')
    await page.keyboard.type('!')
    await until(() => readFileSync(old).length === 13, 'saved without Ctrl+S')
    assert.deepEqual([...readFileSync(old)], [...marhaba, 13, 10, ...marhaba, 33], 'encoding and line endings are kept')
    await state('محفوظ')
    await s.shot('text-file')

    await page.keyboard.type('😀')
    await state('غير محفوظ')
    assert.equal(readFileSync(old).length, 13, 'the encoding is never changed without asking')
    await answer(1)
    await page.keyboard.press('Control+s')
    await page.waitForTimeout(300)
    assert.equal(readFileSync(old).length, 13, 'refusing UTF-8 leaves the file alone')
    await state('غير محفوظ')
    await answer(0)
    await page.keyboard.press('Control+s')
    await state('محفوظ')
    assert.equal(text(old), 'مرحبا\r\nمرحبا!😀')

    writeFileSync(old, 'changed elsewhere')
    await page.keyboard.type('x')
    await state('غير محفوظ')
    assert.equal(text(old), 'changed elsewhere', 'never overwrites outside changes silently')
    await s.shot('text-file-conflict')
    await answer(1) // do not save
    await page.keyboard.press('Control+w')
    await page.waitForSelector('.tiptap')
    assert.equal(text(old), 'changed elsewhere')

    // Explorer starts a second process; the running window must take the file over.
    spawn(electronPath, ['.', wide, unix], { env: { ...process.env, DAFTAR_DATA: data, DAFTAR_TEST: '1' }, stdio: 'ignore' })
    await shown('# a\n\n* x\n')
    await area.press('Control+End')
    await page.keyboard.type('y')
    await until(() => text(unix) === '# a\n\n* x\ny', 'markdown is not reformatted')
    await state('محفوظ')
    writeFileSync(unix, 'newer\n')
    await page.evaluate(() => dispatchEvent(new Event('focus')))
    await shown('newer\n')
    rmSync(unix)
    await area.press('Control+End')
    await page.keyboard.type('z')
    await state('غير محفوظ')
    assert.ok(!existsSync(unix), 'a deleted file is not brought back by itself')
    await page.keyboard.press('Control+s')
    await state('محفوظ')
    assert.equal(text(unix), 'newer\nz')

    await page.locator('.tab', { hasText: 'wide' }).locator('button').first().click()
    await shown('one')
    await area.press('Control+End')
    await page.keyboard.type(' two')
    await page.keyboard.press('Control+f')
    await page.keyboard.type('one')
    await page.locator('.find-bar input').nth(1).fill('1')
    await page.getByText('استبدال الكل').click()
    await shown('1 two')
    await page.keyboard.press('Control+w') // closes at once and without a question
    await page.waitForFunction(() => document.querySelectorAll('.tab').length === 2)
    assert.deepEqual(readFileSync(wide), Buffer.from('\ufeff1 two', 'utf16le'), 'closing saves, still as UTF-16')
    return s
  },

  // The process dies without a chance to save, as in a power cut.
  async suddenStop(data) {
    const path = join(data, 'note.txt')
    writeFileSync(path, 'start')
    let s = await open(data)
    // app.process() can be a launcher, so ask the app which process it is.
    const die = async () => process.kill(await s.app.evaluate(() => process.pid), 'SIGKILL')
    await fresh(s.page, 'ملاحظة')
    await s.page.keyboard.type('لا تضيع')
    await s.page.waitForTimeout(700)
    await die()
    s = await open(data, [path])
    await s.page.locator('.file-text').press('Control+End')
    await s.page.keyboard.type(' more')
    await s.page.waitForTimeout(700)
    await die()
    s = await open(data, [])
    assert.equal(await s.page.locator('.file-text').inputValue(), 'start more')
    assert.equal(readFileSync(path, 'utf8'), 'start more')
    await s.page.locator('.tab', { hasText: 'ملاحظة' }).locator('button').first().click()
    await s.page.waitForFunction(() => document.querySelector('.tiptap')?.textContent.includes('لا تضيع'))
    return s
  },

  async instantOpen(data) {
    const s = await open(data)
    const visible = () => s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible())
    const close = () => s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
    await s.page.getByText('الإعدادات').click()
    await s.page.getByText('فتح فوري').click()
    await s.shot('settings')
    await s.page.waitForTimeout(600)
    await close()
    assert.equal(await visible(), false, 'closing only hides the window')
    spawn(electronPath, ['.'], { env: { ...process.env, DAFTAR_DATA: data, DAFTAR_TEST: '1' }, stdio: 'ignore' })
    for (let i = 0; i < 80 && !(await visible()); i++) await new Promise((ok) => setTimeout(ok, 50))
    assert.equal(await visible(), true, 'starting it again shows the same window')
    return s // must still quit normally
  },

  async importAndDamage(data) {
    mkdirSync(join(data, 'in'), { recursive: true })
    writeFileSync(join(data, 'in', 'قديم.txt'), Buffer.from([0xe3, 0xd1, 0xcd, 0xc8, 0xc7])) // "مرحبا" in Windows-1256
    writeFileSync(join(data, 'in', 'doc.md'), '# Head\n\n- [x] done\n- [ ] todo\n\n**bold**\n')
    let s = await open(data)
    let { page } = s
    await s.app.evaluate(({ dialog }, filePaths) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths }) }, ['قديم.txt', 'doc.md'].map((f) => join(data, 'in', f)))
    await page.getByText('استيراد').click()
    await page.waitForSelector('.tiptap ul[data-type=taskList]')
    assert.equal(await page.locator('.tiptap strong').innerText(), 'bold')
    await page.locator('.tab', { hasText: 'قديم' }).locator('button').first().click()
    await page.waitForFunction(() => document.querySelector('.tiptap')?.innerText.includes('مرحبا'))
    await page.getByText('الإعدادات').click()
    await page.getByText('داكن').click()
    await page.getByText('English', { exact: true }).click()
    await page.waitForFunction(() => document.documentElement.dir === 'ltr' && document.documentElement.dataset.theme === 'dark')
    await page.locator('.tab').first().locator('button').first().click()
    await page.waitForSelector('.callout')
    await page.waitForTimeout(400)
    await s.shot('english-dark')
    const id = index(data).active
    await s.app.close()
    const file = join(data, 'pages', `${id}.json`)
    writeFileSync(file, '{"doc": broken')
    writeFileSync(join(data, 'workspace.json'), 'broken')
    s = await (async () => {
      const app = await launch(data)
      return { app, page: await app.firstWindow(), errors: [] }
    })()
    await s.page.waitForSelector('.row')
    await s.page.evaluate(() => [...document.querySelectorAll('.row-main')].find((r) => r.textContent.includes('أهلًا')).click())
    await s.page.waitForSelector('.page-error')
    await s.page.waitForTimeout(600)
    assert.equal(readFileSync(file, 'utf8'), '{"doc": broken', 'a damaged page is never overwritten')
    return s
  }
}

const only = process.argv.slice(2)
const names = Object.keys(scenarios).filter((n) => !only.length || only.includes(n))
const results = await Promise.all(names.map(async (name) => {
  const data = mkdtempSync(join(tmpdir(), 'daftar-test-'))
  let s
  try {
    s = await Promise.race([scenarios[name](data), new Promise((_, no) => setTimeout(() => no(new Error('timed out after 50s')), 50000))])
    assert.deepEqual(s.errors, [], 'no errors in the console')
    return [name, null]
  } catch (e) {
    await running.get(data)?.windows()[0]?.screenshot({ path: join(shots, `FAIL-${name}.png`), timeout: 3000 }).catch(() => {})
    return [name, e]
  } finally {
    await running.get(data)?.close().catch(() => {})
    try { rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) } catch (e) { console.warn(`left behind: ${data} (${e.code})`) }
  }
}))
for (const [name, e] of results) console.log(e ? `FAIL ${name}\n${e.stack.split('\n').slice(0, 14).join('\n')}` : `ok   ${name}`)
process.exit(results.some(([, e]) => e) ? 1 : 0)

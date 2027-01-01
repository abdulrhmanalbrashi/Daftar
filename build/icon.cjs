// Draws build/icon.png: npx electron build/icon.cjs
const { app, BrowserWindow } = require('electron')
const { writeFileSync } = require('node:fs')
const { join } = require('node:path')
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#4da3ff"/><stop offset="1" stop-color="#1450d2"/></linearGradient>
<linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ff4b4b"/><stop offset="1" stop-color="#d90f2b"/></linearGradient></defs>
<rect x="72" y="36" width="368" height="440" rx="56" fill="url(#g)"/><rect x="386" y="36" width="14" height="440" fill="#0003"/>
<path d="M262 92 138 282h80l-32 138 138-198h-84z" fill="url(#r)" stroke="#fff" stroke-width="22" stroke-linejoin="round" paint-order="stroke"/></svg>`
const draw = `new Promise((ok) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(i, 0, 0); ok(c.toDataURL()) }; i.src = 'data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}' })`
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false })
  await w.loadURL('about:blank')
  writeFileSync(join(__dirname, 'icon.png'), Buffer.from((await w.webContents.executeJavaScript(draw)).split(',')[1], 'base64'))
  app.quit()
})

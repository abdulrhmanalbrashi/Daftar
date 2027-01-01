import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: { build: { minify: true } },
  preload: {},
  renderer: {
    build: { minify: true, modulePreload: false },
    plugins: [
      react(),
      {
        // React's dev refresh needs an inline script; the built app keeps the strict policy.
        name: 'dev-csp',
        apply: 'serve',
        transformIndexHtml: (html) => html.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
      }
    ]
  }
})

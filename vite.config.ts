import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { firmwarePath, pages } from './src/pages.ts'

function pageEntries() {
  const entries = new Map<string, string>(pages.map(page => [page.path, page.title]))
  const file = process.env.FIRMWARE_CATALOG
  if (file) {
    const { schemaVersion, releases } = JSON.parse(readFileSync(file, 'utf8'))
    if (schemaVersion !== 2 || !Array.isArray(releases)) throw new Error('Invalid firmware catalog')
    for (const release of releases) {
      const title = release.name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
      entries.set(firmwarePath(release), title)
    }
  }
  return entries
}

export default defineConfig({
  base: '/',
  // Mirror the Pages project path in development and vite preview.
  server: {
    proxy: {
      '/firmware-releases/': {
        target: 'https://thelastoutpostworkshop.github.io',
        changeOrigin: true,
        configure(proxy) {
          proxy.on('proxyReq', request => {
            request.removeHeader('cookie')
            request.removeHeader('authorization')
          })
        }
      }
    }
  },
  plugins: [
    vue(),
    {
      name: 'github-pages-entries',
      apply: 'build',
      enforce: 'post',
      generateBundle(_, bundle) {
        // GitHub Pages needs a real index.html for each direct link and refresh.
        const index = bundle['index.html']
        if (index?.type !== 'asset') this.error('Missing built index.html')
        const html = Buffer.from(index.source).toString()
        // Titles published after this build can still open through the app's firmware route.
        this.emitFile({ type: 'asset', fileName: '404.html', source: html })
        for (const [path, title] of pageEntries()) {
          this.emitFile({
            type: 'asset',
            fileName: path.slice(1) + 'index.html',
            source: html.replace(/<title>[^<·]+ ·/, () => '<title>' + title + ' ·')
          })
        }
      }
    }
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  }
})


import { fileURLToPath, URL } from 'node:url'

import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { pages } from './src/pages.ts'

export default defineConfig({
  base: '/',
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
        for (const page of pages) {
          if (page.path === '/') continue
          this.emitFile({
            type: 'asset',
            fileName: page.path.slice(1) + 'index.html',
            source: Buffer.from(index.source).toString().replace('<title>Maker Tools', '<title>' + page.title)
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


import { fileURLToPath, URL } from 'node:url'

import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { pages } from './src/pages.ts'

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
        for (const page of pages) {
          this.emitFile({
            type: 'asset',
            fileName: page.path.slice(1) + 'index.html',
            source: Buffer.from(index.source).toString().replace(/<title>[^<·]+ ·/, '<title>' + page.title + ' ·')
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


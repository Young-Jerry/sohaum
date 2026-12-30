import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { createRequire } from 'node:module'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'

const pdfRoot = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'))
const pdfAssets = ['cmaps', 'standard_fonts', 'wasm', 'iccs']
function pdfResources(base: string): Plugin {
  return {
    name: 'pdfjs-resources',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = new URL(req.url || '/', 'http://localhost').pathname
        const prefix = base.replace(/\/?$/, '/') + 'pdfjs/'
        if (!pathname.startsWith(prefix)) return next()
        const [folder, file, ...rest] = pathname.slice(prefix.length).split('/')
        if (!pdfAssets.includes(folder) || !file || rest.length || !/^[\w.-]+$/.test(file)) return next()
        const path = join(pdfRoot, folder, file)
        if (!existsSync(path)) return next()
        res.setHeader('Content-Type', file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream')
        res.end(readFileSync(path))
      })
    },
    generateBundle() {
      for (const folder of pdfAssets) {
        for (const file of readdirSync(join(pdfRoot, folder))) {
          this.emitFile({ type: 'asset', fileName: 'pdfjs/' + folder + '/' + file, source: readFileSync(join(pdfRoot, folder, file)) })
        }
      }
    }
  }
}
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const base = process.env.PAGES_BASE || env.PAGES_BASE || '/'
  return {
    plugins: [react(), pdfResources(base)],
    base,
  }
})

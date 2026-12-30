// Run against the production build with CHROME_PATH pointing to Chrome or Chromium.
import { createServer } from 'node:http'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { extname, resolve, join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const chrome = process.env.CHROME_PATH
if (!chrome) throw new Error('Set CHROME_PATH to the Chrome or Chromium executable.')
const base = process.env.PAGES_BASE || '/'
const root = resolve('dist')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.mjs': 'text/javascript' }
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname
    if (!path.startsWith(base)) throw new Error('Outside base')
    const file = resolve(root, decodeURIComponent(path.slice(base.length)) || 'index.html')
    if (!file.startsWith(root + (process.platform === 'win32' ? '\\' : '/'))) throw new Error('Outside build')
    const bytes = await readFile(file)
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' })
    res.end(bytes)
  } catch {
    res.writeHead(404); res.end()
  }
})
const profile = await mkdtemp(join(tmpdir(), 'sohaum-chrome-'))
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const url = 'http://127.0.0.1:' + server.address().port + base
  const { stdout } = await promisify(execFile)(chrome, [
    '--headless', '--disable-gpu', '--no-first-run', '--no-proxy-server',
    '--user-data-dir=' + profile, '--virtual-time-budget=5000', '--dump-dom', url
  ], { timeout: 60000, maxBuffer: 5 * 1024 * 1024 })
  if (!stdout.includes('class="site-header"') || !stdout.includes('class="home-shortcuts"') || stdout.includes('id="startup-status"')) {
    throw new Error('The production homepage did not render the application shell.')
  }
  console.log('Production homepage rendered successfully at ' + base)
} finally {
  server.close()
  if (dirname(profile) === resolve(tmpdir()) && profile.startsWith(join(resolve(tmpdir()), 'sohaum-chrome-'))) {
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
}

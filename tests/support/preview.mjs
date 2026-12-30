// Local-only integration preview. It never connects to a hosted Supabase project.
import { createServer } from 'vite'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fixturePdf } from './pdf-fixture.mjs'

const port = 5176
const origin = 'http://127.0.0.1:' + port
process.env.VITE_SUPABASE_URL = origin + '/__mock'
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'local-test-key'
const directory = await mkdtemp(join(tmpdir(), 'sohaum-test-'))
const owner = '11111111-1111-4111-8111-111111111111'
const exp = Math.floor(Date.now() / 1000) + 86400
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
const token = encode({ alg: 'HS256', typ: 'JWT' }) + '.' + encode({ sub: owner, role: 'authenticated', exp }) + '.test'
const session = { access_token: token, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 86400,
  expires_at: exp, user: { id: owner, email: 'local@example.test', aud: 'authenticated', role: 'authenticated' } }
const names = ['library_documents','library_collections','library_document_collections','library_progress','library_bookmarks','workspace_notes']
const tables = Object.fromEntries(names.map(name => [name, []]))
const objects = new Map()
const uploads = new Map()
let interruptNextPatch = false
async function persist() { await writeFile(join(directory, 'tables.json'), JSON.stringify(tables)) }
function json(res, value, status = 200, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers }); res.end(JSON.stringify(value))
}
async function body(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  return Buffer.concat(chunks)
}
function matches(row, params) {
  for (const [key, value] of params) {
    if (['select','order','offset','limit','or'].includes(key)) continue
    if (value.startsWith('eq.') && String(row[key]) !== value.slice(3)) return false
    if (value === 'not.is.null' && row[key] == null) return false
    if (value.startsWith('ilike.')) {
      const term = value.slice(6).replace(/^%|%$/g, '').replace(/\\([%_\\])/g, '$1').toLowerCase()
      if (!String(row[key] || '').toLowerCase().includes(term)) return false
    }
  }
  return true
}
async function middleware(req, res, next) {
  const url = new URL(req.url || '/', origin)
  if (url.pathname === '/__fixture.pdf' || url.pathname === '/__fixture-large.pdf') {
    res.writeHead(200, { 'Content-Type': 'application/pdf' }); res.end(fixturePdf(url.pathname.includes('large') ? 7 * 1024 * 1024 : 0)); return
  }
  if (url.pathname === '/__interrupt-next-upload' && req.method === 'POST') {
    interruptNextPatch = true; return json(res, { ready: true })
  }
  if (!url.pathname.startsWith('/__mock/')) return next()
  try {
    const path = decodeURIComponent(url.pathname.slice('/__mock'.length))
    if (path === '/auth/v1/user') return json(res, session.user)
    if (path === '/rest/v1/profiles') return json(res, { id: owner })
    if (path === '/rest/v1/site_settings') return json(res, { id: 'site', biography: {}, contact_email: '', introduction: 'Local test workspace.' })
    if (path === '/rest/v1/rpc/library_categories') return json(res, [...new Set(tables.library_documents.map(d => d.category))].map(category => ({ category })))
    if (path === '/rest/v1/rpc/save_library_progress') {
      const data = JSON.parse((await body(req)).toString())
      const row = tables.library_progress.find(r => r.document_id === data.doc)
      if (!row || row.last_opened_at <= data.opened) {
        const nextRow = { document_id: data.doc, owner_id: owner, page: data.page_number, last_opened_at: data.opened }
        if (row) Object.assign(row, nextRow); else tables.library_progress.push(nextRow)
        const doc = tables.library_documents.find(d => d.id === data.doc)
        if (doc) doc.last_opened_at = data.opened
        await persist()
      }
      return json(res, null)
    }
    if (path.startsWith('/rest/v1/')) {
      const table = path.slice('/rest/v1/'.length)
      const rows = tables[table] || []
      const single = String(req.headers.accept).includes('vnd.pgrst.object')
      if (req.method === 'GET') {
        let found = rows.filter(row => matches(row, url.searchParams))
        const count = found.length
        const order = url.searchParams.get('order')?.split(',')[0]?.split('.')
        if (order) found = [...found].sort((a,b) => String(a[order[0]] ?? '').localeCompare(String(b[order[0]] ?? '')) * (order[1] === 'desc' ? -1 : 1))
        const start = Number(url.searchParams.get('offset') || 0), limit = Number(url.searchParams.get('limit') || 1000)
        found = found.slice(start, start + limit)
        return json(res, single ? found[0] || null : found, 200, { 'Content-Range': '0-' + Math.max(0, found.length-1) + '/' + count })
      }
      if (!tables[table]) return json(res, [], 201)
      if (req.method === 'POST') {
        const data = JSON.parse((await body(req)).toString())
        const row = { id: randomUUID(), owner_id: owner, created_at: new Date().toISOString(), reading_status: 'planned', ...data }
        if (table === 'library_documents') row.search_text = (row.title + ' ' + row.author).toLowerCase()
        rows.push(row); await persist(); return json(res, single ? row : [row], 201)
      }
      const found = rows.filter(row => matches(row, url.searchParams))
      if (req.method === 'PATCH') {
        const data = JSON.parse((await body(req)).toString()); found.forEach(r => Object.assign(r, data))
      } else if (req.method === 'DELETE') tables[table] = rows.filter(r => !found.includes(r))
      await persist(); return json(res, single ? found[0] || null : found)
    }
    if (path === '/storage/v1/object/list/personal-library') {
      const data = JSON.parse((await body(req)).toString())
      const prefix = data.prefix + '/'
      return json(res, [...objects.keys()].filter(k => k.startsWith(prefix)).map(k => ({ name: k.slice(prefix.length) })))
    }
    if (path.startsWith('/storage/v1/object/sign/personal-library/')) {
      const key = path.slice('/storage/v1/object/sign/personal-library/'.length)
      if (req.method === 'POST') return json(res, { signedURL: '/object/sign/personal-library/' + key + '?token=local-test' })
      const file = objects.get(key)
      if (!file) return json(res, { error: 'Missing' }, 404)
      const bytes = await readFile(file)
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '')
      if (range) {
        const start = Number(range[1]), end = range[2] ? Math.min(Number(range[2]), bytes.length-1) : bytes.length-1
        res.writeHead(206, { 'Content-Type': 'application/pdf', 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes ' + start + '-' + end + '/' + bytes.length, 'Content-Length': end-start+1 })
        res.end(bytes.subarray(start, end+1)); return
      }
      res.writeHead(200, { 'Content-Type': 'application/pdf', 'Accept-Ranges': 'bytes', 'Content-Length': bytes.length }); res.end(bytes); return
    }
    if (path === '/storage/v1/upload/resumable' && req.method === 'POST') {
      const meta = Object.fromEntries(String(req.headers['upload-metadata']).split(',').map(pair => {
        const [key, value] = pair.trim().split(' '); return [key, Buffer.from(value || '', 'base64').toString()]
      }))
      const id = randomUUID(), bytes = await body(req)
      const file = join(directory, id + '.pdf')
      await writeFile(file, bytes)
      const upload = { key: meta.objectName, file, offset: bytes.length, length: Number(req.headers['upload-length']) }
      uploads.set(id, upload)
      if (upload.offset === upload.length) objects.set(upload.key, file)
      res.writeHead(201, { Location: origin + '/__mock/storage/v1/upload/resumable/' + id, 'Tus-Resumable': '1.0.0', 'Upload-Offset': bytes.length }); res.end(); return
    }
    if (path.startsWith('/storage/v1/upload/resumable/')) {
      const upload = uploads.get(path.split('/').at(-1))
      if (!upload) return json(res, { error: 'Missing upload' }, 404)
      if (req.method === 'PATCH') {
        if (interruptNextPatch) {
          interruptNextPatch = false
          await body(req)
          console.log('Simulated upload interruption at byte ' + upload.offset)
          res.writeHead(503, { 'Tus-Resumable': '1.0.0' }); res.end(); return
        }
        const bytes = await body(req), previous = await readFile(upload.file)
        await writeFile(upload.file, Buffer.concat([previous, bytes])); upload.offset += bytes.length
        if (upload.offset === upload.length) {
          objects.set(upload.key, upload.file)
          console.log('Resumed upload completed at byte ' + upload.offset)
        }
      }
      res.writeHead(req.method === 'HEAD' ? 200 : 204, { 'Tus-Resumable': '1.0.0', 'Upload-Offset': upload.offset, 'Upload-Length': upload.length }); res.end(); return
    }
    return json(res, { error: 'Unsupported test route' }, 404)
  } catch (error) { return json(res, { error: String(error) }, 500) }
}
const vite = await createServer({
  server: { host: '127.0.0.1', port, strictPort: true },
  plugins: [{
    name: 'local-integration-fixture',
    configureServer(server) { server.middlewares.use((req, res, next) => { void middleware(req, res, next) }) },
    transformIndexHtml() {
      return [
        { tag: 'script', children: 'localStorage.setItem("sb-127-auth-token", ' + JSON.stringify(JSON.stringify(session)) + ')', injectTo: 'head-prepend' },
        { tag: 'script', children: `document.addEventListener('DOMContentLoaded', () => {
          const button = document.createElement('button');
          button.textContent = 'Load local test PDF';
          button.style.cssText = 'position:fixed;bottom:8px;left:8px;z-index:100;background:#fff;border:1px solid #333;padding:8px';
          button.onclick = async () => {
            const input = document.querySelector('input[type=file][multiple]');
            if (!input) return;
            const blob = await (await fetch('/__fixture.pdf')).blob();
            const data = new DataTransfer();
            data.items.add(new File([blob], 'reader-test.pdf', { type: 'application/pdf' }));
            input.files = data.files; input.dispatchEvent(new Event('change', { bubbles: true }));
          };
          document.body.appendChild(button);
          const large = document.createElement('button');
          large.textContent = 'Load large PDF with interruption';
          large.style.cssText = 'position:fixed;bottom:8px;right:8px;z-index:100;background:#fff;border:1px solid #333;padding:8px';
          large.onclick = async () => {
            const input = document.querySelector('input[type=file][multiple]');
            if (!input) return;
            await fetch('/__interrupt-next-upload', { method: 'POST' });
            const blob = await (await fetch('/__fixture-large.pdf')).blob();
            const data = new DataTransfer();
            data.items.add(new File([blob], 'large-reader-test.pdf', { type: 'application/pdf' }));
            input.files = data.files; input.dispatchEvent(new Event('change', { bubbles: true }));
          };
          document.body.appendChild(large);
        });`, injectTo: 'body' }
      ]
    }
  }]
})
await vite.listen()
console.log('Local integration preview at ' + origin + ' · isolated data: ' + directory)
async function stop() {
  await vite.close()
  await rm(directory, { recursive: true, force: true })
  process.exit(0)
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)

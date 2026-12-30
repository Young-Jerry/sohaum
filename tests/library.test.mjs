import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import ts from 'typescript'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { fixturePdf } from './support/pdf-fixture.mjs'

async function loadTypeScript(path) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  let js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  for (const name of ['@noble/hashes/sha2.js', '@noble/hashes/utils.js']) {
    js = js.replaceAll("'" + name + "'", "'" + import.meta.resolve(name) + "'")
  }
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
}
const { clampPage, escapeLike, titleFromFilename } = await loadTypeScript('../src/library/types.ts')
const { hashFile, resumableEndpoint } = await loadTypeScript('../src/library/upload-utils.ts')

test('library input and page helpers', () => {
  assert.equal(clampPage(20, 5), 5)
  assert.equal(clampPage(NaN, 5), 1)
  assert.equal(clampPage(-2, 5), 1)
  assert.equal(titleFromFilename('notes_on.pdf'), 'notes on')
  assert.equal(titleFromFilename('aXpdf'), 'aXpdf')
  assert.equal(escapeLike('a_%'), 'a\\_\\%')
})
test('streamed PDF hashes and storage endpoints', async () => {
  const pdf = fixturePdf()
  assert.equal(await hashFile(new Blob([pdf])), createHash('sha256').update(pdf).digest('hex'))
  assert.equal(resumableEndpoint('https://abc123.supabase.co/'), 'https://abc123.storage.supabase.co/storage/v1/upload/resumable')
  assert.equal(resumableEndpoint('http://127.0.0.1:54321'), 'http://127.0.0.1:54321/storage/v1/upload/resumable')
})
test('PDF.js reads the original document metadata and individual pages', async () => {
  const task = getDocument({ data: new Uint8Array(fixturePdf()), useSystemFonts: true })
  try {
    const pdf = await task.promise
    assert.equal(pdf.numPages, 2)
    const metadata = await pdf.getMetadata()
    assert.equal(metadata.info.Title, 'Reader test')
    assert.equal(metadata.info.Author, 'Local fixture')
    const page = await pdf.getPage(2)
    const text = await page.getTextContent()
    assert.match(text.items.map(item => item.str || '').join(' '), /Second test page/)
  } finally { await task.destroy() }
})

import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { titleFromFilename } from './types'
GlobalWorkerOptions.workerSrc = workerUrl
export function openPdf(url: string) {
  const resources = new URL('pdfjs/', new URL(import.meta.env.BASE_URL, window.location.href)).href
  return getDocument({
    url, disableAutoFetch: true, disableStream: true,
    cMapUrl: resources + 'cmaps/', standardFontDataUrl: resources + 'standard_fonts/',
    wasmUrl: resources + 'wasm/', iccUrl: resources + 'iccs/'
  })
}
export async function inspectPdf(file: File) {
  const url = URL.createObjectURL(file)
  const task = openPdf(url)
  try {
    const pdf = await task.promise
    let info: Record<string, unknown> = {}
    try { info = (await pdf.getMetadata()).info as Record<string, unknown> } catch { /* Metadata is optional. */ }
    const clean = (v: unknown) => typeof v === 'string' ? v.trim().slice(0, 500) : ''
    return { title: clean(info.Title) || titleFromFilename(file.name), author: clean(info.Author), page_count: pdf.numPages }
  } finally { await task.destroy(); URL.revokeObjectURL(url) }
}
export type TextBlock = { text: string; heading: boolean }
export async function pageText(pdf: PDFDocumentProxy, pageNumber: number): Promise<TextBlock[]> {
  const page = await pdf.getPage(pageNumber)
  const content = await page.getTextContent()
  const items = content.items.filter(item => 'str' in item)
  if (!items.length) return []
  const sizes = items.map(item => Math.abs(item.transform[3])).filter(n => n > 0).sort((a,b) => a-b)
  const median = sizes[Math.floor(sizes.length / 2)] || 12
  const blocks: TextBlock[] = []
  let line = '', lastY: number | null = null, lastSize = median
  const flush = () => {
    const text = line.trim()
    if (text) blocks.push({ text, heading: lastSize > median * 1.25 && text.length < 160 })
    line = ''
  }
  for (const item of items) {
    const y = item.transform[5], size = Math.abs(item.transform[3]) || median
    if (lastY !== null && Math.abs(y - lastY) > Math.max(lastSize, size) * 1.7) flush()
    if (line && !/\s$/.test(line) && !/^\s/.test(item.str)) line += ' '
    line += item.str
    lastY = y; lastSize = size
    if (size > median * 1.25 && item.hasEOL) flush()
  }
  flush()
  return blocks
}

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ArrowLeft, Bookmark as BookmarkIcon, Maximize, Minus, Plus, Search, X } from 'lucide-react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useAuth } from '../contexts'
import { message } from '../lib'
import { WorkspaceGate } from './Gate'
import * as api from './api'
import { openPdf, pageText, type TextBlock } from './pdf'
import { clampPage, type Bookmark, type Document as LibraryDocument, type Note } from './types'
import { pendingProgress, rememberProgress, syncAllProgress, syncProgress } from './progress'
import { NoteEditor } from './Notes'

type Zoom = 'width' | 'page' | number
type Hit = { page: number; snippet: string }
export function ReaderPage() {
  return <WorkspaceGate next="library"><Reader/></WorkspaceGate>
}
function Reader() {
  const { id = '' } = useParams()
  const location = useLocation()
  const requestedPage = useRef<number | null>(Number(new URLSearchParams(location.search).get('page')) || null)
  const { session } = useAuth()
  const owner = session!.user.id
  const [doc, setDoc] = useState<LibraryDocument | null>(null)
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [page, setPage] = useState(1); const [pageInput, setPageInput] = useState('1')
  const [zoom, setZoom] = useState<Zoom>('width'); const [mode, setMode] = useState<'pdf' | 'text'>('pdf')
  const [theme, setTheme] = useState<'light' | 'dark'>('light'); const [font, setFont] = useState(19); const [spacing, setSpacing] = useState(1.7)
  const [panel, setPanel] = useState<'search' | 'notes' | 'bookmarks' | null>(null)
  const [error, setError] = useState(''); const [saveState, setSaveState] = useState('')
  const [version, setVersion] = useState(0); const [marks, setMarks] = useState<Bookmark[]>([])
  const [notes, setNotes] = useState<Note[]>([]); const [noteMore, setNoteMore] = useState(false)
  const [quote, setQuote] = useState(''); const [query, setQuery] = useState('')
  const [hits, setHits] = useState<Hit[]>([]); const [searching, setSearching] = useState(false)
  const [searched, setSearched] = useState(false)
  const searchVersion = useRef(0); const root = useRef<HTMLElement>(null); const textArea = useRef<HTMLDivElement>(null)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => { if (doc) document.title = doc.title + ' — SOHAUM' }, [doc])
  useEffect(() => {
    let active = true
    let task: ReturnType<typeof openPdf> | undefined
    setLoaded(false); setPdf(null); setDoc(null); setError('')
    void (async () => {
      try {
        const [document, progress] = await Promise.all([api.getDocument(id), api.getProgress(id)])
        const url = await api.signedDocumentUrl(document)
        if (!active) return
        task = openPdf(url)
        const loadedPdf = await task.promise
        if (!active) return
        const pending = pendingProgress(owner, id)
        const start = pending && (!progress || pending.openedAt > progress.last_opened_at) ? pending.page : progress?.page || 1
        const initial = clampPage(requestedPage.current ?? start, loadedPdf.numPages)
        requestedPage.current = null
        setDoc(document); setPage(initial); setPageInput(String(initial)); setPdf(loadedPdf); setLoaded(true)
      } catch (e) { if (active) setError('Could not open the PDF. ' + message(e)) }
    })()
    // Signed URLs expire. Reopen the document periodically with a fresh URL.
    const renew = setInterval(() => setVersion(v => v + 1), 45 * 60 * 1000)
    return () => { active = false; searchVersion.current++; clearInterval(renew); if (task) void task.destroy() }
  }, [id, owner, version])
  useEffect(() => {
    const online = () => { void syncAllProgress(owner) }
    online(); window.addEventListener('online', online)
    return () => window.removeEventListener('online', online)
  }, [owner])
  useEffect(() => {
    if (!loaded || !pdf) return
    rememberProgress(owner, id, page, pdf.numPages); setSaveState('Saving…')
    let active = true
    const timer = setTimeout(() => {
      void syncProgress(owner, id).then(() => { if (active) setSaveState('Saved') })
        .catch(() => { if (active) setSaveState('Saved on this device · sync pending') })
    }, 450)
    return () => { active = false; clearTimeout(timer) }
  }, [loaded, pdf, owner, id, page])
  useEffect(() => () => { void syncProgress(owner, id).catch(() => {}) }, [owner, id])
  const go = useCallback((n: number) => {
    const next = clampPage(n, pdf?.numPages || 1)
    setPage(next); setPageInput(String(next)); setQuote('')
  }, [pdf])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (['INPUT','TEXTAREA','SELECT','BUTTON'].includes((e.target as HTMLElement)?.tagName)) return
      if (e.key === 'ArrowRight') { e.preventDefault(); go(page + 1) }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(page - 1) }
    }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  }, [page, go])
  useEffect(() => {
    if (!loaded) return
    let active = true
    void Promise.all([api.bookmarks(id), api.listNotes(id)]).then(([b,n]) => {
      if (active) { setMarks(b); setNotes(n); setNoteMore(n.length === 50) }
    }).catch(e => { if (active) setError(message(e)) })
    return () => { active = false }
  }, [id, loaded])
  async function toggleBookmark() {
    const found = marks.find(b => b.page === page)
    try {
      if (found) { await api.removeBookmark(found.id); setMarks(old => old.filter(b => b.id !== found.id)) }
      else { await api.addBookmark(id, page); setMarks(await api.bookmarks(id)) }
    } catch (e) { setError(message(e)) }
  }
  async function toggleCompleted() {
    if (!doc) return
    try { setDoc(await api.setReadingStatus(id, doc.reading_status === 'completed' ? 'reading' : 'completed')) }
    catch (e) { setError(message(e)) }
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (root.current?.requestFullscreen) await root.current.requestFullscreen()
      else setError('Full-screen reading is unavailable in this browser.')
    } catch (e) { setError(message(e)) }
  }
  async function search(e: FormEvent) {
    e.preventDefault()
    if (!pdf || !query.trim()) return
    const token = ++searchVersion.current
    setSearching(true); setSearched(false); setHits([])
    const term = query.trim().toLocaleLowerCase()
    const results: Hit[] = []
    try {
      for (let p = 1; p <= pdf.numPages; p++) {
        if (token !== searchVersion.current) return
        const text = (await pageText(pdf, p)).map(b => b.text).join(' ')
        const at = text.toLocaleLowerCase().indexOf(term)
        if (at >= 0) results.push({ page: p, snippet: text.slice(Math.max(0, at - 45), at + term.length + 80) })
        if (p % 10 === 0) setHits([...results])
      }
      if (token === searchVersion.current) { setHits(results); setSearched(true) }
    } catch (e) { if (token === searchVersion.current) setError(message(e)) }
    finally { if (token === searchVersion.current) setSearching(false) }
  }
  function captureQuote() {
    const selection = window.getSelection()
    if (selection && textArea.current?.contains(selection.anchorNode) && textArea.current.contains(selection.focusNode)) {
      const text = selection.toString().trim()
      if (text) { setQuote(text); setPanel('notes') }
    }
  }
  async function moreNotes() {
    try { const next = await api.listNotes(id, Math.floor(notes.length / 50) + 1); setNotes(old => [...old, ...next]); setNoteMore(next.length === 50) }
    catch (e) { setError(message(e)) }
  }
  return <main className={'reader ' + (theme === 'dark' ? 'reader-dark' : '')} ref={root}>
    <div className="reader-top"><Link className="plain-button" to="/library"><ArrowLeft size={16}/> Library</Link>
      <h1>{doc?.title || 'Document'}</h1><button className="plain-button" onClick={() => void fullscreen()} aria-label="Toggle full screen"><Maximize size={17}/></button></div>
    {error && <div className="error-banner" role="alert">{error} <button onClick={() => { setError(''); if (!loaded) setVersion(v => v+1) }}>{loaded ? 'Dismiss' : 'Retry'}</button></div>}
    {!loaded && !error && <p className="reader-loading" role="status">Opening document…</p>}
    {pdf && loaded && <>
      <div className="reader-toolbar">
        <div className="reader-control"><button disabled={page <= 1} onClick={() => go(page-1)}>Previous</button>
          <form onSubmit={e => { e.preventDefault(); go(Number(pageInput)) }}><input aria-label="Page number" type="number" min="1" max={pdf.numPages} value={pageInput}
            onChange={e => setPageInput(e.target.value)} onBlur={() => go(Number(pageInput))}/><span> / {pdf.numPages}</span></form>
          <button disabled={page >= pdf.numPages} onClick={() => go(page+1)}>Next</button></div>
        <div className="reader-control"><select aria-label="Reading mode" value={mode} onChange={e => setMode(e.target.value as 'pdf' | 'text')}>
          <option value="pdf">PDF</option><option value="text">Text mode</option></select>
          {mode === 'pdf' ? <><button aria-label="Zoom out" onClick={() => setZoom(z => Math.max(.5, (typeof z === 'number' ? z : 1) - .25))}><Minus size={15}/></button>
            <select aria-label="Zoom" value={typeof zoom === 'number' ? String(zoom) : zoom} onChange={e => setZoom(e.target.value === 'width' || e.target.value === 'page' ? e.target.value : Number(e.target.value))}>
              <option value="width">Fit width</option><option value="page">Fit page</option>
              {Array.from(new Set([.5,.75,1,1.25,1.5,2,3, ...(typeof zoom === 'number' ? [zoom] : [])])).sort((a,b) => a-b).map(z => <option key={z} value={z}>{Math.round(z*100)}%</option>)}</select>
            <button aria-label="Zoom in" onClick={() => setZoom(z => Math.min(3, (typeof z === 'number' ? z : 1) + .25))}><Plus size={15}/></button></> :
            <><label>Size <input type="range" min="14" max="32" value={font} onChange={e => setFont(Number(e.target.value))}/></label>
            <label>Spacing <input type="range" min="1.3" max="2.4" step=".1" value={spacing} onChange={e => setSpacing(Number(e.target.value))}/></label></>}
          <select aria-label="Reading theme" value={theme} onChange={e => setTheme(e.target.value as 'light' | 'dark')}><option value="light">Light</option><option value="dark">Dark</option></select></div>
        <div className="reader-control"><button onClick={() => setPanel(panel === 'search' ? null : 'search')}><Search size={16}/> Search</button>
          <button onClick={() => void toggleBookmark()} aria-pressed={marks.some(b => b.page === page)}><BookmarkIcon size={16}/> {marks.some(b => b.page === page) ? 'Bookmarked' : 'Bookmark'}</button>
          <button onClick={() => setPanel(panel === 'bookmarks' ? null : 'bookmarks')}>Bookmarks</button>
          <button onClick={() => setPanel(panel === 'notes' ? null : 'notes')}>Notes</button>
          <button onClick={() => void toggleCompleted()}>{doc?.reading_status === 'completed' ? 'Resume reading' : 'Mark completed'}</button></div>
      </div>
      <div className="reader-body">
        {mode === 'pdf' ? <PdfCanvas pdf={pdf} page={page} zoom={zoom}/> :
          <div className="text-reader" ref={textArea} style={{ fontSize: font, lineHeight: spacing }} onMouseUp={captureQuote}>
            <Reflow pdf={pdf} page={page}/><div className="original-page">Original PDF page {page}</div>
            <button className="plain-button" onClick={captureQuote}>Save selected text as quote</button></div>}
        {panel && <aside className="reader-panel"><div className="panel-title"><h2>{panel === 'search' ? 'Search document' : panel === 'notes' ? 'Notes' : 'Bookmarks'}</h2>
          <button className="plain-button" aria-label="Close panel" onClick={() => { setPanel(null); searchVersion.current++; setSearching(false) }}><X size={17}/></button></div>
          {panel === 'search' && <><form className="form-stack" onSubmit={search}><label>Find text<input type="search" value={query} onChange={e => setQuery(e.target.value)} required/></label>
            <button className="button" disabled={searching}>Search</button></form>
            {searching && <p role="status">Searching pages…</p>}{searched && !hits.length && <p>No matches found. Scanned pages may have no text.</p>}
            {hits.map(h => <button className="panel-item" key={h.page} onClick={() => go(h.page)}><strong>Page {h.page}</strong><span>{h.snippet}</span></button>)}</>}
          {panel === 'bookmarks' && <>{!marks.length && <p>No bookmarks yet.</p>}{marks.map(b => <div className="collection-row" key={b.id}>
            <button className="plain-button" onClick={() => go(b.page)}>Page {b.page}</button><button className="plain-button" onClick={() => void api.removeBookmark(b.id).then(() => setMarks(old => old.filter(m => m.id !== b.id))).catch(e => setError(message(e)))}>Remove</button></div>)}</>}
          {panel === 'notes' && <><NoteEditor documentId={id} page={page} initialQuote={quote} onSaved={n => { setNotes(old => [n,...old]); setQuote('') }}/>
            {notes.map(n => <div className="panel-item" key={n.id}><strong>{n.title || n.kind} · page {n.page || '—'}</strong><p>{n.body}</p>
              {n.page && <button className="plain-button" onClick={() => go(n.page!)}>Go to page</button>}</div>)}
            {noteMore && <button className="plain-button" onClick={() => void moreNotes()}>More notes</button>}</>}
        </aside>}
      </div>
      <div className="reader-status" role="status">{saveState}</div>
    </>}
  </main>
}
function PdfCanvas({ pdf, page, zoom }: { pdf: PDFDocumentProxy; page: number; zoom: Zoom }) {
  const box = useRef<HTMLDivElement>(null); const canvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 }); const [error, setError] = useState('')
  const [rendering, setRendering] = useState(false)
  useEffect(() => {
    if (!box.current) return
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(box.current); return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!size.width || !size.height || !canvas.current) return
    let active = true
    let task: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | undefined
    setError(''); setRendering(true)
    void (async () => {
      try {
        const p = await pdf.getPage(page)
        if (!active || !canvas.current) return
        const base = p.getViewport({ scale: 1 })
        const scale = typeof zoom === 'number' ? zoom : zoom === 'width' ? (size.width - 32) / base.width
          : Math.min((size.width - 32) / base.width, (size.height - 32) / base.height)
        const viewport = p.getViewport({ scale: Math.max(.1, scale) })
        const el = canvas.current, buffer = document.createElement('canvas'), ctx = buffer.getContext('2d')
        if (!ctx) throw new Error('Canvas is unavailable.')
        const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(16000000 / (viewport.width * viewport.height)))
        buffer.width = Math.floor(viewport.width * ratio); buffer.height = Math.floor(viewport.height * ratio)
        task = p.render({ canvas: buffer, canvasContext: ctx, viewport, transform: [ratio,0,0,ratio,0,0] })
        await task.promise
        if (active) {
          el.width = buffer.width; el.height = buffer.height
          el.style.width = viewport.width + 'px'; el.style.height = viewport.height + 'px'
          el.getContext('2d')?.drawImage(buffer, 0, 0)
          setRendering(false)
        }
      } catch (e) { if (active) { setError(message(e)); setRendering(false) } }
    })()
    return () => { active = false; task?.cancel() }
  }, [pdf, page, zoom, size])
  return <div className="canvas-scroll" ref={box}>{rendering && <span className="render-status">Rendering…</span>}
    {error && <p role="alert">{error}</p>}<canvas ref={canvas} aria-label={'PDF page ' + page}/></div>
}
function Reflow({ pdf, page }: { pdf: PDFDocumentProxy; page: number }) {
  const [blocks, setBlocks] = useState<TextBlock[] | null>(null); const [error, setError] = useState('')
  useEffect(() => {
    let active = true; setBlocks(null); setError('')
    void pageText(pdf, page).then(b => { if (active) setBlocks(b) }).catch(e => { if (active) setError(message(e)) })
    return () => { active = false }
  }, [pdf, page])
  if (error) return <p role="alert">{error}</p>
  if (!blocks) return <p>Extracting text…</p>
  if (!blocks.length) return <p>No selectable text on this page. Use PDF mode for scanned pages.</p>
  return <>{blocks.map((b,i) => b.heading ? <h2 key={i}>{b.text}</h2> : <p key={i}>{b.text}</p>)}</>
}

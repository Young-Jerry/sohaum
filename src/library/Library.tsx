import { useCallback, useEffect, useState, type DragEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, FileText, Grid2X2, List, Pencil, Plus, Trash2, Upload, X } from 'lucide-react'
import { message } from '../lib'
import { WorkspaceGate } from './Gate'
import * as api from './api'
import { libraryCategories, pageSize, type Collection, type Document, type DocumentEdit, type LibraryFilter, type LibrarySort } from './types'

const filters: [LibraryFilter, string][] = [['all','All books'],['added','Recently added'],['opened','Recently read'],['reading','Currently reading'],['completed','Completed']]
type QueueItem = { id: string; file: File; state: 'queued' | 'working' | 'done' | 'failed'; stage: string; progress: number; error?: string }
export function LibraryPage() {
  return <WorkspaceGate next="library"><Library/></WorkspaceGate>
}
function Library() {
  const [query, setQuery] = useState(''); const [category, setCategory] = useState('')
  const [collection, setCollection] = useState(''); const [filter, setFilter] = useState<LibraryFilter>('all')
  const [sort, setSort] = useState<LibrarySort>('title'); const [page, setPage] = useState(1)
  const [view, setView] = useState<'list' | 'grid'>('list')
  const [rows, setRows] = useState<Document[]>([]); const [count, setCount] = useState(0)
  const [collections, setCollections] = useState<Collection[]>([]); const [categories, setCategories] = useState<string[]>([])
  const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [notice, setNotice] = useState('')
  const [uploadOpen, setUploadOpen] = useState(false); const [manageCollections, setManageCollections] = useState(false)
  const [editing, setEditing] = useState<Document | null>(null); const [revision, setRevision] = useState(0)
  const reload = useCallback(() => setRevision(v => v + 1), [])
  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      setLoading(true); setError('')
      void api.listDocuments({ query, category, collection, filter, sort, page }).then(result => {
        if (active) { setRows(result.rows); setCount(result.count) }
      }).catch(e => { if (active) setError(message(e)) }).finally(() => { if (active) setLoading(false) })
    }, query ? 250 : 0)
    return () => { active = false; clearTimeout(timer) }
  }, [query, category, collection, filter, sort, page, revision])
  useEffect(() => {
    let active = true
    void Promise.all([api.collections(), api.categoryList()]).then(([c, cats]) => {
      if (active) { setCollections(c); setCategories(cats) }
    }).catch(e => { if (active) setError(message(e)) })
    return () => { active = false }
  }, [revision])
  function changed(text: string) { setNotice(text); reload() }
  async function remove(doc: Document) {
    if (!window.confirm('Delete this PDF and its progress, bookmarks and linked notes? This cannot be undone.')) return
    try { await api.deleteDocument(doc); setEditing(null); if (rows.length === 1 && page > 1) setPage(page - 1); changed('Document deleted.') }
    catch (e) { setError(message(e)); reload() }
  }
  const reset = () => setPage(1)
  return <main className="workspace library-page">
    <div className="workspace-heading"><div><h1>Library</h1><p>Private documents and reading progress.</p></div>
      <button className="button" onClick={() => setUploadOpen(!uploadOpen)} aria-expanded={uploadOpen}><Plus size={16}/> Add PDFs</button></div>
    {uploadOpen && <UploadPanel onUploaded={() => changed('Document added to your library.')}/>}
    {notice && <div className="notice" role="status">{notice}<button className="plain-button" onClick={() => setNotice('')} aria-label="Dismiss notification"><X size={15}/></button></div>}
    {error && <div className="error-banner" role="alert">{error} <button onClick={reload}>Retry</button></div>}
    <nav className="filter-tabs" aria-label="Library views">{filters.map(([id,label]) =>
      <button key={id} className={filter === id ? 'active' : ''} aria-pressed={filter === id} onClick={() => { setFilter(id); reset() }}>{label}</button>)}</nav>
    <div className="library-toolbar">
      <input type="search" aria-label="Search title or author" placeholder="Search title or author" value={query} onChange={e => { setQuery(e.target.value); reset() }}/>
      <select aria-label="Category" value={category} onChange={e => { setCategory(e.target.value); reset() }}><option value="">All categories</option>
        {categories.map(c => <option key={c}>{c}</option>)}</select>
      <select aria-label="Collection" value={collection} onChange={e => { setCollection(e.target.value); reset() }}><option value="">All collections</option>
        {collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <select aria-label="Sort documents" value={sort} onChange={e => { setSort(e.target.value as LibrarySort); setFilter('all'); reset() }}>
        <option value="title">Title</option><option value="author">Author</option><option value="created_at">Date added</option><option value="last_opened_at">Last opened</option></select>
      <div className="view-switch"><button aria-label="List view" aria-pressed={view === 'list'} onClick={() => setView('list')}><List size={16}/></button>
        <button aria-label="Grid view" aria-pressed={view === 'grid'} onClick={() => setView('grid')}><Grid2X2 size={16}/></button></div>
    </div>
    <button className="plain-button collection-toggle" onClick={() => setManageCollections(!manageCollections)} aria-expanded={manageCollections}>Manage collections</button>
    {manageCollections && <CollectionManager items={collections} onChange={() => { setCollection(''); reset(); changed('Collections updated.') }}/>}
    {editing && <DocumentEditor doc={editing} collections={collections} onClose={() => setEditing(null)}
      onSaved={() => { setEditing(null); changed('Document updated.') }} onDelete={() => void remove(editing)}/>}
    <div className="list-heading"><span>{loading ? 'Loading…' : count + (count === 1 ? ' document' : ' documents')}</span></div>
    {!loading && !rows.length && !error && <div className="quiet-empty"><BookOpen size={20}/><p>{query || category || collection || filter !== 'all' ? 'No documents match this view.' : 'Your library is empty. Add a PDF to get started.'}</p></div>}
    <div className={view === 'grid' ? 'document-grid' : 'document-list'}>{rows.map(doc => <article className="document-row" key={doc.id}>
      <FileText size={19} className="document-icon"/><div className="document-info"><Link className="document-title" to={'/library/' + doc.id}>{doc.title}</Link>
        <p>{doc.author || 'Author not specified'}{doc.publication_year ? ' · ' + doc.publication_year : ''}</p>
        <small>{doc.category} · {doc.page_count} pages · {doc.reading_status}</small></div>
      <button className="plain-button edit-document" onClick={() => setEditing(doc)} aria-label={'Edit ' + doc.title}><Pencil size={16}/></button>
    </article>)}</div>
    {count > pageSize && <div className="pagination"><button className="button secondary" disabled={page <= 1} onClick={() => setPage(page-1)}>Previous</button>
      <span>Page {page} of {Math.ceil(count / pageSize)}</span><button className="button secondary" disabled={page * pageSize >= count} onClick={() => setPage(page+1)}>Next</button></div>}
  </main>
}
function UploadPanel({ onUploaded }: { onUploaded: () => void }) {
  const [items, setItems] = useState<QueueItem[]>([]); const [busy, setBusy] = useState(false); const [dragging, setDragging] = useState(false)
  function add(files: FileList | File[]) {
    const incoming = Array.from(files).map(file => ({ id: crypto.randomUUID(), file, state: 'queued' as const, stage: 'Waiting', progress: 0 }))
    setItems(old => [...old, ...incoming])
  }
  function change(id: string, patch: Partial<QueueItem>) { setItems(old => old.map(item => item.id === id ? { ...item, ...patch } : item)) }
  async function run(queue: QueueItem[]) {
    if (busy || !queue.length) return
    setBusy(true)
    const { uploadPdf } = await import('./upload')
    let index = 0
    async function worker() {
      for (;;) {
        const item = queue[index++]
        if (!item) return
        change(item.id, { state: 'working', stage: 'Preparing', progress: 0, error: undefined })
        try {
          await uploadPdf(item.file, n => change(item.id, { progress: n }), stage => change(item.id, { stage }))
          change(item.id, { state: 'done', stage: 'Uploaded', progress: 100 }); onUploaded()
        } catch (e) { change(item.id, { state: 'failed', stage: 'Failed', error: message(e) }) }
      }
    }
    try { await Promise.all([worker(), worker()]) } finally { setBusy(false) }
  }
  function drop(e: DragEvent) { e.preventDefault(); setDragging(false); add(e.dataTransfer.files) }
  return <section className="upload-panel" aria-label="Upload PDFs">
    <label className={'drop-zone' + (dragging ? ' dragging' : '')} onDragOver={e => { e.preventDefault(); setDragging(true) }}
      onDragLeave={() => setDragging(false)} onDrop={drop}><Upload size={20}/><span>Drop PDFs here or choose files</span>
      <input type="file" accept=".pdf,application/pdf" multiple onChange={e => { if (e.target.files) add(e.target.files); e.target.value = '' }}/></label>
    {items.map(item => <div className="upload-row" key={item.id}><div><strong>{item.file.name}</strong><small>{item.stage}{item.error ? ' · ' + item.error : ''}</small>
      {item.state === 'working' && <progress max={100} value={item.progress}/>}</div>
      {item.state === 'failed' && <button className="button secondary" disabled={busy} onClick={() => void run([item])}>Retry</button>}
      {item.state !== 'working' && <button className="plain-button" aria-label={'Remove ' + item.file.name} onClick={() => setItems(old => old.filter(i => i.id !== item.id))}><X size={15}/></button>}</div>)}
    <div className="row-actions"><button className="button" disabled={busy || !items.some(i => i.state === 'queued')}
      onClick={() => void run(items.filter(i => i.state === 'queued'))}>Upload queued</button>
      <button className="plain-button" disabled={busy} onClick={() => setItems(old => old.filter(i => i.state !== 'done'))}>Clear completed</button></div>
  </section>
}
function CollectionManager({ items, onChange }: { items: Collection[]; onChange: () => void }) {
  const [name, setName] = useState(''); const [editing, setEditing] = useState<string | undefined>()
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    try { await api.saveCollection(name.trim(), editing); setName(''); setEditing(undefined); onChange() }
    catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  async function remove(id: string) {
    if (!window.confirm('Delete this collection? Its documents will be kept.')) return
    try { await api.deleteCollection(id); onChange() } catch (e) { setError(message(e)) }
  }
  return <section className="inline-panel"><form className="row-actions" onSubmit={save}>
    <input aria-label="Collection name" placeholder="Collection name" required maxLength={100} value={name} onChange={e => setName(e.target.value)}/>
    <button className="button" disabled={busy || !name.trim()}>{editing ? 'Save' : 'Create'}</button>
    {editing && <button type="button" className="plain-button" onClick={() => { setEditing(undefined); setName('') }}>Cancel</button>}</form>
    {error && <p role="alert" className="form-error">{error}</p>}
    {items.map(c => <div className="collection-row" key={c.id}><span>{c.name}</span><div className="row-actions">
      <button className="plain-button" aria-label={'Rename ' + c.name} onClick={() => { setEditing(c.id); setName(c.name) }}><Pencil size={15}/></button>
      <button className="plain-button" aria-label={'Delete ' + c.name} onClick={() => void remove(c.id)}><Trash2 size={15}/></button></div></div>)}
  </section>
}
function DocumentEditor({ doc, collections, onClose, onSaved, onDelete }: { doc: Document; collections: Collection[]; onClose: () => void; onSaved: () => void; onDelete: () => void }) {
  const [values, setValues] = useState<DocumentEdit>({ title: doc.title, author: doc.author, publication_year: doc.publication_year, category: doc.category, reading_status: doc.reading_status })
  const [selected, setSelected] = useState<string[]>([]); const [initial, setInitial] = useState<string[] | null>(null)
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  useEffect(() => { let active = true; void api.documentCollections(doc.id).then(ids => { if (active) { setSelected(ids); setInitial(ids) } })
    .catch(e => { if (active) setError(message(e)) }); return () => { active = false } }, [doc.id])
  async function save(e: FormEvent) {
    e.preventDefault(); if (!initial) return
    setBusy(true); setError('')
    try {
      await api.updateDocument(doc.id, values)
      for (const id of selected.filter(id => !initial.includes(id))) await api.setDocumentCollection(doc.id, id, true)
      for (const id of initial.filter(id => !selected.includes(id))) await api.setDocumentCollection(doc.id, id, false)
      onSaved()
    } catch (e) { setError(message(e)); const ids = await api.documentCollections(doc.id).catch(() => null); if (ids) setInitial(ids) }
    finally { setBusy(false) }
  }
  return <section className="inline-panel"><div className="panel-title"><h2>Edit document</h2><button className="plain-button" onClick={onClose} aria-label="Close editor"><X size={17}/></button></div>
    <form className="form-stack" onSubmit={save}>
      <label>Title<input required maxLength={500} value={values.title} onChange={e => setValues({ ...values, title: e.target.value })}/></label>
      <label>Author<input maxLength={500} value={values.author} onChange={e => setValues({ ...values, author: e.target.value })}/></label>
      <label>Publication year<input type="number" min="1" max="9999" value={values.publication_year ?? ''} onChange={e => setValues({ ...values, publication_year: e.target.value ? Number(e.target.value) : null })}/></label>
      <label>Category<input required maxLength={100} list="library-category-options" value={values.category} onChange={e => setValues({ ...values, category: e.target.value })}/>
        <datalist id="library-category-options">{libraryCategories.map(c => <option key={c} value={c}/>)}</datalist></label>
      <label>Reading status<select value={values.reading_status} onChange={e => setValues({ ...values, reading_status: e.target.value as DocumentEdit['reading_status'] })}>
        <option value="planned">Planned</option><option value="reading">Currently reading</option><option value="completed">Completed</option></select></label>
      {!!collections.length && <fieldset><legend>Collections</legend>{collections.map(c => <label className="check-label" key={c.id}><input type="checkbox" checked={selected.includes(c.id)}
        onChange={e => setSelected(old => e.target.checked ? [...old,c.id] : old.filter(id => id !== c.id))}/>{c.name}</label>)}</fieldset>}
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="row-actions"><button className="button" disabled={busy || !initial}>Save</button><button type="button" className="plain-button danger" onClick={onDelete}><Trash2 size={15}/> Delete</button></div>
    </form></section>
}

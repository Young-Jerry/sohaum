import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, Trash2, X } from 'lucide-react'
import { message } from '../lib'
import { WorkspaceGate } from './Gate'
import * as api from './api'
import type { Note } from './types'

export function NoteEditor({ documentId = null, page = null, initialQuote = '', existing, onSaved, onCancel }: {
  documentId?: string | null; page?: number | null; initialQuote?: string; existing?: Note
  onSaved: (note: Note) => void; onCancel?: () => void
}) {
  const [title, setTitle] = useState(existing?.title || '')
  const [body, setBody] = useState(existing?.body || initialQuote)
  const [kind, setKind] = useState<'note' | 'quote'>(existing?.kind || (initialQuote ? 'quote' : 'note'))
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  useEffect(() => { if (initialQuote) { setBody(initialQuote); setKind('quote') } }, [initialQuote])
  async function save(e: FormEvent) {
    e.preventDefault(); if (!body.trim()) return
    setBusy(true); setError('')
    try {
      const note = await api.saveNote({ document_id: existing?.document_id ?? documentId, page: existing?.page ?? page,
        kind, title: title.trim(), body: body.trim() }, existing?.id)
      setTitle(''); setBody(''); setKind('note'); onSaved(note)
    } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  return <form className="form-stack note-editor" onSubmit={save}>
    <label>Type<select value={kind} onChange={e => setKind(e.target.value as 'note' | 'quote')}><option value="note">Note</option><option value="quote">Quotation</option></select></label>
    <label>Title<input value={title} onChange={e => setTitle(e.target.value)} placeholder="Optional title"/></label>
    <label>{kind === 'quote' ? 'Quotation' : 'Note'}<textarea required rows={5} value={body} onChange={e => setBody(e.target.value)}/></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="row-actions"><button className="button" disabled={busy || !body.trim()}>Save {kind}</button>
      {onCancel && <button type="button" className="plain-button" onClick={onCancel}>Cancel</button>}</div>
  </form>
}
export function NotesPage() {
  return <WorkspaceGate next="notes"><Notes/></WorkspaceGate>
}
function Notes() {
  const [rows, setRows] = useState<Note[]>([]); const [page, setPage] = useState(1)
  const [more, setMore] = useState(false); const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Note | 'new' | null>(null)
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true; setLoading(true); setError('')
    void api.listNotes(undefined, page).then(n => { if (active) { setRows(n); setMore(n.length === 50) } })
      .catch(e => { if (active) setError(message(e)) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [page, revision])
  async function remove(note: Note) {
    if (!window.confirm('Delete this note? This cannot be undone.')) return
    try { await api.deleteNote(note.id); setNotice('Note deleted.'); setRevision(v => v+1) }
    catch (e) { setError(message(e)) }
  }
  return <main className="workspace notes-page"><div className="workspace-heading"><div><h1>Notes</h1><p>Notes and quotations from your workspace.</p></div>
    <button className="button" onClick={() => setEditing('new')}>New note</button></div>
    {error && <div className="error-banner" role="alert">{error} <button onClick={() => setRevision(v => v+1)}>Retry</button></div>}
    {notice && <div className="notice" role="status">{notice}<button className="plain-button" onClick={() => setNotice('')} aria-label="Dismiss"><X size={15}/></button></div>}
    {editing && <section className="inline-panel"><h2>{editing === 'new' ? 'New note' : 'Edit note'}</h2>
      <NoteEditor key={editing === 'new' ? 'new' : editing.id} existing={editing === 'new' ? undefined : editing}
        onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); setNotice('Note saved.'); setPage(1); setRevision(v => v+1) }}/></section>}
    {loading && <p role="status">Loading notes…</p>}
    {!loading && !rows.length && !error && <p className="quiet-empty">No notes yet.</p>}
    <div className="notes-list">{rows.map(n => <article className="note-row" key={n.id}><div className="note-meta">{n.kind === 'quote' ? 'Quotation' : 'Note'} · {new Date(n.created_at).toLocaleDateString()}
      {n.document_id && <Link to={'/library/' + n.document_id + (n.page ? '?page=' + n.page : '')}> · {n.page ? 'PDF page ' + n.page : 'Document'}</Link>}</div>
      {n.title && <h2>{n.title}</h2>}{n.kind === 'quote' ? <blockquote>{n.body}</blockquote> : <p className="prose-text">{n.body}</p>}
      <div className="row-actions"><button className="plain-button" onClick={() => setEditing(n)}><Pencil size={15}/> Edit</button>
        <button className="plain-button danger" onClick={() => void remove(n)}><Trash2 size={15}/> Delete</button></div></article>)}</div>
    {(page > 1 || more) && <div className="pagination"><button className="button secondary" disabled={page === 1} onClick={() => setPage(p => p-1)}>Previous</button>
      <span>Page {page}</span><button className="button secondary" disabled={!more} onClick={() => setPage(p => p+1)}>Next</button></div>}
  </main>
}

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CheckCircle2, LayoutDashboard, LogOut, Pencil, Plus, Shield, Trash2, X } from 'lucide-react'
import { useArchive, useAuth } from './contexts'
import { check, client, configured, deleteRow, loadArchive, message, saveRow, type Archive } from './lib'
import { safeUrl, type Media, type Table } from './model'
import { editors, type Field } from './editor'
import { Files, SettingsEditor } from './AdminTools'

const menu = [
  ['overview','Overview'], ['research_papers','Research'], ['books','Books'], ['essays','Essays'],
  ['timeline_events','Timeline'], ['about','About page'], ['social_links','Social links'],
  ['files','Files'], ['settings','Website settings']
] as const
type Notify = (s: string, error?: boolean) => void
function Login() {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false); const [notice, setNotice] = useState(''); const [error, setError] = useState('')
  const { verify } = useAuth(); const navigate = useNavigate()
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(''); setNotice('')
    try {
      check(await client().auth.signInWithPassword({ email, password }))
      await verify(); navigate('/admin/overview')
    } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  async function recover() {
    if (!email) { setError('Enter your email first.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      check(await client().auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname + '?recover=1' }))
      setNotice('If the account exists, a password reset link has been sent.')
    } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  return <main className="auth-page"><Link to="/" className="text-link"><ArrowLeft size={15}/> Back to archive</Link>
    <div className="auth-panel"><span className="eyebrow"><Shield size={15}/> RESTRICTED ACCESS</span><h1>Administrator login</h1><p>Sign in to manage the archive.</p>
      {!configured && <p className="error-banner">Supabase is not configured. Add the project URL and publishable key to your environment.</p>}
      <form onSubmit={submit} className="form-stack"><label>Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)}/></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)}/></label>
        {error && <p role="alert" className="form-error">{error}</p>}{notice && <p role="status">{notice}</p>}
        <button className="primary-button" disabled={busy || !configured}>Sign in <ArrowRight size={16}/></button>
        <button type="button" className="text-link" disabled={busy || !configured} onClick={() => void recover()}>Reset password</button>
      </form></div></main>
}
function Setup() {
  const [password, setPassword] = useState(''); const [confirm, setConfirm] = useState('')
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const navigate = useNavigate(); const { verify } = useAuth()
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (password !== confirm) { setError('Passwords do not match.'); return }
    setBusy(true); setError('')
    try { check(await client().auth.updateUser({ password })); await verify(); navigate('/admin/overview') }
    catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  return <main className="auth-page"><div className="auth-panel"><span className="eyebrow">ACCOUNT SECURITY</span><h1>Set your password</h1>
    <form className="form-stack" onSubmit={submit}><label>New password<input type="password" minLength={12} autoComplete="new-password" required value={password} onChange={e => setPassword(e.target.value)}/></label>
      <label>Confirm password<input type="password" minLength={12} autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)}/></label>
      {error && <p role="alert" className="form-error">{error}</p>}<button className="primary-button" disabled={busy}>Save password</button></form></div></main>
}
export function Admin() {
  const auth = useAuth(); const location = useLocation(); const navigate = useNavigate()
  const page = location.pathname.split('/')[2] || 'overview'
  if (auth.loading) return <main className="auth-page">Checking access…</main>
  if (!auth.session) return <Login/>
  if (page === 'setup') return <Setup/>
  if (!auth.admin) return <main className="auth-page"><div className="auth-panel"><h1>Access restricted</h1><p>This account has no administrator access.</p><button className="primary-button" onClick={() => void client().auth.signOut()}>Sign out</button></div></main>
  return <AdminWorkspace page={page} logout={async () => { await client().auth.signOut(); navigate('/admin') }}/>
}
function AdminWorkspace({ page, logout }: { page: string; logout: () => Promise<void> }) {
  const { refresh } = useArchive()
  const [data, setData] = useState<Archive | null>(null); const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null)
  const notify: Notify = useCallback((text, error = false) => setNotice({ text, error }), [])
  const reload = useCallback(async () => {
    setError('')
    try { setData(await loadArchive(true)); await refresh() } catch (e) { setError(message(e)) }
  }, [refresh])
  useEffect(() => { void reload() }, [reload])
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(null), 6000); return () => clearTimeout(timer) }, [notice])
  const table = page in editors ? page as Table : null
  let content: ReactNode
  if (!data) content = <p>{error ? 'Unable to load dashboard.' : 'Loading dashboard…'}</p>
  else if (page === 'overview') content = <Overview data={data}/>
  else if (table) content = <Manager key={table} table={table} data={data} reload={reload} notify={notify}/>
  else if (page === 'about' || page === 'settings') content = <SettingsEditor key={page} about={page === 'about'} data={data} reload={reload} notify={notify}/>
  else if (page === 'files') content = <Files data={data} reload={reload} notify={notify}/>
  else content = <p>Unknown dashboard page. <Link to="/admin/overview">Return to overview</Link></p>
  return <div className="admin-shell"><aside className="admin-sidebar"><Link className="admin-brand" to="/">SOHAUM <small>ADMINISTRATION</small></Link>
    <nav aria-label="Administration">{menu.map(([id,label]) => <Link className={page === id ? 'selected' : ''} key={id} to={'/admin/' + id}>{label}</Link>)}</nav>
    <div className="sidebar-bottom"><Link to="/" className="text-link"><ArrowLeft size={15}/> Public site</Link><button className="text-link" onClick={() => void logout()}><LogOut size={15}/> Sign out</button></div>
  </aside><main className="admin-main">
    {notice && <div className={notice.error ? 'toast bad' : 'toast'} role={notice.error ? 'alert' : 'status'}><CheckCircle2 size={17}/>{notice.text}<button className="icon-button" aria-label="Dismiss notification" onClick={() => setNotice(null)}><X size={16}/></button></div>}
    {error && <div className="error-banner" role="alert">{error} <button onClick={() => void reload()}>Retry</button></div>}
    {content}
  </main></div>
}
function Overview({ data }: { data: Archive }) {
  const stats = [['Research',data.research.length,'research_papers'],['Books',data.books.length,'books'],['Essays',data.essays.length,'essays'],['Timeline events',data.events.length,'timeline_events'],['Files',data.media.length,'files']]
  return <><div className="admin-heading"><span className="eyebrow"><LayoutDashboard size={15}/> ADMINISTRATION</span><h1>Dashboard overview</h1><p>Current records in your archive.</p></div>
    <div className="stats-grid">{stats.map(([label,count,path]) => <Link className="stat" key={path} to={'/admin/' + path}><span>{label}</span><strong>{count}</strong><ArrowRight size={16}/></Link>)}</div>
    <section className="admin-section"><h2>Content management</h2><div className="quick-links">{menu.slice(1).map(([id,label]) => <Link key={id} to={'/admin/' + id}>{label}<ArrowRight size={15}/></Link>)}</div></section></>
}
type RecordRow = Record<string, unknown> & { id: string }
function Manager({ table, data, reload, notify }: { table: Table; data: Archive; reload: () => Promise<void>; notify: Notify }) {
  const config = editors[table]
  const rows = ({ research_papers: data.research, books: data.books, essays: data.essays, timeline_events: data.events, social_links: data.socials }[table]) as unknown as RecordRow[]
  const [editing, setEditing] = useState<RecordRow | 'new' | null>(null)
  const [query, setQuery] = useState(''); const [filter, setFilter] = useState('')
  const [busy, setBusy] = useState(false)
  const filtered = rows.filter(r => String(r.title || r.label).toLowerCase().includes(query.toLowerCase()) && (!filter || r.visibility === filter))
  async function remove(row: RecordRow) {
    if (!window.confirm('Delete this ' + config.singular + '? This cannot be undone.')) return
    setBusy(true)
    try { await deleteRow(table, row.id); await reload(); notify('Record deleted.'); if (editing !== 'new' && editing?.id === row.id) setEditing(null) }
    catch (e) { notify(message(e), true) } finally { setBusy(false) }
  }
  return <><div className="admin-heading"><span className="eyebrow">CONTENT MANAGER</span><h1>{config.label}</h1>
    <button className="primary-button" onClick={() => setEditing('new')}><Plus size={16}/> Add {config.singular}</button></div>
    {editing && <RecordEditor key={editing === 'new' ? 'new' : editing.id} table={table} row={editing === 'new' ? undefined : editing} media={data.media}
      onCancel={() => setEditing(null)} onSave={async values => {
        await saveRow(table, values, editing === 'new' ? undefined : editing.id); await reload(); setEditing(null); notify('Record saved.')
      }}/>}
    <div className="filters"><input aria-label="Search records" placeholder="Search records" value={query} onChange={e => setQuery(e.target.value)}/>
      <select aria-label="Filter visibility" value={filter} onChange={e => setFilter(e.target.value)}><option value="">All visibility</option><option>public</option><option>private</option></select></div>
    <div className="record-list">{filtered.map(r => <div className="record-row" key={r.id}><div><h3>{String(r.title || r.label)}</h3><small>{String(r.category || '')} · {String(r.visibility)} {r.status ? '· ' + String(r.status) : ''}</small></div>
      <div className="row-actions"><button className="icon-button" aria-label="Edit record" onClick={() => setEditing(r)}><Pencil size={16}/></button>
        <button className="icon-button" aria-label="Delete record" disabled={busy} onClick={() => void remove(r)}><Trash2 size={16}/></button></div></div>)}
      {!filtered.length && <p className="muted">No matching records.</p>}</div></>
}
function RecordEditor({ table, row, media, onCancel, onSave }: { table: Table; row?: RecordRow; media: Media[]; onCancel: () => void; onSave: (v: Record<string, unknown>) => Promise<void> }) {
  const config = editors[table]
  const [values, setValues] = useState<Record<string, unknown>>(() => Object.fromEntries(config.fields.map(f => [f.key, row?.[f.key] ?? config.defaults[f.key]])))
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  function change(key: string, value: unknown) { setValues(v => ({ ...v, [key]: value })) }
  async function submit(e: FormEvent) {
    e.preventDefault(); setError('')
    if (table === 'social_links' && !safeUrl(String(values.url))) { setError('Enter a valid HTTP, HTTPS or mailto URL.'); return }
    if (values.external_url && !/^https?:\/\//i.test(String(values.external_url))) { setError('Reference links must use HTTP or HTTPS.'); return }
    for (const f of config.fields) {
      if ((f.type === 'media' || f.type === 'image') && values[f.key] && values.visibility === 'public' && media.find(m => m.id === values[f.key])?.visibility !== 'public') {
        setError('Public records require public files. Select a public file or clear the selection.'); return
      }
    }
    setBusy(true)
    try { await onSave(values) } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  return <section className="editor-panel"><div className="panel-title"><h2>{row ? 'Edit' : 'New'} {config.singular}</h2><button className="icon-button" aria-label="Close editor" onClick={onCancel}><X size={18}/></button></div>
    <form className="form-stack" onSubmit={submit}>{config.fields.map(f => <FieldInput key={f.key} field={f} value={values[f.key]} onChange={v => change(f.key,v)} media={media} publicOnly={values.visibility === 'public'}/>)}
      {error && <p role="alert" className="form-error">{error}</p>}<div className="row-actions"><button className="primary-button" disabled={busy}>Save record</button><button type="button" className="outline-button" onClick={onCancel}>Cancel</button></div></form></section>
}
function FieldInput({ field: f, value, onChange, media, publicOnly }: { field: Field; value: unknown; onChange: (v: unknown) => void; media: Media[]; publicOnly: boolean }) {
  if (f.type === 'boolean') return <label className="check-label"><input type="checkbox" checked={Boolean(value)} onChange={e => onChange(e.target.checked)}/>{f.label}</label>
  if (f.type === 'select' || f.type === 'media' || f.type === 'image') {
    const options = f.type === 'select' ? f.options || [] : media.filter(m => (!publicOnly || m.visibility === 'public') && (f.type !== 'image' || m.mime.startsWith('image/'))).map(m => m.id)
    return <label>{f.label}<select required={f.required} value={String(value ?? '')} onChange={e => onChange(e.target.value || null)}>
      {f.type !== 'select' && <option value="">None</option>}{options.map(o => <option key={o} value={o}>{f.type === 'select' ? o : media.find(m => m.id === o)?.name}</option>)}</select></label>
  }
  if (f.type === 'area') return <label>{f.label}<textarea rows={f.key === 'content' ? 12 : 4} required={f.required} value={String(value ?? '')} onChange={e => onChange(e.target.value)}/></label>
  return <label>{f.label}<input type={f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text'} required={f.required}
    min={f.type === 'number' ? 0 : undefined} max={f.type === 'number' ? 5 : undefined} step={f.type === 'number' ? 0.1 : undefined}
    value={String(value ?? '')} onChange={e => onChange(f.type === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : f.type === 'date' ? e.target.value || null : e.target.value)}/></label>
}

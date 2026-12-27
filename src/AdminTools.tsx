import { useRef, useState, type FormEvent } from 'react'
import { ExternalLink, FileUp, Trash2 } from 'lucide-react'
import { fileUrl, message, saveRow, type Archive } from './lib'
import { formatDate, sections, type Media, type Visibility } from './model'
import { allowedTypes, maxFileSize, removeFile, uploadFile, validateFile } from './upload'
type Notify = (s: string, error?: boolean) => void
export function SettingsEditor({ about, data, reload, notify }: { about: boolean; data: Archive; reload: () => Promise<void>; notify: Notify }) {
  const [biography, setBiography] = useState<Record<string,string>>({ ...data.settings.biography })
  const [introduction, setIntroduction] = useState(data.settings.introduction)
  const [email, setEmail] = useState(data.settings.contact_email)
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true)
    try {
      await saveRow('site_settings', about ? { biography } : { introduction, contact_email: email }, 'site')
      await reload(); notify('Settings saved.')
    } catch (e) { notify(message(e), true) } finally { setBusy(false) }
  }
  return <><div className="admin-heading"><span className="eyebrow">SITE CONTENT</span><h1>{about ? 'About page' : 'Website settings'}</h1></div>
    <form className="form-stack editor-panel" onSubmit={submit}>
      {about ? sections.map(s => <label key={s}>{s}<textarea rows={5} value={biography[s] || ''} placeholder="Add this section" onChange={e => setBiography(v => ({ ...v, [s]: e.target.value }))}/></label>) :
        <><label>Home introduction<textarea rows={3} value={introduction} onChange={e => setIntroduction(e.target.value)} required/></label>
          <label>Contact email<input type="email" value={email} onChange={e => setEmail(e.target.value)}/></label></>}
      <button className="primary-button" disabled={busy}>Save changes</button></form></>
}
export function Files({ data, reload, notify }: { data: Archive; reload: () => Promise<void>; notify: Notify }) {
  const [file, setFile] = useState<File | null>(null); const [visibility, setVisibility] = useState<Visibility>('private')
  const [progress, setProgress] = useState<number | null>(null); const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  async function upload(e: FormEvent) {
    e.preventDefault()
    if (!file) return
    const error = validateFile(file)
    if (error) { notify(error, true); return }
    setBusy(true); setProgress(0)
    try {
      await uploadFile(file, visibility, setProgress); await reload(); notify('File uploaded.')
      setFile(null); if (input.current) input.current.value = ''
    } catch (e) { notify(message(e), true) } finally { setBusy(false); setProgress(null) }
  }
  async function remove(file: Media) {
    if (!window.confirm('Delete this file? Linked files must be removed from content first.')) return
    setBusy(true)
    try { await removeFile(file); await reload(); notify('File deleted.') }
    catch (e) { notify(message(e), true) } finally { setBusy(false) }
  }
  async function open(file: Media) {
    try { window.location.assign(await fileUrl(file)) } catch (e) { notify(message(e), true) }
  }
  return <><div className="admin-heading"><span className="eyebrow">STORAGE</span><h1>File manager</h1></div>
    <form className="form-stack editor-panel" onSubmit={upload}><h2>Upload a file</h2>
      <label>Document or image<input ref={input} type="file" accept={allowedTypes.join(',')} required onChange={e => setFile(e.target.files?.[0] || null)}/></label>
      <small className="muted">PDF, JPEG, PNG or WebP. Maximum {maxFileSize / 1024 / 1024} MB.</small>
      <label>Storage visibility<select value={visibility} onChange={e => setVisibility(e.target.value as Visibility)}><option value="private">Private documents</option><option value="public">Public media</option></select></label>
      <p className="muted">Public media is accessible to anyone with its URL immediately after upload.</p>
      {progress !== null && <label>Upload progress<progress max={100} value={progress}/><span>{progress}%</span></label>}
      <button className="primary-button" disabled={busy || !file}><FileUp size={16}/> Upload file</button></form>
    <div className="record-list">{data.media.map(f => <div className="record-row" key={f.id}><div><h3>{f.name}</h3><small>{f.visibility} · {(f.size / 1024).toFixed(0)} KB · {formatDate(f.created_at)}</small></div>
      <div className="row-actions"><button className="icon-button" aria-label="Open file" onClick={() => void open(f)}><ExternalLink size={16}/></button><button className="icon-button" aria-label="Delete file" disabled={busy} onClick={() => void remove(f)}><Trash2 size={16}/></button></div></div>)}
      {!data.media.length && <p className="muted">No files uploaded.</p>}</div></>
}

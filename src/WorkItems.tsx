import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Plus } from 'lucide-react'
import { check, client, message } from './lib'

type Work = { id: string; title: string; status: string; visibility: string }
export function WorkItems({ table }: { table: 'research_papers' | 'essays' }) {
  const [rows, setRows] = useState<Work[]>([])
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    setLoading(true); setError('')
    void (async () => {
      try {
        const result = await client().from(table).select('id,title,status,visibility')
          .or('visibility.eq.private,status.neq.published').order('created_at', { ascending: false })
          .order('id').range(page * 25, page * 25 + 24)
        if (active) setRows(check(result) as Work[])
      } catch (e) { if (active) setError(message(e)) }
      finally { if (active) setLoading(false) }
    })()
    return () => { active = false }
  }, [table, page, retry])
  return <section className="work-items">
    <div className="section-head"><h2>Private and ongoing</h2>
      <Link className="text-link" to={'/admin/' + table + '?new=1'}><Plus size={15}/> New entry</Link></div>
    {loading && <p className="muted" role="status">Loading entries…</p>}
    {error && <p className="form-error" role="alert">{error} <button className="plain-button" onClick={() => setRetry(v => v+1)}>Retry</button></p>}
    {!loading && !error && !rows.length && <p className="muted">No private or ongoing entries.</p>}
    {!loading && rows.map(r => <Link className="work-row" key={r.id} to={'/admin/' + table + '?edit=' + r.id}>
      <span>{r.title} <small>{r.status} · {r.visibility}</small></span><ArrowRight size={16}/></Link>)}
    {(page > 0 || rows.length === 25) && <div className="pagination">
      <button className="button secondary" disabled={!page} onClick={() => setPage(p => p-1)}>Previous</button>
      <span>Page {page+1}</span><button className="button secondary" disabled={rows.length < 25} onClick={() => setPage(p => p+1)}>Next</button></div>}
  </section>
}

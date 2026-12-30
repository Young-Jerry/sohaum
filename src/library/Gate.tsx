import { type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts'
export function WorkspaceGate({ next, children }: { next: 'library' | 'notes'; children: ReactNode }) {
  const { session, admin, loading } = useAuth()
  if (loading) return <main className="workspace"><p role="status">Checking access…</p></main>
  if (!session || !admin) return <main className="workspace gate"><h1>{next === 'library' ? 'Library' : 'Notes'}</h1>
    <p>This workspace is private. Sign in with the administrator account to continue.</p>
    <Link className="button" to={'/admin?next=' + next}>Sign in</Link>
  </main>
  return <>{children}</>
}

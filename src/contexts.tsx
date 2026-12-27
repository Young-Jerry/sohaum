import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { check, client, emptyArchive, loadArchive, message, supabase, type Archive } from './lib'
type ArchiveContextType = { data: Archive; loading: boolean; error: string; refresh: () => Promise<void> }
const ArchiveContext = createContext<ArchiveContextType>(null!)
export const useArchive = () => useContext(ArchiveContext)
export function ArchiveProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState(emptyArchive)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const refresh = useCallback(async () => {
    setLoading(true); setError('')
    try { setData(await loadArchive()) } catch (e) { setError(message(e)) } finally { setLoading(false) }
  }, [])
  useEffect(() => { void refresh() }, [refresh])
  return <ArchiveContext.Provider value={{ data, loading, error, refresh }}>{children}</ArchiveContext.Provider>
}
type AuthContextType = { session: Session | null; admin: boolean; loading: boolean; verify: () => Promise<void> }
const AuthContext = createContext<AuthContextType>(null!)
export const useAuth = () => useContext(AuthContext)
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [admin, setAdmin] = useState(false)
  const [loading, setLoading] = useState(true)
  const verify = useCallback(async () => {
    if (!supabase) { setLoading(false); return }
    setLoading(true)
    try {
      const current = check(await client().auth.getSession()).session
      setSession(current)
      if (!current) { setAdmin(false); return }
      const profile = await client().from('profiles').select('id').eq('id', current.user.id).maybeSingle()
      setAdmin(!profile.error && Boolean(profile.data))
    } catch { setAdmin(false) } finally { setLoading(false) }
  }, [])
  useEffect(() => {
    void verify()
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      if (!next) { setAdmin(false); setLoading(false); return }
      // Defer database requests until the Auth callback releases its lock.
      setTimeout(() => { void verify() }, 0)
    })
    return () => data.subscription.unsubscribe()
  }, [verify])
  return <AuthContext.Provider value={{ session, admin, loading, verify }}>{children}</AuthContext.Provider>
}
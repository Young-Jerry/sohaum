import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter, useLocation } from 'react-router-dom'
import { App } from './App'
import { ArchiveProvider, AuthProvider } from './contexts'
import { supabase } from './lib'
import './styles.css'
function ArchiveBoundary() {
  const { pathname } = useLocation()
  const privateWorkspace = /^\/(library|notes)(\/|$)/.test(pathname)
  return <ArchiveProvider enabled={!privateWorkspace}><App/></ArchiveProvider>
}
async function start() {
  const params = new URLSearchParams(window.location.search)
  const setup = params.has('recover')
  if (setup && supabase) {
    // Let Auth consume the recovery tokens before HashRouter handles the fragment.
    let hasSession = false
    try {
      const { data } = await supabase.auth.getSession()
      hasSession = Boolean(data.session)
    } catch {
      // Recovery errors should still leave the sign-in page accessible.
    }
    params.delete('recover')
    const query = params.toString()
    window.history.replaceState(null, '', window.location.pathname + (query ? '?' + query : '') + (hasSession ? '#/admin/setup' : '#/admin'))
  }
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode><HashRouter><AuthProvider><ArchiveBoundary/></AuthProvider></HashRouter></React.StrictMode>
  )
}
void start()

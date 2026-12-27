import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { App } from './App'
import { ArchiveProvider, AuthProvider } from './contexts'
import { supabase } from './lib'
import './styles.css'
async function start() {
  const params = new URLSearchParams(window.location.search)
  const setup = params.has('recover')
  if (setup && supabase) {
    // Let Auth consume the recovery tokens before HashRouter handles the fragment.
    const { data } = await supabase.auth.getSession()
    params.delete('recover')
    const query = params.toString()
    window.history.replaceState(null, '', window.location.pathname + (query ? '?' + query : '') + (data.session ? '#/admin/setup' : '#/admin'))
  }
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode><HashRouter><AuthProvider><ArchiveProvider><App /></ArchiveProvider></AuthProvider></HashRouter></React.StrictMode>
  )
}
void start()

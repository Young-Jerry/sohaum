import { readFile, access } from 'node:fs/promises'
import { resolve } from 'node:path'

function fail(message) {
  console.error(message)
  process.exit(1)
}

if (process.argv.includes('--config')) {
  const url = process.env.VITE_SUPABASE_URL?.trim()
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  try {
    if (!url || new URL(url).protocol !== 'https:') fail('Set a valid HTTPS VITE_SUPABASE_URL in GitHub Actions variables.')
  } catch {
    fail('Set a valid HTTPS VITE_SUPABASE_URL in GitHub Actions variables.')
  }
  let legacyAnon = false
  if (key?.startsWith('eyJ')) {
    try {
      legacyAnon = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role === 'anon'
    } catch { /* Invalid JWT */ }
  }
  if (!key || !(key.startsWith('sb_publishable_') || legacyAnon)) {
    fail('Set VITE_SUPABASE_PUBLISHABLE_KEY to a publishable or legacy anon key. Never use a secret or service-role key.')
  }
  console.log('Pages configuration verified.')
} else {
  const base = process.env.PAGES_BASE || '/'
  if (!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(base)) fail('PAGES_BASE must be / or a path such as /sohaum/.')
  const html = await readFile('dist/index.html', 'utf8')
  if (/\/src\/|\.tsx(?:["?]|$)|%BASE_URL%/.test(html)) fail('The Pages entry contains unbuilt source references.')
  const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1])
  if (!assets.some(path => path.startsWith(base + 'assets/') && path.endsWith('.js'))) fail('The built JavaScript entry is missing or uses the wrong Pages base.')
  if (!assets.some(path => path.startsWith(base + 'assets/') && path.endsWith('.css'))) fail('The built stylesheet is missing or uses the wrong Pages base.')
  for (const path of assets) {
    if (!path.startsWith(base)) fail('An entry asset uses the wrong Pages base.')
    await access(resolve('dist', path.slice(base.length)))
  }
  console.log('Pages entry and assets verified for ' + base)
}

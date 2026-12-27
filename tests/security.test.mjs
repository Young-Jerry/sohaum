import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
const sql = await readFile(new URL('../supabase/migrations/202612270001_archive.sql', import.meta.url), 'utf8')
test('migration enables RLS for all archive tables', () => {
  for (const table of ['profiles','media_files','research_papers','books','essays','timeline_events','social_links','site_settings']) assert.ok(sql.includes("'" + table + "'"))
  assert.match(sql, /enable row level security/i)
  assert.match(sql, /status = 'published' and visibility = 'public'/)
  assert.match(sql, /revoke all on public.profiles from anon, authenticated/)
  assert.match(sql, /create policy admin_manage.*private.is_admin\(\)/)
})
test('legacy membership functions remain restricted to the service role', () => {
  assert.match(sql, /revoke all on function public.add_archive_admin.*from public, anon, authenticated/)
  assert.match(sql, /revoke all on function public.remove_archive_admin.*from public, anon, authenticated/)
})
test('frontend has no administrator management endpoint or UI', async () => {
  const dir = new URL('../src/', import.meta.url)
  const files = (await readdir(dir)).filter(name => /\.tsx?$/.test(name))
  const source = (await Promise.all(files.map(name => readFile(new URL(name, dir), 'utf8')))).join('\n')
  assert.doesNotMatch(source, /admin-management|functions\.invoke|export function Administrators/)
  assert.doesNotMatch(source, /\['admins'\s*,/)
})
test('public records cannot reference private media', () => {
  assert.match(sql, /Public records require public media/)
  assert.match(sql, /private-documents',false/)
})
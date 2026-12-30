import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { emptySettings, type Book, type Essay, type Event, type Media, type Research, type Settings, type Social, type Table } from './model'
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
function initializeSupabase(): SupabaseClient | null {
  if (!url?.trim() || !key?.trim()) return null
  try {
    return createClient(url.trim(), key.trim(), {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    })
  } catch {
    // A bad build-time setting must not prevent the public shell from rendering.
    console.error('Supabase configuration is invalid. Check the deployment settings.')
    return null
  }
}
export const supabase = initializeSupabase()
export const configured = Boolean(supabase)
export function client(): SupabaseClient {
  if (!supabase) throw new Error('Supabase is not configured. See the deployment guide.')
  return supabase
}
export function check<T extends { data: unknown; error: { message: string } | null }>(result: T): T['data'] {
  if (result.error) throw new Error(result.error.message)
  return result.data
}
export function message(error: unknown): string { return error instanceof Error ? error.message : 'Something went wrong. Please try again.' }
export type Archive = { research: Research[]; books: Book[]; essays: Essay[]; events: Event[]; socials: Social[]; media: Media[]; settings: Settings }
export const emptyArchive: Archive = { research: [], books: [], essays: [], events: [], socials: [], media: [], settings: emptySettings }
async function readRows(table: string, order: string, admin: boolean, published = false, ascending = false) {
  const rows: unknown[] = []
  const pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    let query = client().from(table).select('*')
    // Explicit filters keep the public view public for signed-in administrators too.
    if (!admin) {
      query = query.eq('visibility', 'public')
      if (published) query = query.eq('status', 'published')
    }
    const result = await query.order(order, { ascending, nullsFirst: false }).order('id').range(offset, offset + pageSize - 1)
    const page = check(result) as unknown[]
    rows.push(...page)
    if (page.length < pageSize) return rows
  }
}
export async function loadArchive(admin = false): Promise<Archive> {
  if (!supabase) return emptyArchive
  const [research, books, essays, events, socials, media, settings] = await Promise.all([
    readRows('research_papers', 'created_at', admin, true),
    readRows('books', 'created_at', admin),
    readRows('essays', 'publication_date', admin, true),
    readRows('timeline_events', 'date', admin),
    readRows('social_links', 'label', admin, false, true),
    readRows('media_files', 'created_at', admin),
    supabase.from('site_settings').select('*').eq('id', 'site').single().then(check)
  ])
  return { research, books, essays, events, socials, media, settings } as Archive
}
export async function saveRow(table: Table | 'site_settings', value: Record<string, unknown>, id?: string) {
  const db = client()
  const result = id ? await db.from(table).update(value).eq('id', id).select().single() : await db.from(table).insert(value).select().single()
  return check(result)
}
export async function deleteRow(table: Table, id: string) {
  check(await client().from(table).delete().eq('id', id).select('id').single())
}
export function publicFileUrl(file: Media): string | undefined {
  if (file.bucket !== 'public-media' || !supabase) return undefined
  return supabase.storage.from(file.bucket).getPublicUrl(file.path).data.publicUrl
}
export async function fileUrl(file: Media): Promise<string> {
  if (file.bucket === 'public-media') return publicFileUrl(file)!
  const signed = check(await client().storage.from(file.bucket).createSignedUrl(file.path, 120))
  if (!signed) throw new Error('Could not create a signed URL.')
  return signed.signedUrl
}

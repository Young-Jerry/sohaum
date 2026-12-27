export const categories = ['Economics', 'Financial Markets', 'Philosophy', 'Mathematics', 'Neuroscience', 'Research', 'Literature'] as const
export const interests = ['Economics', 'Financial markets', 'Philosophy', 'Mathematics', 'Neuroscience', 'Interdisciplinary research']
export const sections = ['Introduction', 'Academic background', 'Research interests', 'Intellectual interests', 'Professional interests', 'Activities and achievements'] as const
export type Visibility = 'public' | 'private'
export type Status = 'draft' | 'published' | 'archived'
export type Media = { id: string; bucket: 'public-media' | 'private-documents'; path: string; name: string; mime: string; size: number; visibility: Visibility; created_at: string }
export type Research = { id: string; title: string; subtitle: string; abstract: string; description: string; category: string; author: string; publication_date: string | null; status: Status; visibility: Visibility; file_id: string | null; external_url: string; featured: boolean; created_at: string }
export type Book = { id: string; title: string; author: string; category: string; cover_id: string | null; reading_status: 'completed' | 'reading' | 'planned'; date_started: string | null; date_completed: string | null; notes: string; rating: number | null; visibility: Visibility; created_at: string }
export type Essay = { id: string; title: string; subtitle: string; content: string; category: string; cover_id: string | null; publication_date: string | null; status: Status; visibility: Visibility; created_at: string }
export type Event = { id: string; title: string; description: string; date: string; category: string; image_id: string | null; visibility: Visibility; created_at: string }
export type Social = { id: string; label: string; url: string; visibility: Visibility; created_at: string }
export type Settings = { id: string; biography: Record<string, string>; contact_email: string; introduction: string }
export type Table = 'research_papers' | 'books' | 'essays' | 'timeline_events' | 'social_links'
export type Row = Research | Book | Essay | Event | Social
export const emptySettings: Settings = { id: 'site', biography: {}, contact_email: '', introduction: 'A personal archive of research, writing and reading across disciplines.' }
export function safeUrl(value: string): string | undefined {
  try {
    const u = new URL(value)
    return ['https:', 'http:', 'mailto:'].includes(u.protocol) ? u.href : undefined
  } catch { return undefined }
}
export function formatDate(value: string | null | undefined): string {
  if (!value) return 'Undated'
  const date = new Date(value.length === 10 ? value + 'T12:00:00' : value)
  return Number.isNaN(date.getTime()) ? 'Undated' : date.toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })
}
export function filterRows<T extends { title: string; category: string }>(rows: T[], query: string, category: string): T[] {
  const q = query.trim().toLowerCase()
  return rows.filter(r => (!category || r.category === category) && (!q || (r.title + ' ' + r.category + ' ' + ('author' in r ? String(r.author) : '')).toLowerCase().includes(q)))
}

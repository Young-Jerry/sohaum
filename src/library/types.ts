export const libraryCategories = [
  'Economics', 'Financial Markets', 'Business', 'Philosophy', 'Mathematics',
  'Statistics', 'Neuroscience', 'Psychology', 'Literature', 'History',
  'Languages', 'Research', 'Uncategorized'
]
export type ReadingStatus = 'planned' | 'reading' | 'completed'
export type Document = {
  id: string; owner_id: string; title: string; author: string; publication_year: number | null
  category: string; original_name: string; storage_path: string; sha256: string; size: number
  page_count: number; reading_status: ReadingStatus; last_opened_at: string | null; created_at: string
  library_document_collections?: { collection_id: string }[]
}
export type Collection = { id: string; name: string; created_at: string }
export type Bookmark = { id: string; document_id: string; page: number; label: string; created_at: string }
export type Note = { id: string; document_id: string | null; page: number | null; kind: 'note' | 'quote'; title: string; body: string; created_at: string }
export type Progress = { document_id: string; page: number; last_opened_at: string }
export type DocumentEdit = Pick<Document, 'title' | 'author' | 'publication_year' | 'category' | 'reading_status'>
export type LibraryFilter = 'all' | 'added' | 'opened' | 'reading' | 'completed'
export type LibrarySort = 'title' | 'author' | 'created_at' | 'last_opened_at'
export const pageSize = 25
export function escapeLike(value: string): string {
  const slash = String.fromCharCode(92)
  return Array.from(value, c => (c === slash || c === '%' || c === '_') ? slash + c : c).join('')
}
export function titleFromFilename(name: string): string {
  return name.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').trim().slice(0, 500) || 'Untitled document'
}
export function clampPage(page: number, count: number): number {
  return Math.max(1, Math.min(Math.max(1, count), Number.isFinite(page) ? Math.trunc(page) : 1))
}

import { check, client } from '../lib'
import { clampPage, escapeLike, pageSize, type Bookmark, type Collection, type Document, type DocumentEdit, type LibraryFilter, type LibrarySort, type Note, type Progress } from './types'

export async function listDocuments(options: { query: string; category: string; collection: string; filter: LibraryFilter; sort: LibrarySort; page: number }) {
  const { query, category, collection, filter, sort, page } = options
  const db = client()
  let request = db.from('library_documents').select(collection ? '*,library_document_collections!inner(collection_id)' : '*', { count: 'exact' })
  if (query.trim()) {
    // Separate queries avoid interpolating user input into a PostgREST filter expression.
    request = request.ilike('search_text', '%' + escapeLike(query.trim().toLowerCase()) + '%')
  }
  if (category) request = request.eq('category', category)
  if (collection) request = request.eq('library_document_collections.collection_id', collection)
  if (filter === 'reading' || filter === 'completed') request = request.eq('reading_status', filter)
  if (filter === 'opened') request = request.not('last_opened_at', 'is', null)
  const order = filter === 'added' ? 'created_at' : filter === 'opened' ? 'last_opened_at' : sort
  const ascending = filter !== 'added' && filter !== 'opened' && (order === 'title' || order === 'author')
  const result = await request.order(order, { ascending, nullsFirst: false }).order('id').range((page - 1) * pageSize, page * pageSize - 1)
  return { rows: check(result) as unknown as Document[], count: result.count ?? 0 }
}
export async function getDocument(id: string): Promise<Document> {
  return check(await client().from('library_documents').select('*').eq('id', id).single()) as Document
}
export async function updateDocument(id: string, changes: DocumentEdit) {
  return check(await client().from('library_documents').update(changes).eq('id', id).select().single()) as Document
}
export async function setReadingStatus(id: string, reading_status: Document['reading_status']) {
  return check(await client().from('library_documents').update({ reading_status }).eq('id', id).select().single()) as Document
}
export async function deleteDocument(doc: Document) {
  const db = client()
  check(await db.from('library_documents').delete().eq('id', doc.id).select('id').single())
  const result = await db.storage.from('personal-library').remove([doc.storage_path])
  if (result.error) throw new Error('Document record removed, but storage cleanup failed. Remove ' + doc.storage_path + ' in Supabase Storage.')
}
export async function signedDocumentUrl(doc: Document): Promise<string> {
  const data = check(await client().storage.from('personal-library').createSignedUrl(doc.storage_path, 3600))
  if (!data) throw new Error('Could not open this document.')
  return data.signedUrl
}
export async function collections(): Promise<Collection[]> {
  const rows: Collection[] = []
  for (let start = 0; ; start += 500) {
    const page = check(await client().from('library_collections').select('*').order('name').order('id').range(start, start + 499)) as Collection[]
    rows.push(...page)
    if (page.length < 500) return rows
  }
}
export async function categoryList(): Promise<string[]> {
  return (check(await client().rpc('library_categories')) as { category: string }[]).map(r => r.category)
}
export async function saveCollection(name: string, id?: string) {
  const db = client()
  return check(id ? await db.from('library_collections').update({ name }).eq('id', id).select().single()
    : await db.from('library_collections').insert({ name }).select().single()) as Collection
}
export async function deleteCollection(id: string) {
  check(await client().from('library_collections').delete().eq('id', id).select('id').single())
}
export async function documentCollections(id: string): Promise<string[]> {
  return (check(await client().from('library_document_collections').select('collection_id').eq('document_id', id)) as { collection_id: string }[]).map(r => r.collection_id)
}
export async function setDocumentCollection(documentId: string, collectionId: string, add: boolean) {
  const db = client()
  check(add ? await db.from('library_document_collections').insert({ document_id: documentId, collection_id: collectionId })
    : await db.from('library_document_collections').delete().eq('document_id', documentId).eq('collection_id', collectionId))
}
export async function getProgress(id: string): Promise<Progress | null> {
  return check(await client().from('library_progress').select('*').eq('document_id', id).maybeSingle()) as Progress | null
}
export async function saveProgress(id: string, page: number, count: number, openedAt: string) {
  check(await client().rpc('save_library_progress', { doc: id, page_number: clampPage(page, count), opened: openedAt }))
}
export async function bookmarks(id: string): Promise<Bookmark[]> {
  return check(await client().from('library_bookmarks').select('*').eq('document_id', id).order('page')) as Bookmark[]
}
export async function addBookmark(id: string, page: number) {
  check(await client().from('library_bookmarks').insert({ document_id: id, page }))
}
export async function removeBookmark(id: string) {
  check(await client().from('library_bookmarks').delete().eq('id', id))
}
export async function listNotes(documentId?: string, page = 1): Promise<Note[]> {
  let q = client().from('workspace_notes').select('*')
  if (documentId) q = q.eq('document_id', documentId)
  return check(await q.order('created_at', { ascending: false }).order('id').range((page - 1) * 50, page * 50 - 1)) as Note[]
}
export async function saveNote(note: Pick<Note, 'document_id' | 'page' | 'kind' | 'title' | 'body'>, id?: string) {
  const db = client()
  return check(id ? await db.from('workspace_notes').update(note).eq('id', id).select().single()
    : await db.from('workspace_notes').insert(note).select().single()) as Note
}
export async function deleteNote(id: string) { check(await client().from('workspace_notes').delete().eq('id', id).select('id').single()) }

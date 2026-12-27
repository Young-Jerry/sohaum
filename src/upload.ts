import { client, check } from './lib'
import type { Media, Visibility } from './model'
export const maxFileSize = 20 * 1024 * 1024
export const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
const extensions: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
export function validateFile(file: { type: string; size: number }): string | null {
  if (!allowedTypes.includes(file.type)) return 'Choose a PDF, JPEG, PNG or WebP file.'
  if (file.size < 1 || file.size > maxFileSize) return 'Files must be between 1 byte and 20 MB.'
  return null
}
export async function uploadFile(file: File, visibility: Visibility, progress: (n: number) => void): Promise<Media> {
  const error = validateFile(file)
  if (error) throw new Error(error)
  const db = client()
  const bucket = visibility === 'public' ? 'public-media' : 'private-documents'
  const path = crypto.randomUUID() + '.' + extensions[file.type]
  const session = check(await db.auth.getSession()).session
  if (!session) throw new Error('Sign in again before uploading.')
  const base = (import.meta.env.VITE_SUPABASE_URL as string).replace(/\/$/, '')
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', base + '/storage/v1/object/' + bucket + '/' + path)
    xhr.setRequestHeader('apikey', key)
    xhr.setRequestHeader('Authorization', 'Bearer ' + session.access_token)
    xhr.setRequestHeader('Content-Type', file.type)
    xhr.upload.onprogress = e => { if (e.lengthComputable) progress(Math.round(e.loaded / e.total * 95)) }
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection.'))
    xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('Storage rejected the upload (' + xhr.status + ').'))
    xhr.send(file)
  })
  try {
    const result = check(await db.from('media_files').insert({ bucket, path, name: file.name, mime: file.type, size: file.size, visibility }).select().single()) as Media
    progress(100)
    return result
  } catch (e) {
    const cleanup = await db.storage.from(bucket).remove([path])
    if (cleanup.error) throw new Error('Metadata could not be saved and storage cleanup failed. Remove ' + path + ' in Supabase Storage.')
    throw e
  }
}
export async function removeFile(file: Media) {
  const db = client()
  // The database rejects deletion while a content record references the file.
  check(await db.from('media_files').delete().eq('id', file.id).select('id').single())
  const result = await db.storage.from(file.bucket).remove([file.path])
  if (result.error) throw new Error('Metadata removed, but storage cleanup failed for ' + file.path + '. Remove it in Supabase Storage.')
}

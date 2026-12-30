import * as tus from 'tus-js-client'
import { check, client } from '../lib'
import type { Document } from './types'
import { hashFile, resumableEndpoint } from './upload-utils'

export async function uploadPdf(file: File, progress: (n: number) => void, stage: (s: string) => void): Promise<Document> {
  if (!file.size || !/\.pdf$/i.test(file.name)) throw new Error('Choose a non-empty PDF file.')
  if (!(await file.slice(0, 1024).text()).includes('%PDF-')) throw new Error('This file does not contain a PDF header.')
  const db = client()
  const session = check(await db.auth.getSession()).session
  if (!session) throw new Error('Sign in again to upload.')
  stage('Checking duplicate'); const hash = await hashFile(file)
  const existing = check(await db.from('library_documents').select('*').eq('sha256', hash).maybeSingle()) as Document | null
  if (existing) throw new Error('This PDF is already in your library as "' + existing.title + '".')
  stage('Reading metadata')
  const { inspectPdf } = await import('./pdf')
  const meta = await inspectPdf(file)
  const owner = session.user.id
  const path = owner + '/' + hash + '.pdf'
  // Recover a completed upload if the metadata insert previously failed.
  const stored = check(await db.storage.from('personal-library').list(owner, { search: hash, limit: 100 }))
  if (!(stored ?? []).some(entry => entry.name === hash + '.pdf')) {
    stage('Uploading')
    await new Promise<void>((resolve, reject) => {
      const upload = new tus.Upload(file, {
        endpoint: resumableEndpoint(import.meta.env.VITE_SUPABASE_URL),
        headers: { authorization: 'Bearer ' + session.access_token, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        chunkSize: 6 * 1024 * 1024,
        retryDelays: [0, 1000, 3000, 5000, 10000],
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        fingerprint: async () => 'sohaum-library:' + owner + ':' + hash,
        metadata: { bucketName: 'personal-library', objectName: path, contentType: 'application/pdf', cacheControl: '3600' },
        onProgress: (sent, total) => progress(Math.round(sent / total * 100)),
        onError: reject, onSuccess: () => resolve()
      })
      void upload.findPreviousUploads().then(previous => {
        if (previous.length) upload.resumeFromPreviousUpload(previous[0])
        upload.start()
      }).catch(reject)
    })
  } else progress(100)
  stage('Saving metadata')
  return check(await db.from('library_documents').insert({
    ...meta, owner_id: owner, original_name: file.name, storage_path: path, sha256: hash,
    size: file.size, category: 'Uncategorized'
  }).select().single()) as Document
}

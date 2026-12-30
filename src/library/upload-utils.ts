import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'

export async function hashFile(file: Blob): Promise<string> {
  const hash = sha256.create()
  const reader = file.stream().getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      hash.update(value)
    }
    return bytesToHex(hash.digest())
  } finally { reader.releaseLock() }
}
export function resumableEndpoint(projectUrl: string): string {
  const url = new URL(projectUrl)
  if (/^[a-z0-9-]+\.supabase\.co$/i.test(url.hostname)) url.hostname = url.hostname.replace('.supabase.co', '.storage.supabase.co')
  return url.origin + url.pathname.replace(/\/$/, '') + '/storage/v1/upload/resumable'
}

import { saveProgress } from './api'
type Pending = { documentId: string; page: number; count: number; openedAt: string }
const prefix = (owner: string) => 'sohaum-progress:' + owner + ':'
const chains = new Map<string, Promise<void>>()
const memory = new Map<string, Pending>()
export function pendingProgress(owner: string, id: string): Pending | null {
  const key = prefix(owner) + id
  if (memory.has(key)) return memory.get(key)!
  try { return JSON.parse(localStorage.getItem(key) || 'null') as Pending | null } catch { return null }
}
export function rememberProgress(owner: string, id: string, page: number, count: number) {
  const value: Pending = { documentId: id, page, count, openedAt: new Date().toISOString() }
  const key = prefix(owner) + id
  memory.set(key, value)
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Keep the current session in memory. */ }
  return value
}
export function syncProgress(owner: string, id: string): Promise<void> {
  const key = prefix(owner) + id
  const previous = chains.get(key) || Promise.resolve()
  const next = previous.catch(() => {}).then(async () => {
    const pending = pendingProgress(owner, id)
    if (!pending) return
    await saveProgress(id, pending.page, pending.count, pending.openedAt)
    const current = pendingProgress(owner, id)
    if (current?.openedAt === pending.openedAt) {
      memory.delete(key)
      try { localStorage.removeItem(key) } catch { /* Storage may be disabled. */ }
    }
  })
  chains.set(key, next)
  void next.finally(() => { if (chains.get(key) === next) chains.delete(key) }).catch(() => {})
  return next
}
export async function syncAllProgress(owner: string) {
  const keys = new Set<string>()
  for (const key of memory.keys()) if (key.startsWith(prefix(owner))) keys.add(key.slice(prefix(owner).length))
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(prefix(owner))) keys.add(key.slice(prefix(owner).length))
    }
  } catch { /* Storage may be disabled. */ }
  await Promise.allSettled(Array.from(keys, id => syncProgress(owner, id)))
}

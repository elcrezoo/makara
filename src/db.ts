import type { Doc } from './model'

/** Çalışma bu cihazda saklanır. Depolama kapalıysa uygulama kaydetmeden çalışmaya devam eder. */
let opening: Promise<IDBDatabase> | null = null
const open = () =>
  (opening ??= new Promise((ok, no) => {
    const r = indexedDB.open('heimer-edit', 1)
    r.onupgradeneeded = () => {
      r.result.createObjectStore('files')
      r.result.createObjectStore('state')
    }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  }))

async function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const db = await open()
    return await new Promise<T>((ok, no) => {
      const tx = db.transaction(store, mode)
      const r = fn(tx.objectStore(store))
      tx.oncomplete = () => ok(r.result)
      tx.onerror = tx.onabort = () => no(tx.error)
    })
  } catch (e) {
    console.warn('Yerel kayıt kullanılamadı', e)
    return undefined
  }
}

export type StoredFile = { name: string; file: Blob }

export const saveFile = (id: string, f: StoredFile) => run('files', 'readwrite', (s) => s.put(f, id))
export const readFile = (id: string) => run<StoredFile>('files', 'readonly', (s) => s.get(id))
export const saveDoc = (d: Doc) => run('state', 'readwrite', (s) => s.put(d, 'doc'))
export const readDoc = () => run<Doc>('state', 'readonly', (s) => s.get('doc'))

export async function pruneFiles(keep: Set<string>) {
  const keys = (await run('files', 'readonly', (s) => s.getAllKeys())) ?? []
  for (const k of keys) if (!keep.has(String(k))) await run('files', 'readwrite', (s) => s.delete(k))
}

// Robot CAD for the Robot widget. Teams export their model from Onshape,
// Fusion, SolidWorks or Inventor and either upload it (kept on the device in
// IndexedDB, since CAD files are far too big for localStorage) or link to it
// (an https URL, which also travels in share links).

export type CadFormat = 'glb' | 'gltf' | 'stl' | 'obj' | '3mf'

export const CAD_FORMATS: { format: CadFormat; ext: string; label: string }[] = [
  { format: 'glb', ext: '.glb', label: 'glTF binary (.glb), keeps colors' },
  { format: 'gltf', ext: '.gltf', label: 'glTF (.gltf, single file with embedded data)' },
  { format: 'stl', ext: '.stl', label: 'STL (.stl), shown in your team color' },
  { format: 'obj', ext: '.obj', label: 'OBJ (.obj)' },
  { format: '3mf', ext: '.3mf', label: '3MF (.3mf), keeps colors' },
]

export const CAD_ACCEPT = CAD_FORMATS.map(f => f.ext).join(',')

/** Uploads above this are refused: big assemblies make TVs and tablets crawl. */
export const MAX_CAD_BYTES = 60 * 1024 * 1024

/** Format from a file name or URL path (query and hash ignored). */
export function cadFormatOf(name: string): CadFormat | null {
  const path = name.split(/[?#]/)[0].toLowerCase()
  const f = CAD_FORMATS.find(f => path.endsWith(f.ext))
  return f?.format ?? null
}

export function isSafeCadUrl(v: string): boolean {
  try {
    const u = new URL(v)
    return u.protocol === 'https:' && cadFormatOf(u.pathname) != null
  } catch {
    return false
  }
}

// ── Device storage ───────────────────────────────────────────────────────────

export interface StoredCad {
  name: string
  format: CadFormat
  data: Blob
}

const DB = 'pulsedash'
const STORE = 'cad'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = run(db.transaction(STORE, mode).objectStore(STORE))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  } finally {
    db.close()
  }
}

export const cadKey = (team: number | null) => `team:${team ?? 'event'}`

export async function loadCad(team: number | null): Promise<StoredCad | null> {
  try {
    return (await tx<StoredCad | undefined>('readonly', s => s.get(cadKey(team)) as IDBRequest<StoredCad | undefined>)) ?? null
  } catch {
    return null
  }
}

export function saveCad(team: number | null, cad: StoredCad): Promise<IDBValidKey> {
  return tx('readwrite', s => s.put(cad, cadKey(team)))
}

export function deleteCad(team: number | null): Promise<undefined> {
  return tx('readwrite', s => s.delete(cadKey(team)))
}

/** Lets the settings dialog tell an open Robot widget that the stored model changed. */
export const CAD_CHANGED = 'pulsedash:cad-changed'

// Photos and sponsor logos for the Photos and Sponsors widgets. Uploads are
// scaled down in the browser and kept on this device (IndexedDB), per team.
import { idb } from './idb'

export type MediaKind = 'photo' | 'sponsor'

export interface MediaItem {
  id: string
  kind: MediaKind
  caption: string
  data: Blob
  added: number
}

export const MAX_MEDIA = 40
export const MAX_UPLOAD_BYTES = 20_000_000
export const MEDIA_CHANGED = 'pulsedash:media-changed'

const prefix = (team: number | null) => `${team ?? 'event'}:`

export async function listMedia(team: number | null, kind: MediaKind): Promise<MediaItem[]> {
  try {
    const p = prefix(team)
    const all = await idb<MediaItem[]>('media', 'readonly', s => s.getAll(IDBKeyRange.bound(p, `${p}\uffff`)) as IDBRequest<MediaItem[]>)
    return all.filter(m => m.kind === kind).sort((a, b) => a.added - b.added)
  } catch {
    return []
  }
}

export function saveMedia(team: number | null, item: MediaItem) {
  return idb('media', 'readwrite', s => s.put(item, prefix(team) + item.id))
}

export function deleteMedia(team: number | null, id: string) {
  return idb('media', 'readwrite', s => s.delete(prefix(team) + id))
}

export const mediaChanged = () => window.dispatchEvent(new Event(MEDIA_CHANGED))

/** Scales an image so its longer side is at most `max` pixels. Logos keep transparency (PNG/WebP). */
export async function shrinkImage(file: File, max: number, keepAlpha: boolean): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Not an image')
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('Too big')
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const type = keepAlpha ? 'image/webp' : 'image/jpeg'
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, type, 0.85))
    if (!blob) throw new Error('Could not encode')
    return blob
  } finally {
    bitmap.close()
  }
}

export const newMediaId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

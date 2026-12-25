// Photos and sponsor logos for the Photos and Sponsors widgets. Uploads are
// scaled down in the browser and kept on this device (IndexedDB), per team.
import { useEffect, useState } from 'react'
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

export const newMediaId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

export type ShownMedia = MediaItem & { url: string }

/**
 * This device's uploads of one kind, each with an object URL for showing it.
 * Reloads when the uploads change; null while loading.
 */
export function useMediaList(team: number | null, kind: MediaKind): ShownMedia[] | null {
  const [items, setItems] = useState<ShownMedia[] | null>(null)
  useEffect(() => {
    let urls: string[] = []
    let stopped = false
    const load = async () => {
      const list = await listMedia(team, kind)
      if (stopped) return
      urls.forEach(u => URL.revokeObjectURL(u))
      urls = list.map(i => URL.createObjectURL(i.data))
      setItems(list.map((i, n) => ({ ...i, url: urls[n] })))
    }
    void load()
    window.addEventListener(MEDIA_CHANGED, load)
    return () => {
      stopped = true
      window.removeEventListener(MEDIA_CHANGED, load)
      urls.forEach(u => URL.revokeObjectURL(u))
    }
  }, [team, kind])
  return items
}

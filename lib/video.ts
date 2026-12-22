// Parses the Video widget's list: YouTube video links, video ids or a
// playlist link, one per line. Returns what the YouTube player needs.

const ID = /^[A-Za-z0-9_-]{11}$/
const LIST = /^[A-Za-z0-9_-]{10,64}$/

export interface VideoList {
  /** A YouTube playlist id, when a playlist link was given (it wins over single videos). */
  playlist: string | null
  videos: string[]
  /** Lines that weren't YouTube videos or playlists. */
  rejected: string[]
}

export function parseVideoList(text: string): VideoList {
  const out: VideoList = { playlist: null, videos: [], rejected: [] }
  for (const raw of text.split(/[\n,]+/)) {
    const line = raw.trim()
    if (!line) continue
    if (ID.test(line)) {
      out.videos.push(line)
      continue
    }
    let u: URL
    try {
      u = new URL(line)
    } catch {
      out.rejected.push(line)
      continue
    }
    const h = u.hostname.replace(/^(www|m|music)\./, '')
    const parts = u.pathname.split('/').filter(Boolean)
    const list = u.searchParams.get('list')
    let id: string | null = null
    if (h === 'youtu.be') id = parts[0] ?? null
    else if (h === 'youtube.com' || h === 'youtube-nocookie.com') {
      if (parts[0] === 'watch') id = u.searchParams.get('v')
      else if (['live', 'embed', 'shorts'].includes(parts[0])) id = parts[1] ?? null
    } else {
      out.rejected.push(line)
      continue
    }
    if (list && LIST.test(list) && !out.playlist && (parts[0] === 'playlist' || !id)) out.playlist = list
    else if (id && ID.test(id)) out.videos.push(id)
    else if (list && LIST.test(list) && !out.playlist) out.playlist = list
    else out.rejected.push(line)
  }
  out.videos = [...new Set(out.videos)].slice(0, 50)
  return out
}

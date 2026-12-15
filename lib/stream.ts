// Turns an event's livestream link into something the Livestream widget can
// embed. YouTube videos and live streams embed through youtube-nocookie;
// Twitch channels through Twitch's player (which needs the page's host).
// Anything else (or a YouTube handle, which can't be embedded) is a link.

export type StreamView = { kind: 'embed'; src: string; provider: 'YouTube' | 'Twitch' } | { kind: 'link'; href: string }

const YT_ID = /^[A-Za-z0-9_-]{11}$/

export function streamView(url: string | null | undefined, host: string): StreamView | null {
  if (!url) return null
  let u: URL
  try {
    u = new URL(url.trim())
  } catch {
    return null
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  const h = u.hostname.replace(/^(www|m)\./, '')
  const parts = u.pathname.split('/').filter(Boolean)

  if (h === 'youtube.com' || h === 'youtu.be' || h === 'youtube-nocookie.com') {
    let id: string | null = null
    if (h === 'youtu.be') id = parts[0] ?? null
    else if (parts[0] === 'watch') id = u.searchParams.get('v')
    else if (['live', 'embed', 'shorts'].includes(parts[0])) id = parts[1] ?? null
    if (id && YT_ID.test(id)) {
      return { kind: 'embed', provider: 'YouTube', src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&playsinline=1` }
    }
    // A channel's current live stream: /channel/UC…/live
    if (parts[0] === 'channel' && /^UC[A-Za-z0-9_-]{22}$/.test(parts[1] ?? '')) {
      return { kind: 'embed', provider: 'YouTube', src: `https://www.youtube-nocookie.com/embed/live_stream?channel=${parts[1]}&autoplay=1&mute=1` }
    }
    return { kind: 'link', href: u.toString() }
  }

  if (h === 'twitch.tv' && parts.length === 1 && /^[A-Za-z0-9_]{3,25}$/.test(parts[0])) {
    const parent = encodeURIComponent(host || 'localhost')
    return { kind: 'embed', provider: 'Twitch', src: `https://player.twitch.tv/?channel=${parts[0].toLowerCase()}&parent=${parent}&muted=true&autoplay=true` }
  }

  return { kind: 'link', href: u.toString() }
}

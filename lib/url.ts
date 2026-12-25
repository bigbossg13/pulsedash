// Link checks shared by the settings: only https links are stored or shown,
// so a share link can't point a display at plain-http or script URLs.

export function isHttpsUrl(v: string, maxLength = 2000): boolean {
  if (v.length > maxLength) return false
  try {
    return new URL(v).protocol === 'https:'
  } catch {
    return false
  }
}

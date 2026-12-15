// QR codes as an SVG path, for the QR code widget and phone-remote pairing.
import qrcode from 'qrcode-generator'

/** The dark modules of `text`'s QR code as one SVG path, in a square `size` modules wide. */
export function qrPath(text: string): { size: number; path: string } {
  const qr = qrcode(0, 'M')
  qr.addData(text, 'Byte')
  qr.make()
  const n = qr.getModuleCount()
  let path = ''
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) path += `M${c} ${r}h1v1h-1z`
  }
  return { size: n, path }
}

export interface QrItem {
  label: string
  url: string
}

export const MAX_QR = 3

export function isSafeQrUrl(v: string): boolean {
  try {
    const u = new URL(v)
    return (u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:') && v.length <= 300
  } catch {
    return false
  }
}

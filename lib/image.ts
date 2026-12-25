// Scales uploaded images down in the browser before they're stored, so team
// logos, photos and sponsor logos stay small.

interface ScaleOptions {
  /** Longest side, in pixels. */
  max: number
  /** Largest file accepted before scaling. */
  maxBytes: number
}

/** Draws an image file onto a canvas whose longer side is at most `max` pixels. */
async function drawScaled(file: File, { max, maxBytes }: ScaleOptions): Promise<HTMLCanvasElement> {
  if (!file.type.startsWith('image/')) throw new Error('Not an image')
  if (file.size > maxBytes) throw new Error('Too big')
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    bitmap.close()
  }
}

/** A scaled copy as a Blob: WebP when transparency matters (logos), JPEG otherwise (photos). */
export async function scaleToBlob(file: File, options: ScaleOptions & { keepAlpha: boolean }): Promise<Blob> {
  const canvas = await drawScaled(file, options)
  const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, options.keepAlpha ? 'image/webp' : 'image/jpeg', 0.85))
  if (!blob) throw new Error('Could not encode')
  return blob
}

/** A scaled copy as a data URL (WebP, or PNG where the browser can't make WebP), for storing in settings. */
export async function scaleToDataUrl(file: File, options: ScaleOptions): Promise<string> {
  const canvas = await drawScaled(file, options)
  const webp = canvas.toDataURL('image/webp', 0.85)
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png')
}

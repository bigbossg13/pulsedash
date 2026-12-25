'use client'
// Registers the offline copy of the app (out/sw.js, made by scripts/build-sw.mjs).
// Only in built sites: in `next dev` there is no sw.js to register.
import { useEffect } from 'react'

export default function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? ''
    navigator.serviceWorker.register(`${base}/sw.js`, { scope: `${base}/` }).catch(() => { /* the site still works online */ })
  }, [])
  return null
}

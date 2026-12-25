'use client'
// Slowly scrolls a long widget body so a mounted screen shows every row,
// pausing on hover or focus; with reduced motion it flips a page at a time.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useT } from '@/lib/i18n'

export function AutoScroll({ enabled, reduced, focusable, labelledBy, anchor = null, children }: {
  enabled: boolean
  reduced: boolean
  /** Long lists can be scrolled with the keyboard. */
  focusable: boolean
  labelledBy: string
  /** Key of the row to keep in view (the next match); the row before it stays above for context. */
  anchor?: string | null
  children: ReactNode
}) {
  const tr = useT()
  const ref = useRef<HTMLDivElement>(null)
  const hold = useRef(false)
  const [below, setBelow] = useState(0)

  // Counts the rows hidden under the bottom edge, so a cut-off list says so.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let frame = 0
    const count = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const edge = el.getBoundingClientRect().bottom - 4
        const rows = el.querySelectorAll(':scope tbody > tr, :scope > ul > li, :scope > ol > li, :scope > div > ul > li, :scope > .fit > ul > li, :scope > .fit > ol > li, :scope > .fit > div > ul > li')
        let n = 0
        rows.forEach(r => { if (r.getBoundingClientRect().bottom > edge) n++ })
        // -1: cut off, but not a list to count (a card squeezed by its column).
        setBelow(el.scrollHeight - el.clientHeight > 2 ? n || -1 : 0)
      })
    }
    count()
    const ro = new ResizeObserver(count)
    ro.observe(el)
    const mo = new MutationObserver(count)
    mo.observe(el, { childList: true, subtree: true })
    el.addEventListener('scroll', count, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
      mo.disconnect()
      el.removeEventListener('scroll', count)
    }
  }, [])

  // Keeps the anchor row (the next match) near the top, with the last played match above it.
  useEffect(() => {
    const el = ref.current
    if (!el || !anchor || hold.current) return
    const row = el.querySelector<HTMLElement>(`[data-key="${CSS.escape(anchor)}"]`)
    if (!row) return
    const prev = row.previousElementSibling as HTMLElement | null
    const head = el.querySelector('thead')?.getBoundingClientRect().height ?? 0
    // Show the previous match too only if both fit above the fade at the bottom.
    const room = el.clientHeight - head - 48
    const top = prev && prev.offsetHeight + row.offsetHeight <= room ? prev : row
    el.scrollTop = Math.max(0, top.offsetTop - head)
  }, [anchor])

  useEffect(() => {
    const el = ref.current
    if (!el || !enabled) return
    let frame = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let last = 0
    let pos = el.scrollTop
    let waitUntil = performance.now() + 4000
    const SPEED = 24 // px per second
    const step = (t: number) => {
      frame = requestAnimationFrame(step)
      const dt = last ? t - last : 0
      last = t
      if (hold.current || t < waitUntil) return
      const max = el.scrollHeight - el.clientHeight
      if (max <= 2) return
      if (pos >= max - 1) {
        pos = 0
        el.scrollTop = 0
        waitUntil = t + 5000
        return
      }
      pos = Math.min(max, pos + (SPEED * dt) / 1000)
      el.scrollTop = pos
      if (pos >= max - 1) waitUntil = t + 4000
    }
    const page = () => {
      timer = setTimeout(page, 12_000)
      if (hold.current) return
      const max = el.scrollHeight - el.clientHeight
      if (max <= 2) return
      el.scrollTop = el.scrollTop >= max - 1 ? 0 : Math.min(max, el.scrollTop + el.clientHeight * 0.9)
    }
    if (reduced) timer = setTimeout(page, 12_000)
    else frame = requestAnimationFrame(step)
    const sync = () => { pos = el.scrollTop }
    el.addEventListener('scroll', sync, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      el.removeEventListener('scroll', sync)
    }
  }, [enabled, reduced])
  return (
    <>
      <div
        ref={ref}
        className={`widget-body ${below && (ref.current?.clientHeight ?? 0) > 64 ? 'has-more' : ''}`}
        tabIndex={focusable || below ? 0 : undefined}
        role={focusable || below ? 'group' : undefined}
        aria-labelledby={focusable || below ? labelledBy : undefined}
        onPointerEnter={() => { hold.current = true }}
        onPointerLeave={() => { hold.current = false }}
        onFocus={() => { hold.current = true }}
        onBlur={() => { hold.current = false }}
      >
        {children}
      </div>
      {below ? <p className="more-below" aria-hidden>{below > 0 ? tr('+{n} more below', { n: below }) : tr('More below')}</p> : null}
    </>
  )
}

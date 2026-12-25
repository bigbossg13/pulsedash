import { expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const AXE = readFileSync(createRequire(__filename).resolve('axe-core/axe.min.js'), 'utf8')
export const DEMO_TEAM = 90007

/** Sets the demo team's display settings before the page loads. */
export async function withPrefs(page: Page, prefs: Record<string, unknown>) {
  await page.addInitScript(([key, value]) => {
    if (!sessionStorage.getItem('e2e-prefs-set')) {
      localStorage.setItem(key, value)
      sessionStorage.setItem('e2e-prefs-set', '1')
    }
  }, [`pulsedash:prefs:${DEMO_TEAM}`, JSON.stringify({ v: 1, ...prefs })])
}

export async function openDemo(page: Page) {
  await page.goto('view/?demo=1')
  await expect(page.locator('.d-columns').first()).toBeVisible({ timeout: 30_000 })
}

/** WCAG 2.2 AA violations on the page (or inside `selector`), as "rule: target" lines. */
export async function axe(page: Page, selector?: string): Promise<string[]> {
  await page.evaluate(AXE)
  return page.evaluate(async sel => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r = await (window as any).axe.run(sel ?? document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return r.violations.flatMap((v: any) => v.nodes.map((n: any) => `${v.id}: ${n.target.join(' ')}`))
  }, selector)
}

/** Collects uncaught page errors so a test can assert there were none. */
export function pageErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  return errors
}

/** HH:MM on the browser's clock, `minutes` from now. */
export const clockIn = (page: Page, minutes: number) =>
  page.evaluate(m => {
    const d = new Date(Date.now() + m * 60_000)
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }, minutes)

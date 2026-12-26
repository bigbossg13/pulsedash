import { expect, test } from '@playwright/test'
import { axe, clockIn, openDemo, pageErrors, withPrefs } from './helpers'

// Every widget except the two that embed YouTube/Twitch (they need the internet).
const PAGES = [
  [['next-match', 'team-status'], ['match-preview', 'opponents'], ['our-schedule'], ['rankings']],
  [['last-result', 'trend'], ['upcoming', 'alliances'], ['bracket', 'announcements']],
  [['pit-schedule', 'batteries'], ['specs', 'checklist'], ['message', 'qr']],
  [['robot'], ['slides', 'sponsors']],
]

const CONTENT = {
  pitSchedule: [{ kind: 'judging', label: 'Judging: Innovate', day: '', time: '23:59', minutes: 10 }],
  batteries: ['A', 'B', 'C'],
  specs: [{ label: 'Drivetrain', value: 'Mecanum, 312 rpm' }, { label: 'Autos', value: 'Left 3-sample, right park' }],
  checklist: ['Battery in', 'Zip ties checked'],
  message: 'Welcome to our pit!',
  qrCodes: [{ label: 'Our website', url: 'https://example.org' }],
}

test('every widget renders without errors and passes axe in each theme', async ({ page }) => {
  const errors = pageErrors(page)
  await withPrefs(page, { columns: PAGES[0], morePages: PAGES.slice(1), rotateSeconds: 600, ...CONTENT })
  await openDemo(page)
  for (const theme of ['light', 'dark', 'contrast']) {
    await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme)
    for (let p = 0; p < PAGES.length; p++) {
      if (p > 0) await page.getByRole('button', { name: 'Next page' }).click()
      const shown = page.locator('.d-columns:not([hidden])')
      for (const id of PAGES[p].flat()) await expect(shown.locator(`[data-widget="${id}"]`)).toBeVisible()
      expect(await axe(page, '.d-columns:not([hidden])'), `${theme} page ${p + 1}`).toEqual([])
    }
    await page.getByRole('button', { name: 'Next page' }).click() // back to page 1
  }
  expect(await axe(page), 'header and footer').toEqual([])
  expect(errors).toEqual([])
})

test('opponent cards and the trend chart use the demo matches', async ({ page }) => {
  await withPrefs(page, { columns: [['opponents'], ['trend']] })
  await openDemo(page)
  const cards = page.locator('[data-widget="opponents"] .scout-card')
  await expect(cards).toHaveCount(3)
  await expect(page.locator('[data-widget="opponents"] h3')).toHaveText(['Partner', 'Opponents'])
  // The event chart has one point per match the team has played, and a table for screen readers.
  const chart = page.locator('[data-widget="trend"] figure').first()
  const points = await chart.locator('circle.dot').count()
  expect(points).toBeGreaterThan(0)
  await expect(chart.locator('table tbody tr')).toHaveCount(points)
  // The demo has no real season, so the season chart is left out.
  await expect(page.locator('[data-widget="trend"] figure')).toHaveCount(1)
})

test('a pit appointment coming up shows a banner, then counts as now', async ({ page }) => {
  const soon = await clockIn(page, 5)
  await withPrefs(page, { columns: [['pit-schedule']], pitRemind: 10, pitSchedule: [{ kind: 'inspection', label: '', day: '', time: soon, minutes: 15 }] })
  await page.clock.install()
  await openDemo(page)
  const banner = page.locator('.banner.pit-alert')
  await expect(banner).toContainText('Inspection at')
  await expect(banner).toHaveAttribute('role', 'status')
  await page.clock.fastForward('06:00')
  await expect(banner).toContainText('Now: Inspection')
  await expect(page.locator('.pit-slot.now')).toHaveCount(1)
})

test('battery status changes stick after a reload', async ({ page }) => {
  await withPrefs(page, { columns: [['batteries']], batteries: ['A', 'B'] })
  await openDemo(page)
  await page.getByLabel('Status of battery A').selectOption('charging')
  await expect(page.locator('.battery.b-charging .b-name')).toHaveText('A')
  await expect(page.locator('.battery .hint').nth(1)).toContainText('use next')
  await page.reload()
  await expect(page.getByLabel('Status of battery A')).toHaveValue('charging')
})

test('Spanish translates the display and sets the page language', async ({ page }) => {
  await withPrefs(page, { language: 'es', columns: [['next-match', 'team-status'], ['batteries']], batteries: ['A'] })
  await openDemo(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(page.getByRole('heading', { name: 'Próximo partido' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Posición' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ajustes' })).toBeVisible()
  await expect(page.locator('[data-widget="batteries"]')).toContainText('Cargada')
  expect(await axe(page)).toEqual([])
})

test('a tall screen stacks the columns into rows', async ({ page }) => {
  await page.setViewportSize({ width: 1080, height: 1920 })
  await withPrefs(page, { columns: [['next-match'], ['team-status'], ['rankings']] })
  await openDemo(page)
  await expect(page.locator('.display')).toHaveClass(/portrait/)
  const box = async (id: string) => (await page.locator(`[data-widget="${id}"]`).boundingBox())!
  const [a, b, c] = [await box('next-match'), await box('team-status'), await box('rankings')]
  expect(Math.abs(a.y - b.y)).toBeLessThan(2) // first two side by side
  expect(c.y).toBeGreaterThan(a.y + a.height) // third below, full width
  expect(c.width).toBeGreaterThan(a.width * 1.8)
  expect(await axe(page), 'portrait').toEqual([])
})

test('a TV on its side can rotate the dashboard', async ({ page }) => {
  await withPrefs(page, { rotate: 'cw', columns: [['next-match'], ['rankings']] })
  await openDemo(page)
  const display = page.locator('.display')
  await expect(display).toHaveClass(/rot-cw/)
  await expect(display).toHaveClass(/portrait/)
  // Turned a quarter: the dashboard fills the window, its own width running down the screen.
  const r = (await display.boundingBox())!
  expect(Math.round(r.width)).toBe(1600)
  expect(Math.round(r.height)).toBe(900)
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.display')!).width)).toBe('900px')
  expect(await axe(page), 'rotated').toEqual([])
})

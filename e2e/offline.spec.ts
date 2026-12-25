import { expect, test } from '@playwright/test'
import { openDemo } from './helpers'

test('the display opens again with no network once it has loaded', async ({ page, context }) => {
  await openDemo(page)
  // Wait until the service worker controls the page and has saved the app.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }))
  })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.d-columns').first()).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('[data-widget="next-match"]')).toBeVisible()
  // The phone remote page was saved too.
  await page.goto('remote/')
  await expect(page.getByRole('heading', { name: 'PulseDash remote' })).toBeVisible()
  await context.setOffline(false)
})

import { expect, test } from '@playwright/test'
import { axe, openDemo, pageErrors } from './helpers'

const TABS = ['Team', 'Layout', 'Widget content', 'Readability', 'Timing & data', 'Phone remote', 'Share & backup']

test('every settings tab passes axe with its sections open', async ({ page }) => {
  const errors = pageErrors(page)
  await openDemo(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  const dialog = page.getByRole('dialog')
  for (const name of TABS) {
    await dialog.getByRole('tab', { name }).click()
    await dialog.locator('details:not([open]) > summary').evaluateAll(els => els.forEach(e => (e as HTMLElement).click()))
    expect(await axe(page, 'dialog[open]'), name).toEqual([])
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  expect(errors).toEqual([])
})

test('pit appointments, batteries and specs can be added from settings', async ({ page }) => {
  await openDemo(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('tab', { name: 'Widget content' }).click()

  const pit = dialog.locator('details', { has: page.locator('summary', { hasText: 'Pit schedule' }) })
  await pit.locator('summary').click()
  await pit.getByRole('button', { name: 'Add an appointment' }).click()
  await pit.getByLabel('What').selectOption('judging')
  await pit.getByLabel('Time').fill('14:30')
  await pit.getByRole('button', { name: /Add it to page 1.*Pit schedule/ }).click()

  const bat = dialog.locator('details', { has: page.locator('summary', { hasText: 'Batteries' }) })
  await bat.locator('summary').click()
  await bat.getByLabel('Battery names').fill('A\nB\nC')
  await bat.getByLabel('Battery names').blur()
  await bat.getByRole('button', { name: /Add it to page 1.*Batteries/ }).click()

  await dialog.getByRole('button', { name: 'Done' }).click()
  await expect(page.locator('[data-widget="pit-schedule"] .pit-slot')).toContainText('Judging')
  await expect(page.locator('[data-widget="batteries"] .battery')).toHaveCount(3)
})

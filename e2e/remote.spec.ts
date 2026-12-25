import { expect, test, type Page } from '@playwright/test'
import { axe, openDemo, pageErrors, withPrefs } from './helpers'

/** Turns the phone remote on (or joins `code`) and returns the pairing code. */
async function remoteOn(page: Page, code?: string): Promise<string> {
  await page.getByRole('button', { name: 'Settings' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('tab', { name: 'Phone remote' }).click()
  if (code) {
    await dialog.getByLabel('Use another screen’s code').fill(code)
    await dialog.getByRole('button', { name: 'Link this screen' }).click()
  } else {
    await dialog.getByRole('button', { name: 'Turn on the phone remote' }).click()
  }
  const shown = (await dialog.locator('.remote-pair strong.num').textContent())!
  await dialog.getByRole('button', { name: 'Done' }).click()
  return shown.replace(/-/g, '')
}

test('the phone remote turns pages and sets battery status', async ({ page, browser }) => {
  const errors = pageErrors(page)
  await withPrefs(page, { columns: [['next-match'], ['batteries']], morePages: [[['rankings']]], batteries: ['A', 'B'], rotateSeconds: 600, queueJump: false })
  await openDemo(page)
  const room = await remoteOn(page)

  const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage()
  await phone.goto(`remote/?room=${room}&proxy=${encodeURIComponent('http://localhost:8787')}`)
  await expect(phone.getByText(/Connected · page 1 of 2/)).toBeVisible({ timeout: 20_000 })

  await phone.getByRole('button', { name: 'Next ›' }).click()
  await expect(page.locator('.d-columns:not([hidden]) [data-widget="rankings"]')).toBeVisible({ timeout: 20_000 })

  const a = phone.getByRole('group', { name: 'Battery A' })
  await a.getByRole('button', { name: 'In the robot' }).click()
  await expect(a.getByRole('button', { name: 'In the robot' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Previous page' }).click()
  await expect(page.getByLabel('Status of battery A')).toHaveValue('robot', { timeout: 20_000 })

  expect(await axe(phone)).toEqual([])
  expect(errors).toEqual([])
})

test('a linked screen gets the commands and the layout sent from another', async ({ browser }) => {
  const tvA = await (await browser.newContext()).newPage()
  const tvB = await (await browser.newContext()).newPage()
  await withPrefs(tvA, { columns: [['next-match'], ['rankings']], message: 'From screen A' })
  await withPrefs(tvB, { columns: [['upcoming']] })
  await openDemo(tvA)
  await openDemo(tvB)
  const room = await remoteOn(tvA)
  await remoteOn(tvB, room)

  await tvA.getByRole('button', { name: 'Settings' }).click()
  const dialog = tvA.getByRole('dialog')
  await dialog.getByRole('tab', { name: 'Phone remote' }).click()
  await expect(dialog.getByText('2 screens use this code')).toBeVisible({ timeout: 30_000 })
  await dialog.getByRole('button', { name: 'Send this layout to the other screens' }).click()
  await expect(dialog.getByText('Sent.', { exact: false })).toBeVisible()

  await expect(tvB.locator('[data-widget="rankings"]')).toBeVisible({ timeout: 20_000 })
  await expect(tvB.locator('[data-widget="upcoming"]')).toHaveCount(0)
  await expect(tvB.getByText('Layout updated from another linked screen.')).toBeVisible()
})

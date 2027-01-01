import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { CYCLING, enter, expectFits } from './helpers'

test('a saved test is there after a reload, and can be deleted and brought back', async ({ page }) => {
  await page.goto('./')
  await enter(page, 'Cycling', 'power', CYCLING)
  await page.getByLabel('Athlete').fill('Made-up name')
  await page.getByRole('button', { name: 'Save to library' }).click()
  await expect(page.getByText('Saved on this device.')).toBeVisible()
  await page.reload()
  await page.getByRole('link', { name: 'Library' }).click()
  await expect(page.getByRole('heading', { name: 'Made-up name' })).toBeVisible()
  await expectFits(page)
  await page.getByRole('button', { name: /^Delete Made-up name/ }).click()
  await expect(page.getByText('No saved tests yet')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('heading', { name: 'Made-up name' })).toBeVisible()
})

test('a backup holds everything and can be read on another device', async ({ page, browser }) => {
  await page.goto('./#/library')
  await page.getByRole('button', { name: 'Add made-up examples' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save a backup' }).click()
  const path = await (await download).path()
  expect(JSON.parse(readFileSync(path, 'utf8')).tests).toHaveLength(3)

  const other = await (await browser.newContext()).newPage()
  await other.goto(`${new URL(page.url()).origin}/#/library`)
  await other.getByTestId('backup-file').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: readFileSync(path) })
  await expect(other.getByText('3 tests read from the file.')).toBeVisible()
  await expect(other.getByRole('button', { name: /^Open Example/ })).toHaveCount(3)
})

test('two tests are compared with a verdict that weighs the noise', async ({ page }) => {
  await page.goto('./#/compare')
  await page.getByRole('button', { name: 'Add made-up examples' }).click()
  await expect(page.getByText('LT2 has gone up.')).toBeVisible()
  await expect(page.getByText('LT1: no clear change.')).toBeVisible()
  await expect(page.getByRole('row', { name: /190 W/ })).toContainText('1.6 to 1.3')
  await expectFits(page)
})

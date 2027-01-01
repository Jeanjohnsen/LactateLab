import { expect, test } from '@playwright/test'
import { CYCLING, enter, expectFits, RUNNING, threshold } from './helpers'

test('a cycling test gives both thresholds, how sure they are, and zones', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByText('This is a made-up test')).toBeVisible()
  await enter(page, 'Cycling', 'power', CYCLING)
  for (const which of ['First', 'Second'] as const) {
    await expect(threshold(page, which)).toContainText(/\d{3} W/)
    await expect(threshold(page, which).getByText(/^Likely \d{3} to \d{3} W$/)).toBeVisible()
  }
  await expect(page.getByRole('img', { name: /Lactate against effort. LT1: \d+ W/ })).toBeVisible()
  await expect(page.getByRole('table').first().getByRole('row')).toHaveCount(6)
  await expectFits(page)
})

test('a running test is typed and read as pace', async ({ page }) => {
  await page.goto('./')
  await enter(page, 'Running', 'pace', RUNNING)
  await expect(threshold(page, 'Second').getByText(/^Likely \d:\d\d to \d:\d\d \/km$/)).toBeVisible()
  await expect(threshold(page, 'Second')).toContainText(/[34]:\d\d \/km/)
  await expectFits(page)
})

test('a test that stops at 2 mmol/L is not given a second threshold', async ({ page }) => {
  await page.goto('./')
  await enter(page, 'Cycling', 'power', CYCLING.slice(0, 4))
  await expect(threshold(page, 'Second').getByText('No answer')).toBeVisible()
  await expect(page.getByText('Zones appear when both thresholds have an answer.')).toBeVisible()
})

test('a pasted spreadsheet replaces the test and can be undone', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Paste a table' }).click()
  await page.getByLabel('The table').fill('Watt\tLaktat\tPuls\n' + CYCLING.map((r) => r.join('\t').replace('.', ',')).join('\n'))
  await expect(page.getByText('7 stages found.')).toBeVisible()
  await page.getByRole('button', { name: 'Use these' }).click()
  await expect(page.getByLabel('Stage 7, lactate')).toHaveValue('7.9')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByLabel('Stage 7, lactate')).toHaveValue('8.3')
})

test('what is typed survives a reload', async ({ page }) => {
  await page.goto('./')
  await enter(page, 'Cycling', 'power', CYCLING)
  await page.reload()
  await expect(page.getByLabel('Stage 7, lactate')).toHaveValue('7.9')
})

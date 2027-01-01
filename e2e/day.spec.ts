import { expect, test, type Page } from '@playwright/test'
import { expectFits, threshold } from './helpers'

const press = async (page: Page, digits: string) => {
  for (const d of digits) await page.getByRole('button', { name: d, exact: true }).click()
  await page.getByRole('button', { name: /^Save \d/ }).click()
}

test('a whole test day, with a reload in the middle', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-14T10:00:00') })
  await page.goto('./#/day')
  await expectFits(page)
  await page.getByRole('button', { name: 'Set up the test' }).click()
  await press(page, '11')
  await page.getByRole('button', { name: 'Start stage 1' }).click()
  await expect(page.getByRole('heading', { name: 'Stage 1: 100 W' })).toBeVisible()

  const lactate = ['10', '11', '13', '18', '29', '52']
  for (const [i, v] of lactate.entries()) {
    await page.clock.fastForward('03:31')
    await expect(page.getByText('Get ready to sample')).toBeVisible()
    await page.clock.fastForward('00:29')
    await expect(page.getByText(`Sample stage ${i + 1} now`)).toBeVisible()
    await press(page, v)
    if (i === 2) {
      await page.reload()
      await expect(page.getByRole('heading', { name: 'Stage 4: 190 W' })).toBeVisible()
    }
  }
  // Halfway through stage 7 the athlete cannot go on.
  await page.clock.fastForward('02:00')
  await page.getByRole('button', { name: 'Athlete stopped' }).click()
  await expect(page.getByText(/^Stage 7 ended after 2:0\d of 4:00/)).toBeVisible()
  await press(page, '84')
  await page.getByRole('button', { name: 'See the result' }).click()

  await expect(page.getByLabel('Stage 7, lactate')).toHaveValue('8.4')
  await expect(page.getByLabel('Lactate at rest')).toHaveValue('1.1')
  await expect(threshold(page, 'Second').getByText(/^Likely \d{3} to \d{3} W$/)).toBeVisible()
})

test('the keypad fits on the screen without scrolling', async ({ page }) => {
  await page.goto('./#/day')
  await page.getByRole('button', { name: 'Set up the test' }).click()
  await page.getByRole('button', { name: 'Start stage 1' }).click()
  for (const name of ['1', '0', 'Erase', 'Athlete stopped']) await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 })
  const key = await page.getByRole('button', { name: '5', exact: true }).boundingBox()
  expect(Math.min(key!.width, key!.height)).toBeGreaterThanOrEqual(48)
})

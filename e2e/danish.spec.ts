import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { da } from '../src/i18n/da'
import { CYCLING, enter, expectFits } from './helpers'

test.describe('in a Danish browser on a phone', () => {
  test.use({ locale: 'da-DK', viewport: { width: 375, height: 812 } })

  test('a cycling test, from the first number to the report, without sideways scrolling', async ({ page }) => {
    await page.goto('./')
    await expect(page.locator('html')).toHaveAttribute('lang', 'da')
    await expect(page).toHaveTitle('LactateLab: tærskler fra en laktattest')
    await expect(page.getByText('Det her er en opdigtet test')).toBeVisible()
    await expectFits(page)

    await enter(page, 'Cykling', 'belastning', CYCLING, da)
    await expect(page.getByLabel('Trin 7, laktat')).toHaveValue('7,9')
    for (const name of ['Første', 'Anden']) {
      const threshold = page.getByRole('region', { name: new RegExp(`^${name} tærskel`) })
      await expect(threshold.getByText(/^Sandsynligvis \d{3} til \d{3} watt$/)).toBeVisible()
      await expect(threshold.getByText(/^puls \d{3} · \d,\d mmol\/L$/)).toBeVisible()
    }
    await page.getByText('Alle metoder').click()
    await expect(page.getByText('FatMax, kun et indirekte mål')).toBeVisible()
    await expectFits(page)

    await page.getByRole('link', { name: 'Rapport til print' }).click()
    await expect(page.getByRole('heading', { name: 'Kort fortalt' })).toBeVisible()
    await expect(page.getByText('Det er ikke en medicinsk test')).toBeVisible()
    await expectFits(page)
  })

  test('every other screen fits too', async ({ page }) => {
    await page.goto('./#/library')
    await page.getByRole('button', { name: 'Tilføj opdigtede eksempler' }).click()
    await expect(page.getByText('9. maj 2026')).toBeVisible()
    await expectFits(page)
    await page.getByRole('link', { name: 'Sammenlign' }).click()
    await expect(page.getByText('LT2 er steget.')).toBeVisible()
    await expect(page.getByRole('row', { name: /190 watt/ })).toContainText('1,6 til 1,3')
    await expectFits(page)
    await page.getByRole('link', { name: 'Testdag' }).click()
    await expectFits(page)
    await page.getByRole('button', { name: 'Gør testen klar' }).click()
    await page.getByRole('button', { name: 'Start trin 1' }).click()
    await expect(page.getByRole('heading', { name: 'Trin 1: 100 watt' })).toBeVisible()
    await expectFits(page)
  })

  test('the CSV file keeps its decimal points', async ({ page }) => {
    await page.goto('./')
    await enter(page, 'Cykling', 'belastning', CYCLING, da)
    await page.getByText('Flere oplysninger').click()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Gem som CSV' }).click()
    expect(readFileSync(await (await download).path(), 'utf8')).toContain('\n250,4.2,168,\n')
  })
})

test('the language is one tap away, and is remembered', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.getByRole('button', { name: 'Dansk' }).click()
  await expect(page.getByRole('link', { name: 'Testdag' })).toBeVisible()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'da')
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.getByRole('link', { name: 'Test day' })).toBeVisible()
})

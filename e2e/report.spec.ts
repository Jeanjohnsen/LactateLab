import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { da } from '../src/i18n/da'
import { en } from '../src/i18n/en'
import { CYCLING, enter, RUNNING } from './helpers'

/** How many sheets of paper the report takes. */
async function pages(page: Page, info: TestInfo) {
  await page.evaluate(() => document.fonts.ready)
  const pdf = await page.pdf({ path: info.outputPath('report.pdf'), preferCSSPageSize: true, printBackground: true })
  return pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)!.length
}

for (const [language, t, locale] of [['English', en, 'en-GB'], ['Danish', da, 'da-DK']] as const) {
  test.describe(language, () => {
    test.use({ locale })
    for (const [sport, effort, rows, model] of [
      ['cycling', t.sheet.effort.cycling, CYCLING, 'coggan'], ['cycling', t.sheet.effort.cycling, CYCLING, 'five'], ['running', t.sheet.pace, RUNNING, 'five'],
    ] as const) {
      test(`the ${sport} report with ${model} zones prints on two pages`, async ({ page }, info) => {
        test.skip(info.project.name !== 'desktop', 'Paper is the same size on every device')
        await page.goto('./')
        await enter(page, t.sport[sport], effort, rows, t)
        await page.getByLabel(t.zones.model, { exact: true }).selectOption(model)
        await page.getByLabel(t.sheet.restLabel).fill('1.1')
        await page.getByRole('link', { name: t.result.report }).click()
        await expect(page.getByRole('heading', { name: t.report.zones })).toBeVisible()
        expect(await pages(page, info)).toBe(2)
        await page.emulateMedia({ media: 'print' })
        await expect(page.getByRole('navigation')).toBeHidden()
      })
    }

    // Each of these adds lines to the first page, which was full to the last millimetre.
    for (const model of ['five', 'coggan'] as const) {
      test(`the example with ${model} zones prints on two pages`, async ({ page }, info) => {
        test.skip(info.project.name !== 'desktop', 'Paper is the same size on every device')
        await page.goto('./')
        await page.getByLabel(t.zones.model, { exact: true }).selectOption(model)
        await page.getByRole('link', { name: t.result.report }).click()
        await expect(page.getByText(t.example.tag)).toBeVisible()
        expect(await pages(page, info)).toBe(2)
      })

      test(`a long name and one-minute stages with ${model} zones print on two pages`, async ({ page }, info) => {
        test.skip(info.project.name !== 'desktop', 'Paper is the same size on every device')
        await page.goto('./')
        await enter(page, t.sport.cycling, t.sheet.effort.cycling, CYCLING, t)
        await page.getByLabel(t.sheet.athlete, { exact: true }).fill('Maximiliane Example-Lastname of the Long Example Club')
        await page.getByText(t.sheet.details, { exact: true }).click()
        await page.getByLabel(t.sheet.minutes, { exact: true }).fill('1')
        await page.getByLabel(t.sheet.restLabel).fill('1.1')
        await page.getByLabel(t.zones.model, { exact: true }).selectOption(model)
        await page.getByRole('link', { name: t.result.report }).click()
        await expect(page.getByText(t.result.shortStages(1, 'LT2'))).toBeVisible()
        expect(await pages(page, info)).toBe(2)
      })
    }
  })
}

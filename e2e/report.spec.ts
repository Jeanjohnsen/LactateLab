import { expect, test } from '@playwright/test'
import { CYCLING, enter, RUNNING } from './helpers'

for (const [sport, effort, rows, model] of [
  ['Cycling', 'power', CYCLING, 'coggan'], ['Cycling', 'power', CYCLING, 'five'], ['Running', 'pace', RUNNING, 'five'],
] as const) {
  test(`the ${sport.toLowerCase()} report with ${model} zones prints on two pages`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'Paper is the same size on every device')
    await page.goto('./')
    await enter(page, sport, effort, rows)
    await page.getByLabel('Zones', { exact: true }).selectOption(model)
    await page.getByLabel('Lactate at rest').fill('1.1')
    await page.getByRole('link', { name: 'Report to print' }).click()
    await expect(page.getByRole('heading', { name: 'Your training zones' })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const pdf = await page.pdf({ path: info.outputPath('report.pdf'), preferCSSPageSize: true, printBackground: true })
    expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)!.length).toBe(2)
    await page.emulateMedia({ media: 'print' })
    await expect(page.getByRole('navigation')).toBeHidden()
  })
}

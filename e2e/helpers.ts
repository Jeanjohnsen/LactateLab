import { expect, type Page } from '@playwright/test'

/** Starts an empty test and types one column pair: effort and lactate, and heart rate when given. */
export async function enter(page: Page, sport: 'Cycling' | 'Running', effort: string, rows: [string, number, number?][]) {
  await page.getByRole('button', { name: 'Enter my own' }).click()
  await page.getByText(sport, { exact: true }).click()
  for (const [i, [at, lactate, heartRate]] of rows.entries()) {
    const cell = (what: string) => page.getByLabel(`Stage ${i + 1}, ${what}`, { exact: true })
    if (!(await cell(effort).isVisible())) await page.getByRole('button', { name: 'Add stage' }).click()
    await cell(effort).fill(at)
    await cell('lactate').fill(String(lactate))
    if (heartRate) await cell('heart rate').fill(String(heartRate))
  }
  await page.keyboard.press('Tab')
}

export const CYCLING: [string, number, number][] = [
  ['100', 1.1, 112], ['130', 1.1, 121], ['160', 1.3, 133], ['190', 1.6, 144], ['220', 2.4, 156], ['250', 4.2, 168], ['280', 7.9, 179],
]
export const RUNNING: [string, number, number][] = [
  ['5:00', 1.2, 138], ['4:37', 1.3, 146], ['4:17', 1.5, 154], ['4:00', 2.1, 162], ['3:45', 3.4, 171], ['3:32', 6.2, 180],
]

export const threshold = (page: Page, which: 'First' | 'Second') => page.getByRole('region', { name: new RegExp(`${which} threshold`) })

/** No sideways scrolling anywhere. */
export async function expectFits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
}

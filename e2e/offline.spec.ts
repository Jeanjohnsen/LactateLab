import { expect, test } from '@playwright/test'
import { CYCLING, enter, threshold } from './helpers'

test('works without a network after the first visit', async ({ page, context }) => {
  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.goto('./')
  await enter(page, 'Cycling', 'power', CYCLING)
  await expect(threshold(page, 'Second').getByText(/^Likely/)).toBeVisible()
  await page.getByRole('link', { name: 'Report to print' }).click()
  await expect(page.getByRole('heading', { name: 'In short' })).toBeVisible()
})

test('asks no other server for anything, and could not if it tried', async ({ page, baseURL }) => {
  const outside: string[] = []
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL!) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url())
  })
  await page.goto('./')
  await enter(page, 'Cycling', 'power', CYCLING)
  await page.getByRole('button', { name: 'Save to library' }).click()
  for (const name of ['Test day', 'Compare', 'Library']) await page.getByRole('link', { name }).click()
  expect(outside).toEqual([])
  expect(await page.evaluate(() => fetch('https://example.com/').then(() => 'sent', () => 'blocked'))).toBe('blocked')
})

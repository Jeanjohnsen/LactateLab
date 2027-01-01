import { afterEach, expect, it, vi } from 'vitest'
import { language, setLanguage, t, type Language } from '.'

afterEach(() => {
  vi.restoreAllMocks()
  setLanguage('en')
})

const browser = (name: string) => vi.spyOn(navigator, 'language', 'get').mockReturnValue(name)

it('follows a Danish browser until someone chooses', () => {
  for (const name of ['da', 'da-DK', 'DA-dk']) {
    browser(name)
    setLanguage(null)
    expect(language).toBe('da')
  }
  setLanguage('en')
  expect(language).toBe('en')
})
it('is English in any other browser, and when the saved choice makes no sense', () => {
  for (const name of ['en-GB', 'sv-SE', 'dav-KE', '']) {
    browser(name)
    setLanguage(null)
    expect(language).toBe('en')
  }
  setLanguage('toString' as Language)
  expect(language).toBe('en')
})
it('tells the browser which language the page is in', () => {
  setLanguage('da')
  expect(document.documentElement.lang).toBe('da')
  expect(document.title).toBe(t.pageTitle)
  expect(t.nav.library).toBe('Bibliotek')
})

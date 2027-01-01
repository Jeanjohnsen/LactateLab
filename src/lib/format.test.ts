import { afterEach, describe, expect, it } from 'vitest'
import { METHODS } from 'lactatelab'
import { setLanguage } from '@/i18n'
import { dateText, difference, editable, methodName, mmol, parse, percent, range, shortSource, signed, withUnit } from './format'

const watts = { sport: 'cycling', running: 'pace' } as const
const pace = { sport: 'running', running: 'pace' } as const
const mile = { sport: 'running', running: 'pace-mile' } as const
const speed = { sport: 'running', running: 'speed' } as const

it('writes an effort the way the sport does', () => {
  expect(withUnit(268.4, watts)).toBe('268 W')
  expect(withUnit(15, pace)).toBe('4:00 /km')
  expect(withUnit(15, mile)).toBe('6:26 /mi')
  expect(withUnit(15.24, speed)).toBe('15.2 km/h')
  expect(range(14, 15, pace)).toBe('4:17 to 4:00 /km')
})
it('reads back what it shows', () => {
  for (const [v, u] of [[210, watts], [15, pace], [13.7, speed]] as const) expect(parse(editable(v, u), u)).toBeCloseTo(v, 1)
})
it('says which way a pace moved', () => {
  expect(difference(14, 15, pace)).toMatch(/17 s/)
  expect(difference(14, 15, pace)).toMatch(/faster/)
  expect(difference(15, 14, pace)).toMatch(/slower/)
  expect(difference(260, 272, watts)).toBe('+12 W')
  expect(difference(260, 248, watts)).toBe('\u221212 W')
  expect(signed(0.04, 1)).toBe('0.0')
})
it('has a short source with a year for every method', () => {
  for (const m of Object.values(METHODS)) expect(shortSource(m.reference.text)).toMatch(/^[A-Z].+, (19|20)\d\d$/)
})

describe('in Danish', () => {
  afterEach(() => setLanguage('en'))

  it('writes decimals with a comma, and reads them back', () => {
    setLanguage('da')
    expect(mmol(2.64)).toBe('2,6')
    expect(withUnit(15.24, speed)).toBe('15,2 km/t')
    expect(range(260, 282, watts)).toBe('260 til 282 watt')
    expect(difference(14, 15.5, speed)).toBe('+1,5 km/t')
    expect(difference(14, 15, pace)).toBe('17 sek/km hurtigere')
    expect(signed(-0.34, 1)).toBe('\u22120,3')
    expect(percent(0.07)).toBe('7\u00a0%')
    for (const [v, u, text] of [[212.5, watts, '212,5'], [13.7, speed, '13,7'], [15, pace, '4:00']] as const) {
      expect(editable(v, u)).toBe(text)
      expect(parse(text, u)).toBeCloseTo(v, 5)
    }
  })
  it('writes dates and method names the Danish way', () => {
    setLanguage('da')
    expect(dateText('2026-10-03')).toBe('3. oktober 2026')
    expect(methodName('baseline_plus')).toBe('Hvile + 0,5')
    expect(methodName('dmax')).toBe('Dmax')
  })
})

import { expect, it } from 'vitest'
import { METHODS } from 'lactatelab'
import { difference, editable, parse, range, shortSource, signed, withUnit } from './format'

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

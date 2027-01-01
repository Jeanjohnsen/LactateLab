import { afterEach, describe, expect, it } from 'vitest'
import { analyse, type VerdictReason } from 'lactatelab'
import { setLanguage, t } from '@/i18n'
import { sayIn } from '@/lib/format'
import { exampleCycling } from '@/state/examples'
import { toStepTest } from '@/state/session'

const watts = sayIn({ sport: 'cycling', running: 'pace' })
const pace = sayIn({ sport: 'running', running: 'pace' })
const speed = sayIn({ sport: 'running', running: 'speed' })
/** Danish keeps the number and its % on one line with a fixed space. */
const sentence = (r: VerdictReason, say: typeof watts) => t.reason(r, say, []).replaceAll('\u00a0', ' ')
const wide = (below: number, above: number): VerdictReason => ({ code: 'wide-interval', share: (below + above) / 2, below, above })

afterEach(() => setLanguage('en'))

describe('how far off a threshold could be', () => {
  it('names both sides when they differ', () => {
    expect(sentence(wide(0.276, 0.079), watts)).toBe('It could be up to 28% lower or 8% higher from the samples alone.')
    setLanguage('da')
    expect(sentence(wide(0.276, 0.079), watts)).toBe(
      'Usikkerheden i prøverne betyder, at den kan ligge op til 28 % lavere eller 8 % højere.')
  })
  it('stays short when they are the same', () => {
    expect(sentence(wide(0.051, 0.048), watts)).toBe('It could be 5% higher or lower from the samples alone.')
    setLanguage('da')
    expect(sentence(wide(0.051, 0.048), watts)).toBe('Usikkerheden i prøverne betyder, at den kan ligge 5 % højere eller lavere.')
  })
  it('leaves out a side that is nothing', () => {
    expect(sentence(wide(0.12, 0.002), watts)).toBe('It could be up to 12% lower from the samples alone.')
    expect(sentence(wide(0, 0.12), watts)).toBe('It could be up to 12% higher from the samples alone.')
    setLanguage('da')
    expect(sentence(wide(0.12, 0.002), watts)).toBe('Usikkerheden i prøverne betyder, at den kan ligge op til 12 % lavere.')
  })
  it('says slower and faster about a pace, where a lower number is a harder effort', () => {
    expect(sentence(wide(0.11, 0.035), pace)).toBe('It could be up to 11% slower or 4% faster from the samples alone.')
    expect(sentence(wide(0.11, 0.035), speed)).toContain('11% lower or 4% higher')
    setLanguage('da')
    expect(sentence(wide(0.11, 0.035), pace)).toBe(
      'Usikkerheden i prøverne betyder, at den kan være op til 11 % langsommere eller 4 % hurtigere.')
    expect(sentence(wide(0.05, 0.05), pace)).toBe('Usikkerheden i prøverne betyder, at den kan være 5 % hurtigere eller langsommere.')
  })
  it('fits the range shown above it on the first screen', () => {
    const { lt1, verdicts } = analyse(toStepTest(exampleCycling()))
    const r = verdicts.lt1.reasons.find((r) => r.code === 'wide-interval')!
    expect(lt1!.intensity! * (1 - r.below)).toBeCloseTo(lt1!.interval!.low)
    expect(lt1!.intensity! * (1 + r.above)).toBeCloseTo(lt1!.interval!.high)
    expect(r.share).toBeCloseTo((r.below + r.above) / 2)
  })
})

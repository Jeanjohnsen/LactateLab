// Our numbers against those lactater 1.0 publishes. Every difference is listed here and explained in docs/methods.md.
import { describe, expect, it } from 'vitest'
import { analyse, type Analysis, type MethodId } from '../src/index.ts'
import { demo, demoExpected, demoHeartRate, edgeCases, noRest } from './fixtures/lactater.ts'

const run = (test: typeof demo) => analyse(test, { uncertainty: false })
const find = (a: Analysis, id: string) => a.thresholds.find((t) => t.method === id)!

describe('lactater demo data', () => {
  const result = run(demo)
  it.each(Object.entries(demoExpected))('%s is the same to the rounded watt', (id, [watts, lactate]) => {
    const t = find(result, id)
    expect(Math.abs(t.intensity! - watts)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(t.lactate! - lactate)).toBeLessThanOrEqual(0.051)
  })
  it('covers every method we have', () => {
    expect(Object.keys(demoExpected).sort()).toEqual(result.thresholds.map((t) => t.method).sort())
  })
  it.each(Object.entries(demoHeartRate))('heart rate at %s is within 1 bpm', (id, bpm) => {
    expect(Math.abs(find(result, id).heartRate! - bpm)).toBeLessThanOrEqual(1)
  })
})

describe('lactater demo data without the rest sample', () => {
  const result = run(noRest.test)
  it.each(Object.entries(noRest.expected))('%s', (id, [watts]) => {
    expect(Math.abs(find(result, id).intensity! - watts)).toBeLessThanOrEqual(0.5)
  })
  it('says the baseline is the first stage', () => expect(result.baseline).toEqual({ value: 0.98, source: 'first-stage' }))
})

describe.each(Object.entries(edgeCases))('lactater edge case: %s', (_name, { test, expected, tolerance }) => {
  const result = run(test)
  it.each(Object.entries(expected))('%s', (id, [intensity]) => {
    expect(Math.abs(find(result, id).intensity! - intensity)).toBeLessThanOrEqual(tolerance)
  })
})

describe('where we differ on purpose', () => {
  it('a turn point must turn upward: none on a plateau (lactater gives 335 W)', () => {
    const t = find(run(edgeCases.plateau.test), 'ltp2' satisfies MethodId)
    expect(t.intensity).toBeNull()
    expect(t.reason).toBe('not-convex')
  })
  it('turn points need seven stages (lactater accepts six)', () => {
    expect(find(run(edgeCases.earlyDip.test), 'ltp1').reason).toBe('too-few-stages')
  })
  it('the rest sample sets the baseline but never shapes the curve', () => {
    const a = find(run(demo), 'dmax').intensity
    const b = find(run({ ...demo, restLactate: 2.5 }), 'dmax').intensity
    expect(a).toBe(b)
  })
})

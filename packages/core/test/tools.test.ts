import { describe, expect, it } from 'vitest'
import {
  analyse, clock, compare, parseNumber, parseRunning, parseTable, runningText, splitSeconds, wattsFromSplit, zones,
  type StepTest,
} from '../src/index.ts'

/** The same athlete, `shift` watts fitter, going on until lactate passes 8. */
const build = (shift = 0, more: Partial<StepTest> = {}): StepTest => ({
  sport: 'cycling',
  restLactate: 1,
  stageMinutes: 4,
  stages: [100, 140, 180, 220, 260, 300, 340, 380, 420]
    .filter((v) => v - shift < 360)
    .map((v) => ({
      intensity: v,
      lactate: 1 + 8.6 * Math.exp((v - shift - 340) / 45),
      heartRate: Math.round(90 + (v - shift) * 0.28),
    })),
  ...more,
})
const pair = (a: StepTest, b: StepTest, o = {}) => compare({ test: a, analysis: analyse(a) }, { test: b, analysis: analyse(b) }, o)

describe('compare', () => {
  it('a test against itself is within the noise', () => {
    const c = pair(build(), build())
    expect(c.lt2).toMatchObject({ change: 0, verdict: 'within-noise' })
    expect(c.notes).toEqual([])
  })
  it('needs 1.645 x sqrt(2) x the test-retest variation when both tests are clean', () => {
    const c = pair(build(), build())
    expect(c.lt2.needed!).toBeGreaterThanOrEqual(1.645 * Math.SQRT2 * 0.051 - 1e-9)
  })
  it('a large gain counts, a small one does not', () => {
    expect(pair(build(), build(45)).lt2.verdict).toBe('higher')
    expect(pair(build(45), build()).lt2.verdict).toBe('lower')
    expect(pair(build(), build(10)).lt2.verdict).toBe('within-noise')
  })
  it('your own test-retest variation replaces the published one', () => {
    expect(pair(build(), build(), { retestCv: 20 }).lt2.needed!).toBeCloseTo(1.645 * Math.SQRT2 * 0.2, 6)
  })
  it('shows lactate and heart rate at the same effort', () => {
    const at = pair(build(), build(20)).sameEffort.find((s) => s.intensity === 260)!
    expect(at.lactate[1]).toBeLessThan(at.lactate[0])
    expect(at.heartRate![1]).toBeLessThan(at.heartRate![0])
  })
  it('refuses to compare sports and names what differs', () => {
    const c = pair(build(), { ...build(), sport: 'rowing', stageMinutes: 3 })
    expect(c.lt2.verdict).toBe('cannot-tell')
    expect(c.notes).toEqual(expect.arrayContaining(['different-sport', 'different-stage-length']))
  })
})

describe('zones', () => {
  const stages = build().stages
  it('five zones put the thresholds between 2 and 3 and between 3 and 4', () => {
    const z = zones({ model: 'five', sport: 'cycling', lt1: 200, lt2: 270, stages })!
    expect(z.map((v) => v.to)).toEqual([150, 200, 270, 305, null])
    expect(z[2].heartRateFrom).toBeCloseTo(146, 0)
  })
  it('three zones', () => {
    expect(zones({ model: 'three', sport: 'running', lt1: 12, lt2: 15, stages })!.map((z) => z.to)).toEqual([12, 15, null])
  })
  it('none without both thresholds, or in the wrong order', () => {
    expect(zones({ model: 'five', sport: 'cycling', lt1: null, lt2: 270, stages })).toBeNull()
    expect(zones({ model: 'three', sport: 'cycling', lt1: 280, lt2: 270, stages })).toBeNull()
    expect(zones({ model: 'coggan', sport: 'running', lt1: 12, lt2: 15, stages })).toBeNull()
  })
})

describe('units', () => {
  it('reads paces and speeds as typed', () => {
    expect(parseRunning('5:40', 'speed')).toBeCloseTo(3600 / 340, 9)
    expect(parseRunning('5.40', 'pace')).toBeCloseTo(3600 / 340, 9)
    expect(parseRunning('5,4', 'pace')).toBeCloseTo(3600 / 340, 9)
    expect(parseRunning('540', 'pace')).toBeCloseTo(3600 / 340, 9)
    expect(parseRunning('5', 'pace')).toBeCloseTo(12, 9)
    expect(parseRunning('10,5', 'speed')).toBe(10.5)
    expect(parseRunning('8:00', 'pace-mile')).toBeCloseTo(12.07, 2)
    for (const bad of ['', 'abc', '5:75', '5.75', '0']) expect(parseRunning(bad, 'pace')).toBeNull()
  })
  it('writes them back', () => {
    expect(runningText(3600 / 340, 'pace')).toBe('5:40')
    expect(runningText(12, 'speed')).toBe('12')
    expect(clock(239.7)).toBe('4:00')
  })
  it('converts rowing splits both ways', () => {
    expect(splitSeconds(202.5)).toBeCloseTo(120, 0)
    expect(wattsFromSplit(splitSeconds(250))).toBeCloseTo(250, 9)
  })
  it('numbers', () => {
    expect(parseNumber('1,2')).toBe(1.2)
    expect(parseNumber('1.2.3')).toBeNull()
  })
})

describe('pasting a table', () => {
  const plain = (text: string) => {
    const t = parseTable(text)
    return { rest: t.restLactate, rows: t.stages.map((s) => [Math.round(s.intensity * 100) / 100, s.lactate, s.heartRate]) }
  }
  const want = { rest: 0.9, rows: [[100, 1, 120], [150, 1.4, 140], [200, 2.8, 160]] }

  it.each([
    ['tabs from a spreadsheet', 'Watt\tLactate\tHR\nRest\t0.9\t\n100\t1\t120\n150\t1.4\t140\n200\t2.8\t160'],
    ['Danish file with semicolons', 'Effekt (W);Puls;Laktat (mmol/L)\n0;60;0,9\n100;120;1,0\n150;140;1,4\n200;160;2,8'],
    ['commas', 'power,lactate,heart_rate\n0,0.9,\n100,1.0,120\n150,1.4,140\n200,2.8,160'],
    ['spaces, no header', 'rest 0.9\n100 1.0 120\n150 1.4 140\n200 2.8 160'],
    ['decimal commas between spaces', 'hvile 0,9\n100 1,0 120\n150 1,4 140\n200 2,8 160'],
    ['heart rate before lactate, no header', '0 0.9\n100 120 1.0\n150 140 1.4\n200 160 2.8'],
    ['numbered stages', 'rest;0,9\n1;100;1,0;120\n2;150;1,4;140\n3;200;2,8;160'],
    ['units in the cells', 'Rest\t0.9 mmol/L\n100 W\t1.0 mmol/L\t120 bpm\n150 W\t1.4 mmol/L\t140 bpm\n200 W\t2.8 mmol/L\t160 bpm'],
  ])('%s', (_name, text) => expect(plain(text)).toEqual(want))

  it('paces make it running', () => {
    const t = parseTable('pace\tlactate\n5:00\t1.1\n4:30\t1.5\n4:00\t2.9')
    expect(t.sport).toBe('running')
    expect(t.stages.map((s) => Math.round(s.intensity * 100) / 100)).toEqual([12, 13.33, 15])
  })
  it('falling numbers without a header are paces too', () => {
    expect(parseTable('5.00 1.1\n4.30 1.5\n4.00 2.9').stages[1].intensity).toBeCloseTo(13.333, 3)
  })
  it('metres per second', () => expect(parseTable('m/s;lactate\n3;1\n4;2').stages[1].intensity).toBeCloseTo(14.4, 9))
  it('counts lines it could not read', () => {
    expect(parseTable('100 1.0\n150 1.4\nlegs felt heavy\n200 2.8').skipped).toBe(1)
    expect(parseTable('').stages).toEqual([])
    expect(parseTable('hello').stages).toEqual([])
  })
})

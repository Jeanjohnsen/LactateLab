import { describe, expect, it } from 'vitest'
import { analyse, cleanTest, METERS, METHOD_IDS, scatter, type Stage, type StepTest } from '../src/index.ts'

const stages = (x: number[], y: number[], hr?: number[]): Stage[] =>
  x.map((intensity, i) => ({ intensity, lactate: y[i], ...(hr && { heartRate: hr[i] }) }))
const cycling = (x: number[], y: number[], more: Partial<StepTest> = {}): StepTest => ({
  sport: 'cycling', restLactate: 1, stages: stages(x, y), ...more,
})
const X = [100, 140, 180, 220, 260, 300, 340]
const GOOD = [1, 1.1, 1.3, 1.8, 2.9, 5.2, 9.6]
const codes = (t: StepTest, o = {}) => analyse(t, { uncertainty: false, ...o }).checks.map((c) => c.code)

describe('putting a test in order', () => {
  it('sorts, averages repeats, and reads zero intensity as rest', () => {
    const c = cleanTest({ sport: 'cycling', stages: stages([200, 0, 100, 200], [3, 0.9, 1, 4]) })
    expect(c.rest).toBe(0.9)
    expect(c.stages).toEqual([{ intensity: 100, lactate: 1 }, { intensity: 200, lactate: 3.5 }])
  })
  it('counts started stages without a sample', () => {
    expect(cleanTest({ sport: 'cycling', stages: stages([100, 140], [1, NaN]) }).missing).toBe(1)
  })
  it('places an unfinished last stage by the minutes completed', () => {
    const c = cleanTest({ ...cycling(X, GOOD), stageMinutes: 4, lastStageMinutes: 3 })
    expect(c.stages.at(-1)!.intensity).toBe(330)
  })
  it('leaves the stage before alone when the unfinished one has no sample', () => {
    const c = cleanTest({ sport: 'cycling', stages: stages([100, 140, 180], [1, 2, NaN]), stageMinutes: 4, lastStageMinutes: 1 })
    expect(c.stages.at(-1)!.intensity).toBe(140)
  })
})

describe('numbers', () => {
  it('a straight Dmax: the point where a parabola is parallel to its chord is the middle', () => {
    const x = [0, 1, 2, 3, 4, 5, 6].map((v) => 100 + 20 * v)
    const r = analyse(cycling(x, x.map((v) => 1 + ((v - 100) / 40) ** 2)), { uncertainty: false })
    expect(r.thresholds.find((t) => t.method === 'dmax')!.intensity).toBeCloseTo(160, 6)
  })
  it('a fixed level is the last rise through it, not a fall at the start', () => {
    const r = analyse(cycling(X, [2.6, 1.6, 1.4, 1.8, 2.9, 5.2, 9.6]), { uncertainty: false })
    expect(r.thresholds.find((t) => t.method === 'fixed_2')!.intensity).toBeGreaterThan(200)
  })
  it('Modified Dmax starts at the stage before the first rise of 0.4', () => {
    const r = analyse(cycling(X, GOOD), { uncertainty: false })
    expect(r.lt2!.construction!.lines[0][0]).toEqual([180, 1.3])
  })
  it('gives the FatMax proxy its own field, away from the thresholds', () => {
    const r = analyse(cycling(X, GOOD), { uncertainty: false })
    expect(r.fatMaxProxy!.intensity).toBeGreaterThan(140)
    expect(r.fatMaxProxy!.intensity).toBeLessThan(r.lt2!.intensity!)
  })
})

describe('uncertainty', () => {
  const full = analyse(cycling(X, GOOD))
  it('gives the same interval every time', () => {
    expect(analyse(cycling(X, GOOD)).lt2!.interval).toEqual(full.lt2!.interval)
  })
  it('contains the threshold', () => {
    for (const t of full.thresholds) {
      if (t.intensity === null || !t.interval) continue
      expect(t.interval.low).toBeLessThanOrEqual(t.intensity)
      expect(t.interval.high).toBeGreaterThanOrEqual(t.intensity)
    }
  })
  it('is narrower with a laboratory analyser', () => {
    const width = (meter = METERS.handheld as typeof METERS.handheld | typeof METERS.laboratory) => {
      const i = analyse(cycling(X, GOOD), { meter }).lt1!.interval!
      return i.high - i.low
    }
    expect(width(METERS.laboratory)).toBeLessThan(0.7 * width())
  })
  it('does not trust a lucky fit: five stages on a perfect curve still get an interval', () => {
    const x = [100, 150, 200, 250, 300]
    const r = analyse(cycling(x, [1, 1.2, 1.9, 3.8, 8]))
    const i = r.lt2!.interval!
    expect((i.high - i.low) / r.lt2!.intensity!).toBeGreaterThan(0.04)
  })
  it('names the stage a threshold leans on and keeps the last one apart', () => {
    expect(full.lt2!.influence!.stage).toBeLessThan(X.length - 1)
    expect(full.lt2!.influence!.withoutLast).toBeLessThan(full.lt2!.intensity!)
  })
  it('only runs what it is asked to', () => {
    const r = analyse(cycling(X, GOOD), { methods: ['fixed_4'], lt1: 'baseline_plus', lt2: 'dmax' })
    expect(r.thresholds.map((t) => t.method).sort()).toEqual(['baseline_plus', 'dmax', 'fixed_4'])
    expect(METHOD_IDS).toHaveLength(16)
  })
  it('sees more scatter in a messier test', () => {
    expect(scatter(cycling(X, [1, 1.6, 1, 2.3, 2.4, 5.9, 9.2]))!).toBeGreaterThan(1.5 * scatter(cycling(X, GOOD))!)
  })
})

describe('checks', () => {
  it('a good test raises none', () => expect(codes(cycling(X, GOOD))).toEqual([]))
  it('too few stages', () => {
    const r = analyse(cycling([100, 150, 200], [1, 2, 4]))
    expect(r.checks[0]).toMatchObject({ code: 'too-few-stages', stages: 3, needed: 4 })
    expect(r.verdicts.lt2.grade).toBe('none')
    expect(r.lt2).toBeNull()
  })
  it('an empty test', () => expect(analyse({ sport: 'running', stages: [] }).lt1).toBeNull())
  it('a test that stopped at 3.4 mmol/L gives no Modified Dmax but keeps what reads a level', () => {
    const t = cycling([100, 140, 180, 220, 260, 280], [1, 1.1, 1.3, 1.8, 2.7, 3.4])
    expect(analyse(t).verdicts.lt2).toMatchObject({ grade: 'none', reasons: [{ reason: 'stopped-early' }] })
    expect(analyse(t, { lt2: 'fixed_3' }).verdicts.lt2.grade).not.toBe('none')
  })
  it('one sample that does not fit', () => {
    const r = analyse(cycling(X, [1, 1.1, 2.9, 1.8, 2.9, 5.2, 9.6]))
    expect(r.checks).toContainEqual(expect.objectContaining({ code: 'suspect-sample', intensity: 180, measured: 2.9 }))
    expect(r.verdicts.lt2.grade).not.toBe('firm')
  })
  it('a high start and an early dip', () => {
    expect(codes(cycling(X, [2.6, 1.6, 1.4, 1.8, 2.9, 5.2, 9.6]))).toEqual(expect.arrayContaining(['started-high', 'early-dip']))
  })
  it('a last stage that levels off', () => {
    expect(codes(cycling(X, [1, 1.1, 1.3, 1.8, 3.4, 6.6, 7.4]))).toContain('last-stage-flat')
  })
  it('short stages', () => {
    expect(codes({ ...cycling(X, GOOD), stageMinutes: 3 })).toContain('short-stages')
    expect(codes({ ...cycling(X, GOOD), stageMinutes: 5 })).not.toContain('short-stages')
  })
  it('a missing rest sample matters only to methods that use it', () => {
    const t = { ...cycling(X, GOOD), restLactate: undefined }
    expect(codes(t)).toContain('no-rest-sample')
    expect(codes(t, { lt1: 'log_log' })).not.toContain('no-rest-sample')
  })
  it('thresholds in the wrong order carry no conclusion', () => {
    const r = analyse(cycling(X, GOOD), { lt1: 'fixed_2', lt2: 'baseline_plus_15', uncertainty: false })
    expect(r.verdicts.lt1.grade).not.toBe('none')
    const crossed = analyse(cycling(X, GOOD, { restLactate: 3.5 }), { uncertainty: false })
    expect(crossed.checks[0].code).toBe('thresholds-crossed')
    expect(crossed.verdicts.lt1.grade).toBe('none')
  })
  it('never throws or returns nonsense on odd input', () => {
    const odd: StepTest[] = [
      cycling(X, X.map(() => 1)),
      cycling(X, [...GOOD].reverse()),
      cycling(X, X.map(() => 0)),
      cycling([100, 100.001, 100.002, 100.003, 100.004], [1, 2, 3, 4, 5]),
      cycling([1e-3, 1, 1e3, 1e6, 1e7], [1, 2, 3, 4, 5]),
      cycling([-50, NaN, 100, 150, 200, 250], [1, 1, 1, 2, 4, 8]),
    ]
    for (const t of odd) {
      const r = analyse(t, { replicates: 50 })
      for (const h of r.thresholds) {
        if (h.intensity === null) continue
        expect(Number.isFinite(h.intensity)).toBe(true)
        expect(h.intensity).toBeGreaterThanOrEqual(r.stages[0].intensity - 1e-6)
        expect(h.intensity).toBeLessThanOrEqual(r.stages.at(-1)!.intensity + 1e-6)
      }
    }
  })
})

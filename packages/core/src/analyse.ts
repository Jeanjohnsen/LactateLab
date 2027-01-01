import { Polynomial } from './curves.ts'
import { interpolate } from './linalg.ts'
import { DEFAULT_LT1, DEFAULT_LT2, METHOD_IDS, METHODS, Solver, type Solution } from './methods.ts'
import { meterSd, METERS, noiseFactor, oddest, resample } from './noise.ts'
import type {
  Analysis, AnalyseOptions, Baseline, Check, FittedCurve, Influence, MeterError, MethodId, Stage, StepTest, Threshold,
  Verdict, VerdictReason,
} from './types.ts'

/** Fewest stages for any analysis: a curve through three points fits everything. */
const MIN_STAGES = 4

const present = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v)

export interface CleanTest {
  stages: Stage[]
  rest: number | null
  /** Stages that were started but have no lactate value. */
  missing: number
}

/**
 * Put a test in order: drop what cannot be used, sort by intensity, average repeated samples, read a stage at zero
 * intensity as the rest sample, and place an unfinished last stage by the time completed (Kuipers et al., 2003).
 */
export function cleanTest(test: StepTest): CleanTest {
  let rest = present(test.restLactate) && test.restLactate > 0 ? test.restLactate : null
  let missing = 0
  const groups = new Map<number, Stage[]>()
  for (const s of test.stages) {
    if (!present(s.intensity) || s.intensity < 0) continue
    if (!present(s.lactate) || s.lactate <= 0) {
      if (s.intensity > 0) missing++
      continue
    }
    if (s.intensity === 0) {
      rest ??= s.lactate
      continue
    }
    groups.set(s.intensity, [...(groups.get(s.intensity) ?? []), s])
  }
  const mean = (values: (number | undefined)[]) => {
    const v = values.filter(present)
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined
  }
  const stages = [...groups.entries()]
    .sort(([a], [b]) => a - b)
    .map(([intensity, same]): Stage => {
      const stage: Stage = { intensity, lactate: mean(same.map((s) => s.lactate))! }
      const heartRate = mean(same.map((s) => s.heartRate))
      const rpe = mean(same.map((s) => s.rpe))
      if (heartRate !== undefined) stage.heartRate = heartRate
      if (rpe !== undefined) stage.rpe = rpe
      return stage
    })
  const { stageMinutes, lastStageMinutes } = test
  const n = stages.length
  // The minutes belong to the last stage started. Without a sample from it there is no stage here to move.
  const lastStarted = Math.max(...test.stages.map((s) => (present(s.intensity) ? s.intensity : 0)))
  if (n > 1 && stages[n - 1].intensity === lastStarted && present(stageMinutes) && present(lastStageMinutes) && lastStageMinutes > 0 && lastStageMinutes < stageMinutes) {
    const before = stages[n - 2].intensity
    const last = stages[n - 1]
    stages[n - 1] = { ...last, intensity: before + (last.intensity - before) * (lastStageMinutes / stageMinutes) }
  }
  return { stages, rest, missing }
}

/** A measured value (heart rate, RPE) at any intensity, read straight between the stages that have one. */
export function measuredAt(stages: Stage[], key: 'heartRate' | 'rpe' | 'lactate', intensity: number): number | null {
  const has = stages.filter((s) => present(s[key]))
  if (has.length < 2) return null
  return interpolate(has.map((s) => s.intensity), has.map((s) => s[key]!), intensity)
}

function describeCurve(c: Polynomial, x: number[], y: Float64Array): FittedCurve {
  const residuals = x.map((v, i) => y[i] - c.at(v))
  const mean = y.reduce((a, b) => a + b, 0) / y.length
  const total = y.reduce((a, b) => a + (b - mean) ** 2, 0)
  return {
    degree: c.d.degree,
    predict: (v) => c.at(v),
    slope: (v) => c.slope(v),
    residuals,
    leverage: c.d.projector.leverage,
    r2: total > 0 ? 1 - residuals.reduce((a, b) => a + b * b, 0) / total : 0,
    xMin: c.d.xMin,
    xMax: c.d.xMax,
    turns: c.turns(),
  }
}

/** Leave out one stage at a time and run the methods again. */
function influences(
  x: number[], y: Float64Array, baseline: number, baselineIsRest: boolean, full: Map<MethodId, Solution>,
): Map<MethodId, Influence> {
  const without = x.map((_, skip) => {
    const keep = (_v: number, i: number) => i !== skip
    const ys = y.filter(keep)
    return new Solver(x.filter(keep)).run(ys, baselineIsRest ? baseline : ys[0])
  })
  const out = new Map<MethodId, Influence>()
  for (const [id, { intensity }] of full) {
    if (intensity === null || x.length - 1 < METHODS[id].minStages) continue
    let worst: Influence = { stage: 0, without: intensity, share: 0, withoutLast: null }
    for (let i = 0; i < x.length - 1; i++) {
      const moved = without[i].solve(id).intensity
      const share = moved === null ? 1 : Math.abs(moved - intensity) / intensity
      if (share > worst.share) worst = { ...worst, stage: i, without: moved, share }
    }
    worst.withoutLast = without[x.length - 1].solve(id).intensity
    out.set(id, worst)
  }
  return out
}

/** A sample that disagrees with all the others by more than this many standard deviations is pointed out. */
const SUSPECT_Z = 3

function findChecks(
  test: StepTest, clean: CleanTest, baseline: Baseline | null, curve: Polynomial | null, meter: MeterError, usesBaseline: boolean,
): Check[] {
  const { stages, rest, missing } = clean
  const n = stages.length
  const checks: Check[] = []
  const y = stages.map((s) => s.lactate)
  if (n < MIN_STAGES) return [{ code: 'too-few-stages', severity: 'stop', stages: n, needed: MIN_STAGES }]
  if (n < 6) checks.push({ code: 'few-stages', severity: 'warn', stages: n })
  if (missing > 0) checks.push({ code: 'missing-samples', severity: 'note', count: missing })

  const peak = Math.max(...y)
  if (peak < 6) checks.push({ code: 'stopped-early', severity: peak < 4 ? 'stop' : 'warn', peak })

  const high = Math.max(y[0], rest ?? 0)
  if (high > 2) checks.push({ code: 'started-high', severity: 'warn', first: high, baseline: baseline?.value ?? null })

  const lowest = Math.min(...y)
  // Two samples of the same blood differ by more than this in one test out of twenty.
  const apart = 1.645 * Math.SQRT2 * meterSd(meter, lowest)
  if (y[0] - lowest > apart) checks.push({ code: 'early-dip', severity: 'warn', first: y[0], lowest })

  const rise = (y[n - 1] - y[n - 2]) / (stages[n - 1].intensity - stages[n - 2].intensity)
  const before = (y[n - 2] - y[n - 3]) / (stages[n - 2].intensity - stages[n - 3].intensity)
  if (y[n - 2] - y[n - 3] > 0.8 && rise < before / 2) {
    checks.push({ code: 'last-stage-flat', severity: 'warn', rise: y[n - 1] - y[n - 2], before: y[n - 2] - y[n - 3] })
  }

  const odd = oddest(stages.map((s) => s.intensity), y, meter)
  if (odd && odd.z > SUSPECT_Z) {
    const { intensity, lactate } = stages[odd.stage]
    checks.push({ code: 'suspect-sample', severity: 'warn', intensity, measured: lactate, expected: odd.expected })
  }
  const top = curve?.turns().find((v) => curve.bend(v) < 0 && v > (curve.d.xMin + curve.d.xMax) / 2)
  if (top !== undefined) checks.push({ code: 'curve-bends-back', severity: 'warn', at: top })

  if (usesBaseline && baseline?.source === 'first-stage') checks.push({ code: 'no-rest-sample', severity: 'note' })
  if (present(test.stageMinutes) && test.stageMinutes > 0 && test.stageMinutes < 4) {
    checks.push({ code: 'short-stages', severity: test.stageMinutes < 3 ? 'warn' : 'note', minutes: test.stageMinutes })
  }
  return checks
}

/** Limits for the grade, as a share of the threshold. 4% is 10 W at 250 W, or 9 s/km at 4:00/km. */
export const GRADE_LIMITS = { firm: 0.04, fair: 0.1, influenceFirm: 0.05, influenceFair: 0.15 } as const

function judge(t: Threshold, checks: Check[], stages: number, crossed: boolean): Verdict {
  const info = METHODS[t.method]
  const has = <C extends Check['code']>(code: C) => checks.find((c): c is Extract<Check, { code: C }> => c.code === code)
  const early = has('stopped-early')
  if (t.intensity === null) return { grade: 'none', reasons: [{ code: 'no-answer', reason: t.reason ?? 'not-reached' }] }
  if (early?.severity === 'stop' && info.needsMaximal) {
    return { grade: 'none', reasons: [{ code: 'no-answer', reason: 'stopped-early' }] }
  }
  if (crossed) return { grade: 'none', reasons: [{ code: 'no-answer', reason: 'crossed' }] }

  const shaky: VerdictReason[] = []
  const fair: VerdictReason[] = []
  const half = t.interval ? (t.interval.high - t.interval.low) / 2 / t.intensity : null
  const wide = (share: number): VerdictReason => ({ code: 'wide-interval', share })
  if (half !== null && half > GRADE_LIMITS.fair) shaky.push(wide(half))
  else if (half !== null && half > GRADE_LIMITS.firm) fair.push(wide(half))
  if (t.interval && t.interval.failed > 0.5) return { grade: 'none', reasons: [{ code: 'often-fails', share: t.interval.failed }] }
  if (t.interval && t.interval.failed > 0.1) shaky.push({ code: 'often-fails', share: t.interval.failed })

  if (t.influence && t.influence.share > GRADE_LIMITS.influenceFirm) {
    const reason: VerdictReason = { code: 'one-stage', ...t.influence }
    ;(t.influence.share > GRADE_LIMITS.influenceFair ? shaky : fair).push(reason)
  }
  if (early && info.needsMaximal) shaky.push({ code: 'stopped-early', peak: early.peak })
  if (stages < 5) shaky.push({ code: 'few-stages', stages })
  else if (stages < 6) fair.push({ code: 'few-stages', stages })
  if (info.level === 'LT1' && has('started-high')) shaky.push({ code: 'started-high' })
  if (info.level === 'LT1' && has('early-dip')) fair.push({ code: 'early-dip' })
  if (info.needsMaximal && has('last-stage-flat')) fair.push({ code: 'last-stage-flat' })
  const suspect = has('suspect-sample')
  if (suspect) fair.push({ code: 'suspect-sample', intensity: suspect.intensity })
  return { grade: shaky.length ? 'shaky' : fair.length ? 'fair' : 'firm', reasons: [...shaky, ...fair] }
}

/** Everything the samples of one step test can say. */
export function analyse(test: StepTest, options: AnalyseOptions = {}): Analysis {
  const lt1Id = options.lt1 ?? DEFAULT_LT1
  const lt2Id = options.lt2 ?? DEFAULT_LT2
  const meter = options.meter ?? METERS.handheld
  const level = options.level ?? 0.9
  const ids = METHOD_IDS.filter((id) => !options.methods || options.methods.includes(id) || id === lt1Id || id === lt2Id)
  const clean = cleanTest(test)
  const { stages, rest } = clean
  const x = stages.map((s) => s.intensity)
  const y = Float64Array.from(stages, (s) => s.lactate)
  const baseline: Baseline | null =
    rest !== null ? { value: rest, source: 'rest' } : stages.length ? { value: y[0], source: 'first-stage' } : null

  if (stages.length < MIN_STAGES || !baseline) {
    const verdict = (): Verdict => ({ grade: 'none', reasons: [{ code: 'no-answer', reason: 'too-few-stages' }] })
    return {
      sport: test.sport, stages, baseline, curve: null, thresholds: [], lt1: null, lt2: null, fatMaxProxy: null,
      verdicts: { lt1: verdict(), lt2: verdict() }, checks: findChecks(test, clean, baseline, null, meter, false), level,
    }
  }

  const solver = new Solver(x)
  const curve = new Polynomial(solver.polynomial!, y)
  const run = solver.run(y, baseline.value)
  const solutions = new Map(ids.map((id) => [id, run.solve(id)]))
  const uncertain = options.uncertainty ?? true
  const intervals = uncertain
    ? resample({
        solver, y, curve, meter, level, methods: ids,
        baseline: baseline.value,
        baselineIsRest: baseline.source === 'rest',
        replicates: options.replicates ?? 400,
        seed: options.seed ?? 1,
      })
    : null
  const moved = uncertain ? influences(x, y, baseline.value, baseline.source === 'rest', solutions) : null

  const thresholds = ids.map((id): Threshold => {
    const s = solutions.get(id)!
    const t: Threshold = {
      method: id,
      level: METHODS[id].level,
      intensity: s.intensity,
      lactate: s.lactate,
      heartRate: s.intensity === null ? null : measuredAt(stages, 'heartRate', s.intensity),
      rpe: s.intensity === null ? null : measuredAt(stages, 'rpe', s.intensity),
    }
    if (s.reason) t.reason = s.reason
    if (s.construction) t.construction = s.construction
    if (s.intensity !== null) {
      const interval = intervals?.get(id)
      // The middle of the re-sampled answers can miss a threshold near the end of the test; always include it.
      if (interval) t.interval = { ...interval, low: Math.min(interval.low, s.intensity), high: Math.max(interval.high, s.intensity) }
      const influence = moved?.get(id)
      if (influence) t.influence = influence
    }
    return t
  })
  const lt1 = thresholds.find((t) => t.method === lt1Id)!
  const lt2 = thresholds.find((t) => t.method === lt2Id)!
  const crossed = lt1.intensity !== null && lt2.intensity !== null && lt1.intensity >= lt2.intensity
  const usesBaseline = [lt1Id, lt2Id].some((id) => id.startsWith('baseline_plus'))
  const checks = findChecks(test, clean, baseline, curve, meter, usesBaseline)
  if (crossed) checks.unshift({ code: 'thresholds-crossed', severity: 'stop' })
  const ratio = run.solve('lt_ratio')
  return {
    sport: test.sport, stages, baseline, thresholds, lt1, lt2, checks, level,
    curve: describeCurve(curve, x, y),
    fatMaxProxy: ratio.intensity === null ? null : { intensity: ratio.intensity, lactate: ratio.lactate! },
    verdicts: { lt1: judge(lt1, checks, stages.length, crossed), lt2: judge(lt2, checks, stages.length, crossed) },
  }
}

/** How noisy this test is compared with the meter's published error: 1 means as expected. */
export function scatter(test: StepTest, meter: MeterError = METERS.handheld): number | null {
  const { stages } = cleanTest(test)
  if (stages.length < 5) return null
  const x = stages.map((s) => s.intensity)
  const y = stages.map((s) => s.lactate)
  const solver = new Solver(x)
  return noiseFactor(solver, new Polynomial(solver.polynomial!, y), y, meter).factor
}

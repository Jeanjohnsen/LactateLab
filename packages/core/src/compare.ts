import { measuredAt } from './analyse.ts'
import { METHODS } from './methods.ts'
import type { Analysis, Level, StepTest, Threshold } from './types.ts'

export type ChangeVerdict = 'higher' | 'lower' | 'within-noise' | 'cannot-tell'

export interface Change {
  level: Level
  before: Threshold | null
  after: Threshold | null
  /** After minus before, in intensity. */
  change: number | null
  share: number | null
  /** The smallest change that stands out from noise, as a share of the first threshold. */
  needed: number | null
  low: number | null
  high: number | null
  verdict: ChangeVerdict
  /** True when a noisy test, not normal day-to-day variation, sets the limit. */
  limitedByTest: boolean
}

export interface SameEffort {
  intensity: number
  lactate: [before: number, after: number]
  heartRate: [before: number, after: number] | null
}

export type CompareNote = 'different-sport' | 'different-method' | 'different-stage-length' | 'different-steps' | 'different-start'

export interface Comparison {
  lt1: Change
  lt2: Change
  sameEffort: SameEffort[]
  notes: CompareNote[]
}

export interface CompareOptions {
  /** Your own test-retest variation in percent, when you have measured it. Replaces the published one. */
  retestCv?: number
}

/** 90% in both directions, the same level as the intervals on a single test. */
const Z = 1.645

/**
 * A change counts when it is larger than two tests of an unchanged athlete would differ: 1.645 x sqrt(se1² + se2²).
 * Each error is the published test-retest variation of the method, or the sampling error of that very test when that
 * is larger, so a poor test can never turn noise into progress.
 */
function change(level: Level, before: Analysis, after: Analysis, own?: number): Change {
  const key = level === 'LT1' ? 'lt1' : 'lt2'
  const a = before[key]
  const b = after[key]
  const nothing: Change = {
    level, before: a, after: b, change: null, share: null, needed: null, low: null, high: null,
    verdict: 'cannot-tell', limitedByTest: false,
  }
  if (!a || !b || a.intensity === null || b.intensity === null || a.method !== b.method) return nothing
  if (before.sport !== after.sport) return nothing
  const known = (own ?? METHODS[a.method].retestCv) / 100
  const error = (t: Threshold) => Math.max(known, (t.interval?.sd ?? 0) / t.intensity!)
  const ea = error(a)
  const eb = error(b)
  const needed = Z * Math.hypot(ea, eb)
  const d = b.intensity - a.intensity
  const share = d / a.intensity
  const unusable = before.verdicts[key].grade === 'none' || after.verdicts[key].grade === 'none'
  return {
    level, before: a, after: b, change: d, share, needed,
    low: d - needed * a.intensity,
    high: d + needed * a.intensity,
    verdict: unusable ? 'cannot-tell' : Math.abs(share) <= needed ? 'within-noise' : share > 0 ? 'higher' : 'lower',
    limitedByTest: Math.max(ea, eb) > known * 1.2,
  }
}

export function compare(
  before: { test: StepTest; analysis: Analysis }, after: { test: StepTest; analysis: Analysis }, options: CompareOptions = {},
): Comparison {
  const a = before.analysis
  const b = after.analysis
  const notes: CompareNote[] = []
  if (a.sport !== b.sport) notes.push('different-sport')
  if (a.lt1?.method !== b.lt1?.method || a.lt2?.method !== b.lt2?.method) notes.push('different-method')
  const minutes = [before.test.stageMinutes, after.test.stageMinutes]
  if (minutes[0] && minutes[1] && minutes[0] !== minutes[1]) notes.push('different-stage-length')
  const step = (t: Analysis) => (t.stages.length > 1 ? t.stages[1].intensity - t.stages[0].intensity : 0)
  if (Math.abs(step(a) - step(b)) > 0.1 * Math.max(step(a), step(b))) notes.push('different-steps')
  const first = (t: Analysis) => t.stages[0]?.intensity ?? 0
  if (Math.abs(first(a) - first(b)) > 0.1 * Math.max(first(a), first(b))) notes.push('different-start')

  const sameEffort: SameEffort[] = []
  if (a.sport === b.sport) {
    for (const s of b.stages) {
      const lactate = measuredAt(a.stages, 'lactate', s.intensity)
      if (lactate === null) continue
      const hr = measuredAt(a.stages, 'heartRate', s.intensity)
      sameEffort.push({
        intensity: s.intensity,
        lactate: [lactate, s.lactate],
        heartRate: hr !== null && s.heartRate !== undefined ? [hr, s.heartRate] : null,
      })
    }
  }
  return { lt1: change('LT1', a, b, options.retestCv), lt2: change('LT2', a, b, options.retestCv), sameEffort, notes }
}

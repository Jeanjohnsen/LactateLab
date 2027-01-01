// The domain model. Plain data only: no text in any language, no UI, no I/O.

export type Sport = 'cycling' | 'running' | 'rowing'

export interface Stage {
  /** Watts for cycling and rowing, km/h for running. Higher is harder. */
  intensity: number
  /** Blood lactate at the end of the stage, mmol/L. */
  lactate: number
  /** Heart rate at the end of the stage, bpm. */
  heartRate?: number
  /** Rating of perceived exertion, on whatever scale was used. */
  rpe?: number
}

export interface StepTest {
  sport: Sport
  stages: Stage[]
  /** Lactate at rest, before the first stage. Used as the baseline when present. */
  restLactate?: number
  /** Planned minutes per stage. */
  stageMinutes?: number
  /** Minutes completed of the last stage, when it was cut short. */
  lastStageMinutes?: number
}

export type Level = 'LT1' | 'LT2'

export type MethodId =
  | 'baseline_plus'
  | 'baseline_plus_1'
  | 'log_log'
  | 'lt_ratio'
  | 'ltp1'
  | 'fixed_2'
  | 'mod_dmax'
  | 'dmax'
  | 'exp_dmax'
  | 'log_poly_dmax'
  | 'log_exp_dmax'
  | 'iat'
  | 'ltp2'
  | 'baseline_plus_15'
  | 'fixed_3'
  | 'fixed_4'

/** Why a method gave no threshold. */
export type NoAnswer =
  | 'too-few-stages'
  | 'not-reached'
  | 'below-first-stage'
  | 'no-first-rise'
  | 'lines-cross-outside'
  | 'not-convex'

/** What the method drew to find its threshold, in intensity and lactate. */
export interface Construction {
  /** The curve the method read its answer from. */
  curve: 'cubic' | 'exponential' | 'spline' | 'none'
  /** Straight pieces, each from one point to the next. */
  lines: [number, number][][]
}

export interface Threshold {
  method: MethodId
  level: Level
  /** Null when the method has no answer for this test. */
  intensity: number | null
  /** Lactate on the method's own curve or lines. */
  lactate: number | null
  heartRate: number | null
  rpe: number | null
  reason?: NoAnswer
  construction?: Construction
  /** Present when uncertainty was computed and the interval is meaningful. */
  interval?: Interval
  /** How far the threshold moves when one stage is left out. */
  influence?: Influence
}

export interface Interval {
  low: number
  high: number
  /** Standard deviation of the re-sampled thresholds. */
  sd: number
  /** Share of re-sampled tests in which the method found no threshold. */
  failed: number
}

export interface Influence {
  /** The stage, other than the last, whose absence moves the threshold most. */
  stage: number
  /** The threshold without it; null when the method then has no answer. */
  without: number | null
  /** The move as a share of the threshold; 1 when the method then has no answer. */
  share: number
  /**
   * The threshold without the last stage. Kept apart because methods of the Dmax family lean on the last stage by
   * design: leaving it out asks what the test would have shown had the athlete stopped one stage earlier.
   */
  withoutLast: number | null
}

export interface Baseline {
  value: number
  source: 'rest' | 'first-stage'
}

/** A stand-in for the intensity of highest fat burning. Measuring that takes breath analysis, not lactate. */
export interface FatMaxProxy {
  intensity: number
  lactate: number
}

export interface FittedCurve {
  degree: number
  predict: (x: number) => number
  slope: (x: number) => number
  residuals: number[]
  leverage: number[]
  r2: number
  xMin: number
  xMax: number
  /** Where the curve turns inside the tested range, ascending. Empty when it only rises or only falls. */
  turns: number[]
}

export type Grade = 'firm' | 'fair' | 'shaky' | 'none'

export type Check =
  | { code: 'too-few-stages'; severity: 'stop'; stages: number; needed: number }
  | { code: 'few-stages'; severity: 'warn'; stages: number }
  | { code: 'missing-samples'; severity: 'note'; count: number }
  | { code: 'stopped-early'; severity: 'stop' | 'warn'; peak: number }
  | { code: 'started-high'; severity: 'warn'; first: number; baseline: number | null }
  | { code: 'early-dip'; severity: 'warn'; first: number; lowest: number }
  | { code: 'last-stage-flat'; severity: 'warn'; rise: number; before: number }
  | { code: 'suspect-sample'; severity: 'warn'; intensity: number; measured: number; expected: number }
  | { code: 'curve-bends-back'; severity: 'warn'; at: number }
  | { code: 'thresholds-crossed'; severity: 'stop' }
  | { code: 'no-rest-sample'; severity: 'note' }
  | { code: 'short-stages'; severity: 'warn' | 'note'; minutes: number }

export interface Verdict {
  grade: Grade
  reasons: VerdictReason[]
}

export type VerdictReason =
  | { code: 'no-answer'; reason: NoAnswer | 'stopped-early' | 'crossed' }
  /** How far the range reaches below and above the threshold, and half its width, all as shares of the threshold. */
  | { code: 'wide-interval'; share: number; below: number; above: number }
  | { code: 'often-fails'; share: number }
  | { code: 'one-stage'; stage: number; without: number | null; share: number }
  | { code: 'few-stages'; stages: number }
  | { code: 'stopped-early'; peak: number }
  | { code: 'started-high' }
  | { code: 'early-dip' }
  | { code: 'last-stage-flat' }
  | { code: 'suspect-sample'; intensity: number }

/** The random error of a lactate meter: sd = sqrt(constant² + (proportional x lactate)²). */
export interface MeterError {
  constant: number
  proportional: number
}

export interface AnalyseOptions {
  lt1?: MethodId
  lt2?: MethodId
  /** Defaults to a hand-held meter. */
  meter?: MeterError
  /** Skip the intervals and the leave-one-out runs. */
  uncertainty?: boolean
  /** Methods to run. Defaults to all. The chosen pair is always included. */
  methods?: MethodId[]
  /** Number of re-sampled tests. */
  replicates?: number
  /** Coverage of the interval, 0 to 1. */
  level?: number
  seed?: number
}

export interface Analysis {
  sport: Sport
  /** The stages used: valid, sorted, duplicates averaged, last stage time-weighted. */
  stages: Stage[]
  baseline: Baseline | null
  curve: FittedCurve | null
  thresholds: Threshold[]
  lt1: Threshold | null
  lt2: Threshold | null
  verdicts: { lt1: Verdict; lt2: Verdict }
  /** Where lactate per unit of intensity is lowest: about where fat burning peaks (Achten and Jeukendrup, 2004). */
  fatMaxProxy: FatMaxProxy | null
  checks: Check[]
  level: number
}

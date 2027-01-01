// What a lactate reading is worth, and the re-sampling that carries it through to the thresholds.

import { METHOD_IDS, type Solver } from './methods.ts'
import { Exponential, exponentialDesign, Polynomial, polynomialDesign } from './curves.ts'
import type { Interval, MeterError, MethodId } from './types.ts'

/**
 * Random error of one lactate sample in a step test, as sd = sqrt(constant² + (proportional x lactate)²).
 *
 * The meters themselves are better than this. Hand-held: Mentzoni et al. (2024, doi:10.1007/s00421-024-05572-6) found a
 * residual sd of 0.15 to 0.22 mmol/L for four meters between 0.9 and 4.9 mmol/L; Bonaventura et al. (2015, PMC4306774)
 * about 0.1 mmol/L at low and 0.4 at high concentrations. Laboratory: 0.06 between two analysers (Mentzoni et al.).
 * With 0.10 and 5%, and 0.04 and 2%, the samples of 292 published step tests scattered 1.3 to 1.8 times as much as
 * assumed, and samples from two fingers in one laboratory analyser differed about twice as much up to 8 mmol/L. The
 * values are therefore 1.5 and 2 times those. See scripts/validate.ts and "The error of the samples" in docs/methods.md.
 */
export const METERS = {
  handheld: { constant: 0.15, proportional: 0.075 },
  laboratory: { constant: 0.08, proportional: 0.04 },
} as const satisfies Record<string, MeterError>

export function meterSd(meter: MeterError, lactate: number): number {
  return Math.hypot(meter.constant, meter.proportional * Math.max(0, lactate))
}

/** Small seeded generator (mulberry32), so the same test always shows the same interval. */
export function random(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function normals(next: () => number): () => number {
  return () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next())
}

/** How many samples' worth of trust the assumed error gets against the scatter of this one test. */
const PRIOR_DF = 4

/**
 * How much noisier (above 1) or cleaner (below 1) this test is than the meter alone would make it. A step test leaves
 * one to five degrees of freedom, far too few to estimate an error from the scatter alone, so the scatter only moves
 * the assumed error up or down.
 *
 * Lactate does not follow a cubic exactly. Where an exponential curve fits better the scatter is taken from that one,
 * so that the shape of the curve is not mistaken for noise.
 */
export function noiseFactor(solver: Solver, curve: Polynomial, y: ArrayLike<number>, meter: MeterError) {
  const n = solver.x.length
  const scatter = (at: (x: number) => number) => {
    let sum = 0
    for (let i = 0; i < n; i++) sum += ((y[i] - at(solver.x[i])) / meterSd(meter, at(solver.x[i]))) ** 2
    return sum
  }
  let df = n - curve.d.degree - 1
  let sum = scatter((x) => curve.at(x))
  const exponential = n > 4 && solver.exponential ? Exponential.fit(solver.exponential, y) : null
  if (exponential) {
    const other = scatter((x) => exponential.at(x))
    if (other / (n - 3) < sum / df) {
      sum = other
      df = n - 3
    }
  }
  return { factor: Math.sqrt((PRIOR_DF + sum) / (PRIOR_DF + df)), df: PRIOR_DF + df }
}

/**
 * The sample that fits worst with all the others, in standard deviations. Each sample is predicted from the rest by
 * two different curves, and counts as odd only when it disagrees with both.
 */
export function oddest(x: number[], y: ArrayLike<number>, meter: MeterError): { stage: number; z: number; expected: number } | null {
  const n = x.length
  if (n < 6) return null
  let worst = { stage: -1, z: 0, expected: 0 }
  // The ends cannot be predicted from the others, only extrapolated to.
  for (let i = 1; i < n - 1; i++) {
    const xs = x.filter((_, k) => k !== i)
    const ys = Array.from(y).filter((_, k) => k !== i)
    const poly = polynomialDesign(xs)
    const expo = exponentialDesign(xs)
    const curves = [poly && new Polynomial(poly, ys), expo && Exponential.fit(expo, ys)].filter((c) => c !== null)
    let best = { z: Infinity, expected: 0 }
    for (const c of curves) {
      const expected = c.at(x[i])
      // The neighbours carry error too, and the curve between them is a guess: about as uncertain as a sample.
      const z = Math.abs(y[i] - expected) / (Math.SQRT2 * meterSd(meter, Math.max(expected, Math.min(...ys))))
      if (z < best.z) best = { z, expected }
    }
    if (Number.isFinite(best.z) && best.z > worst.z) worst = { stage: i, ...best }
  }
  return worst.stage < 0 ? null : worst
}

export interface ResampleInput {
  solver: Solver
  y: Float64Array
  curve: Polynomial
  baseline: number
  baselineIsRest: boolean
  meter: MeterError
  replicates: number
  level: number
  seed: number
  methods?: MethodId[]
}

/**
 * Repeat the test on paper: give every sample a new random error, run every method again, and keep the middle part of
 * the answers. The new samples are drawn around the measured ones. Drawing them around the smooth curve instead gave
 * the same coverage for most methods in simulation, but far too little for those that look at the early stages.
 */
export function resample(input: ResampleInput): Map<MethodId, Interval> {
  const { solver, y, curve, baseline, baselineIsRest, meter, replicates, level } = input
  const methods = input.methods ?? METHOD_IDS
  const n = y.length
  const { factor, df } = noiseFactor(solver, curve, y, meter)
  const sd = Float64Array.from(y, (v) => factor * meterSd(meter, v))
  const restSd = factor * meterSd(meter, baseline)
  const next = random(input.seed)
  const z = normals(next)
  const answers = new Map(methods.map((m) => [m, [] as number[]]))
  const sample = new Float64Array(n)
  for (let b = 0; b < replicates; b++) {
    // One spread per replicate (chi-square over its degrees of freedom) gives the heavier tails of few samples.
    let chi = 0
    for (let k = 0; k < df; k++) chi += z() ** 2
    const widen = Math.sqrt(df / Math.max(chi, 1e-6))
    for (let i = 0; i < n; i++) sample[i] = Math.max(0.1, y[i] + sd[i] * widen * z())
    const base = baselineIsRest ? Math.max(0.1, baseline + restSd * widen * z()) : sample[0]
    const run = solver.run(sample, base)
    for (const m of methods) {
      const at = run.solve(m).intensity
      if (at !== null) answers.get(m)!.push(at)
    }
  }
  const out = new Map<MethodId, Interval>()
  for (const [m, a] of answers) {
    if (a.length < replicates / 4) continue
    a.sort((p, q) => p - q)
    const at = (q: number) => a[Math.min(a.length - 1, Math.max(0, Math.round(q * (a.length - 1))))]
    const mean = a.reduce((s, v) => s + v, 0) / a.length
    const sdOut = Math.sqrt(a.reduce((s, v) => s + (v - mean) ** 2, 0) / (a.length - 1))
    out.set(m, { low: at((1 - level) / 2), high: at((1 + level) / 2), sd: sdOut, failed: 1 - a.length / replicates })
  }
  return out
}

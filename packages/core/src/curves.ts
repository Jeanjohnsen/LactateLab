// The three curves the methods read from. Each is split in two: what depends only on where the stages are (computed
// once) and what depends on the lactate values (computed again for every re-sampled test).

import { dot, goldenMin, projector, type Projector } from './linalg.ts'

/* ---- polynomial: Cheng et al. (1992), Bishop et al. (1998) used the third degree ---- */

export interface PolynomialDesign {
  degree: number
  projector: Projector
  middle: number
  scale: number
  xMin: number
  xMax: number
}

/** Third degree, or second with only four stages so that at least one degree of freedom is left. */
export function polynomialDesign(x: number[], maxDegree = 3): PolynomialDesign | null {
  const n = x.length
  if (n < 3) return null
  const degree = Math.min(maxDegree, n - 2)
  const xMin = x[0]
  const xMax = x[n - 1]
  const middle = (xMin + xMax) / 2
  const scale = (xMax - xMin) / 2
  if (!(scale > 0)) return null
  const u = x.map((v) => (v - middle) / scale)
  const p = projector(Array.from({ length: degree + 1 }, (_, k) => u.map((v) => v ** k)))
  return p && { degree, projector: p, middle, scale, xMin, xMax }
}

/** A polynomial c0 + c1 u + c2 u² + c3 u³ in u = (x - middle) / scale. */
export class Polynomial {
  readonly c: [number, number, number, number]
  readonly d: PolynomialDesign
  constructor(design: PolynomialDesign, y: ArrayLike<number>) {
    this.d = design
    const c: [number, number, number, number] = [0, 0, 0, 0]
    design.projector.weights.forEach((w, k) => (c[k] = dot(w, y)))
    this.c = c
  }
  at(x: number): number {
    const u = (x - this.d.middle) / this.d.scale
    const [a, b, c, d] = this.c
    return a + u * (b + u * (c + u * d))
  }
  slope(x: number): number {
    const u = (x - this.d.middle) / this.d.scale
    const [, b, c, d] = this.c
    return (b + u * (2 * c + u * 3 * d)) / this.d.scale
  }
  bend(x: number): number {
    const u = (x - this.d.middle) / this.d.scale
    return (2 * this.c[2] + 6 * this.c[3] * u) / this.d.scale ** 2
  }
  /** Every x where the slope equals `m`, ascending. Not limited to the tested range. */
  whereSlopeIs(m: number): number[] {
    const a = 3 * this.c[3]
    const b = 2 * this.c[2]
    const c = this.c[1] - m * this.d.scale
    const back = (u: number) => this.d.middle + u * this.d.scale
    if (Math.abs(a) < 1e-12 * (Math.abs(b) + Math.abs(c) + 1e-300)) return b === 0 ? [] : [back(-c / b)]
    const disc = b * b - 4 * a * c
    if (disc < 0) return []
    const q = -0.5 * (b + (b >= 0 ? 1 : -1) * Math.sqrt(disc))
    const roots = q === 0 ? [0] : [q / a, c / q]
    return roots.map(back).sort((p, r) => p - r)
  }
  /** Turning points strictly inside the tested range. */
  turns(): number[] {
    return this.whereSlopeIs(0).filter((x) => x > this.d.xMin && x < this.d.xMax)
  }
  /**
   * The last place where lactate rises through `target`. From there on it stays above it, so an early dip in lactate
   * cannot give a threshold at the bottom of the test.
   */
  lastRiseThrough(target: number): number | null {
    const { xMin, xMax } = this.d
    const edges = [xMin, ...this.turns(), xMax]
    for (let i = edges.length - 1; i > 0; i--) {
      let lo = edges[i - 1]
      let hi = edges[i]
      if (!(this.at(lo) <= target && this.at(hi) >= target)) continue
      for (let k = 0; k < 42; k++) {
        const mid = (lo + hi) / 2
        if (this.at(mid) < target) lo = mid
        else hi = mid
      }
      return (lo + hi) / 2
    }
    return null
  }
}

/* ---- exponential plus constant, a + b exp(c u): Hughson et al. (1987) ---- */

const EXP_RATES = Array.from({ length: 48 }, (_, i) => 0.05 * (40 / 0.05) ** (i / 47))

export interface ExponentialDesign {
  u: Float64Array
  /** For each trial rate, exp(c u) centred and scaled to length 1. */
  trial: Float64Array[]
  xMin: number
  span: number
}

function centredUnit(u: ArrayLike<number>, rate: number): { v: Float64Array; mean: number; length: number } {
  const n = u.length
  const v = new Float64Array(n)
  let mean = 0
  for (let i = 0; i < n; i++) mean += v[i] = Math.exp(rate * (u[i] - 1))
  mean /= n
  let ss = 0
  for (let i = 0; i < n; i++) {
    v[i] -= mean
    ss += v[i] * v[i]
  }
  const length = Math.sqrt(ss)
  for (let i = 0; i < n; i++) v[i] /= length
  return { v, mean, length }
}

export function exponentialDesign(x: number[]): ExponentialDesign | null {
  if (x.length < 4) return null
  const xMin = x[0]
  const span = x[x.length - 1] - xMin
  const u = Float64Array.from(x, (v) => (v - xMin) / span)
  return { u, trial: EXP_RATES.map((c) => centredUnit(u, c).v), xMin, span }
}

export class Exponential {
  readonly a: number
  readonly b: number
  readonly rate: number
  readonly d: ExponentialDesign
  private constructor(d: ExponentialDesign, a: number, b: number, rate: number) {
    this.d = d
    this.a = a
    this.b = b
    this.rate = rate
  }
  /** For a given rate the model is a straight line, so only the rate is searched. Null when lactate does not rise. */
  static fit(d: ExponentialDesign, y: ArrayLike<number>): Exponential | null {
    let best = -1
    let bestScore = 0
    for (let i = 0; i < d.trial.length; i++) {
      const score = dot(d.trial[i], y)
      if (score > bestScore) {
        bestScore = score
        best = i
      }
    }
    if (best < 0) return null
    const lo = Math.log(EXP_RATES[Math.max(0, best - 1)])
    const hi = Math.log(EXP_RATES[Math.min(EXP_RATES.length - 1, best + 1)])
    const rate = Math.exp(goldenMin((c) => -dot(centredUnit(d.u, Math.exp(c)).v, y), lo, hi, 24))
    const { v, mean, length } = centredUnit(d.u, rate)
    const b = dot(v, y) / length
    let my = 0
    for (let i = 0; i < y.length; i++) my += y[i]
    return new Exponential(d, my / y.length - b * mean, b, rate)
  }
  at(x: number): number {
    return this.a + this.b * Math.exp(this.rate * ((x - this.d.xMin) / this.d.span - 1))
  }
  whereSlopeIs(m: number): number[] {
    const r = (m * this.d.span) / (this.b * this.rate)
    return r > 0 ? [this.d.xMin + this.d.span * (1 + Math.log(r) / this.rate)] : []
  }
  bend(): number {
    return 1
  }
}

/* ---- natural cubic regression spline, for the lactate/intensity ratio: Dickhuth et al. (1999) used a spline ---- */

const SPLINE_GRID = 160

export interface SplineDesign {
  projector: Projector
  grid: Float64Array
  /** Basis values on the grid, one array per basis function. */
  onGrid: Float64Array[]
  basisAt: (x: number) => number[]
}

function quantile(sorted: number[], q: number): number {
  const h = (sorted.length - 1) * q
  const i = Math.floor(h)
  return sorted[i] + (h - i) * ((sorted[i + 1] ?? sorted[i]) - sorted[i])
}

/** Knots at the ends and at the quartiles of the stages; fewer with fewer stages, so that it never interpolates. */
export function splineDesign(x: number[]): SplineDesign | null {
  const n = x.length
  if (n < 4) return null
  const knotCount = Math.min(5, n - 1)
  const xMin = x[0]
  const span = x[n - 1] - xMin
  const knots = Array.from({ length: knotCount }, (_, k) => (quantile(x, k / (knotCount - 1)) - xMin) / span)
  const last = knots[knotCount - 1]
  const cube = (v: number) => (v > 0 ? v ** 3 : 0)
  const d = (u: number, k: number) => (cube(u - knots[k]) - cube(u - last)) / (last - knots[k])
  const basisAt = (xi: number): number[] => {
    const u = (xi - xMin) / span
    const row = [1, u]
    for (let k = 0; k < knotCount - 2; k++) row.push(d(u, k) - d(u, knotCount - 2))
    return row
  }
  const rows = x.map(basisAt)
  const p = projector(rows[0].map((_, j) => rows.map((r) => r[j])))
  if (!p) return null
  const grid = Float64Array.from({ length: SPLINE_GRID + 1 }, (_, i) => xMin + (span * i) / SPLINE_GRID)
  const gridRows = Array.from(grid, basisAt)
  const onGrid = rows[0].map((_, j) => Float64Array.from(gridRows, (r) => r[j]))
  return { projector: p, grid, onGrid, basisAt }
}

export class Spline {
  readonly c: number[]
  readonly d: SplineDesign
  constructor(d: SplineDesign, y: ArrayLike<number>) {
    this.d = d
    this.c = d.projector.weights.map((w) => dot(w, y))
  }
  at(x: number): number {
    return dot(this.d.basisAt(x), this.c)
  }
  private grid(i: number): number {
    let s = 0
    for (let j = 0; j < this.c.length; j++) s += this.c[j] * this.d.onGrid[j][i]
    return s
  }
  /** Where lactate divided by intensity is lowest, and whether that is an end of the tested range. */
  lowestRatio(): { x: number; atEdge: boolean } {
    const g = this.d.grid
    let best = 0
    let bestValue = Infinity
    for (let i = 0; i < g.length; i++) {
      const v = this.grid(i) / g[i]
      if (v < bestValue) {
        bestValue = v
        best = i
      }
    }
    if (best === 0 || best === g.length - 1) return { x: g[best], atEdge: true }
    return { x: goldenMin((x) => this.at(x) / x, g[best - 1], g[best + 1], 22), atEdge: false }
  }
  /** Last place where lactate rises through `target`, at or after `from`. */
  lastRiseThrough(target: number, from: number): number | null {
    const g = this.d.grid
    for (let i = g.length - 1; i > 0 && g[i] > from; i--) {
      if (!(this.grid(i) >= target && this.grid(i - 1) < target)) continue
      let lo = g[i - 1]
      let hi = g[i]
      for (let k = 0; k < 24; k++) {
        const mid = (lo + hi) / 2
        if (this.at(mid) < target) lo = mid
        else hi = mid
      }
      return (lo + hi) / 2
    }
    return null
  }
}

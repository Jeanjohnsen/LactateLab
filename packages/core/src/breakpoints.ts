// Straight-line models: two lines in log-log space (Beaver et al., 1985) and three connected lines (Hofmann et al.,
// 1997). Both are solved by trying every split, so the answer never depends on a starting guess.

import { dot, projector } from './linalg.ts'

/* ---- two lines that share the stage between them ---- */

interface Line {
  slope: Float64Array
  intercept: Float64Array
  basis: Float64Array[]
}

export interface TwoLineDesign {
  n: number
  splits: { at: number; left: Line; right: Line }[]
  xLog: number[]
}

function lineDesign(x: number[]): Line {
  const p = projector([x.map(() => 1), x])!
  return { intercept: p.weights[0], slope: p.weights[1], basis: p.basis }
}

/** At least three stages per line: a line through two points has no residual and would always win. */
export function twoLineDesign(x: number[]): TwoLineDesign | null {
  const n = x.length
  if (n < 5 || x[0] <= 0) return null
  const xLog = x.map(Math.log)
  const splits = []
  for (let at = 2; at <= n - 3; at++) {
    splits.push({ at, left: lineDesign(xLog.slice(0, at + 1)), right: lineDesign(xLog.slice(at)) })
  }
  return { n, splits, xLog }
}

export interface TwoLines {
  /** Crossing point in log(intensity). */
  xLog: number
  yLog: number
  left: [number, number]
  right: [number, number]
}

export function fitTwoLines(d: TwoLineDesign, yLog: Float64Array): TwoLines | null {
  let best: { s: TwoLineDesign['splits'][number]; l: Float64Array; r: Float64Array } | null = null
  let bestRss = Infinity
  for (const s of d.splits) {
    const l = yLog.subarray(0, s.at + 1)
    const r = yLog.subarray(s.at)
    const rss =
      dot(l, l) - dot(s.left.basis[0], l) ** 2 - dot(s.left.basis[1], l) ** 2 +
      dot(r, r) - dot(s.right.basis[0], r) ** 2 - dot(s.right.basis[1], r) ** 2
    if (rss < bestRss) {
      bestRss = rss
      best = { s, l, r }
    }
  }
  if (!best) return null
  const { s, l, r } = best
  const left: [number, number] = [dot(s.left.intercept, l), dot(s.left.slope, l)]
  const right: [number, number] = [dot(s.right.intercept, r), dot(s.right.slope, r)]
  const gap = right[1] - left[1]
  if (!(gap > 1e-9)) return null
  const x = (left[0] - right[0]) / gap
  if (x < d.xLog[0] || x > d.xLog[d.n - 1]) return null
  return { xLog: x, yLog: left[0] + left[1] * x, left, right }
}

/* ---- three connected lines ---- */

const GRID = 48

export interface ThreeLineDesign {
  x: number[]
  u: Float64Array
  xMin: number
  span: number
  pairs: { p1: number; p2: number; b2: Float64Array; b3: Float64Array }[]
  b0: Float64Array
  b1: Float64Array
  step: number
}

const hinge = (u: ArrayLike<number>, p: number) => Float64Array.from({ length: u.length }, (_, i) => Math.max(0, u[i] - p))

/** Seven stages at least: the model has six numbers to find, so six stages would always fit perfectly. */
export function threeLineDesign(x: number[]): ThreeLineDesign | null {
  const n = x.length
  if (n < 7) return null
  const xMin = x[0]
  const span = x[n - 1] - xMin
  const u = Float64Array.from(x, (v) => (v - xMin) / span)
  const ones = new Float64Array(n).fill(1)
  const first = projector([ones, u])!
  const [b0, b1] = first.basis
  const step = 1 / GRID
  const pairs: ThreeLineDesign['pairs'] = []
  for (let i = 1; i < GRID; i++) {
    for (let j = i + 1; j < GRID; j++) {
      const p1 = i * step
      const p2 = j * step
      if (!enoughStages(u, p1, p2)) continue
      const q = projector([ones, u, hinge(u, p1), hinge(u, p2)])
      if (q) pairs.push({ p1, p2, b2: q.basis[2], b3: q.basis[3] })
    }
  }
  return { x, u, xMin, span, pairs, b0, b1, step }
}

/** Two stages or more in each part. */
function enoughStages(u: ArrayLike<number>, p1: number, p2: number): boolean {
  let a = 0
  let b = 0
  let c = 0
  for (let i = 0; i < u.length; i++) {
    if (u[i] <= p1) a++
    if (u[i] >= p1 && u[i] <= p2) b++
    if (u[i] >= p2) c++
  }
  return a >= 2 && b >= 2 && c >= 2
}

export interface ThreeLines {
  x1: number
  x2: number
  at: (x: number) => number
  /** Change of slope at each turn. Positive means lactate starts to rise faster. */
  turn1: number
  turn2: number
}

export function fitThreeLines(d: ThreeLineDesign, y: Float64Array): ThreeLines | null {
  let best = -1
  let bestGain = -1
  for (let k = 0; k < d.pairs.length; k++) {
    const { b2, b3 } = d.pairs[k]
    let s2 = 0
    let s3 = 0
    for (let i = 0; i < y.length; i++) {
      s2 += b2[i] * y[i]
      s3 += b3[i] * y[i]
    }
    const gain = s2 * s2 + s3 * s3
    if (gain > bestGain) {
      bestGain = gain
      best = k
    }
  }
  if (best < 0) return null
  let { p1, p2 } = d.pairs[best]
  const ones = d.b0
  const gainAt = (a: number, b: number): number => {
    if (b <= a || !enoughStages(d.u, a, b)) return -1
    const q = projector([ones, d.u, hinge(d.u, a), hinge(d.u, b)])
    return q ? dot(q.basis[2], y) ** 2 + dot(q.basis[3], y) ** 2 : -1
  }
  for (let h = d.step / 2; h > 1e-4; h /= 2) {
    for (const [a, b] of [[p1 - h, p2], [p1 + h, p2], [p1, p2 - h], [p1, p2 + h], [p1 - h, p2 - h], [p1 + h, p2 + h], [p1 - h, p2 + h], [p1 + h, p2 - h]]) {
      const g = gainAt(a, b)
      if (g > bestGain + 1e-12) {
        bestGain = g
        p1 = a
        p2 = b
      }
    }
  }
  const q = projector([new Float64Array(y.length).fill(1), d.u, hinge(d.u, p1), hinge(d.u, p2)])
  if (!q) return null
  const c = q.weights.map((w) => dot(w, y))
  const { xMin, span } = d
  return {
    x1: xMin + p1 * span,
    x2: xMin + p2 * span,
    at: (x) => {
      const v = (x - xMin) / span
      return c[0] + c[1] * v + c[2] * Math.max(0, v - p1) + c[3] * Math.max(0, v - p2)
    },
    turn1: c[2],
    turn2: c[3],
  }
}

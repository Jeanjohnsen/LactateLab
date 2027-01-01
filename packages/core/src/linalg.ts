// Least squares for the tiny, well-scaled problems of a step test (at most 5 columns).

export interface Projector {
  /** Coefficients = weights x y. One row per column of the design. */
  weights: Float64Array[]
  /** Orthonormal basis of the column space, one vector per column. */
  basis: Float64Array[]
  /** Diagonal of the hat matrix. */
  leverage: number[]
}

/** Modified Gram-Schmidt, run twice for accuracy. Null when the columns are linearly dependent. */
export function projector(columns: ArrayLike<number>[]): Projector | null {
  const p = columns.length
  const n = columns[0].length
  const basis: Float64Array[] = []
  const r: number[][] = Array.from({ length: p }, () => new Array<number>(p).fill(0))
  for (let j = 0; j < p; j++) {
    const v = Float64Array.from(columns[j])
    const before = norm(v)
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < j; k++) {
        const c = dot(basis[k], v)
        r[k][j] += c
        for (let i = 0; i < n; i++) v[i] -= c * basis[k][i]
      }
    }
    const length = norm(v)
    if (!(length > 1e-10 * (before || 1))) return null
    r[j][j] = length
    for (let i = 0; i < n; i++) v[i] /= length
    basis.push(v)
  }
  const weights = Array.from({ length: p }, () => new Float64Array(n))
  for (let i = 0; i < n; i++) {
    for (let j = p - 1; j >= 0; j--) {
      let s = basis[j][i]
      for (let k = j + 1; k < p; k++) s -= r[j][k] * weights[k][i]
      weights[j][i] = s / r[j][j]
    }
  }
  const leverage = Array.from({ length: n }, (_, i) => basis.reduce((s, q) => s + q[i] * q[i], 0))
  return { weights, basis, leverage }
}

export function dot(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * b[i]
  return s
}

export function norm(a: ArrayLike<number>): number {
  return Math.sqrt(dot(a, a))
}

/** Smallest value of a unimodal function on [lo, hi]. */
export function goldenMin(f: (x: number) => number, lo: number, hi: number, steps = 40): number {
  const g = (Math.sqrt(5) - 1) / 2
  let a = lo
  let b = hi
  let c = b - g * (b - a)
  let d = a + g * (b - a)
  let fc = f(c)
  let fd = f(d)
  for (let i = 0; i < steps; i++) {
    if (fc < fd) {
      b = d
      d = c
      fd = fc
      c = b - g * (b - a)
      fc = f(c)
    } else {
      a = c
      c = d
      fc = fd
      d = a + g * (b - a)
      fd = f(d)
    }
  }
  return (a + b) / 2
}

/** Linear interpolation between measured points; null outside them. `xs` ascending. */
export function interpolate(xs: number[], ys: number[], x: number): number | null {
  const n = xs.length
  if (n === 0 || x < xs[0] - 1e-9 || x > xs[n - 1] + 1e-9) return null
  for (let i = 1; i < n; i++) {
    if (x <= xs[i]) return ys[i - 1] + ((x - xs[i - 1]) / (xs[i] - xs[i - 1])) * (ys[i] - ys[i - 1])
  }
  return ys[n - 1]
}

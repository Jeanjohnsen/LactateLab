// The threshold methods. Each one follows the definition in its original paper; `METHODS` holds the reference and
// docs/methods.md explains where papers disagree and what was chosen.

import {
  Exponential, exponentialDesign, Polynomial, polynomialDesign, Spline, splineDesign,
  type ExponentialDesign, type PolynomialDesign, type SplineDesign,
} from './curves.ts'
import {
  fitThreeLines, fitTwoLines, threeLineDesign, twoLineDesign,
  type ThreeLineDesign, type ThreeLines, type TwoLineDesign, type TwoLines,
} from './breakpoints.ts'
import type { Construction, Level, MethodId, NoAnswer } from './types.ts'

export interface Reference {
  text: string
  doi?: string
}

export interface MethodInfo {
  id: MethodId
  name: string
  level: Level
  minStages: number
  reference: Reference
  /**
   * Test-retest variation in percent: how much this threshold differs between two tests of an unchanged athlete.
   * From lactater's documentation (Mattioni Maturana, MIT), which computed it for the same definitions on the open
   * data of Heuberger et al. (2018): 47 trained male cyclists, 204 tests.
   */
  retestCv: number
  /** The answer depends on where the test ended, so it means little when the athlete stopped early. */
  needsMaximal: boolean
}

const DICKHUTH = {
  text: 'Dickhuth et al. Ventilatory, lactate-derived and catecholamine thresholds during incremental treadmill running. Int J Sports Med 1999;20:122-7',
  doi: '10.1055/s-2007-971105',
}
const JAMNICK = {
  text: 'Jamnick et al. Manipulating graded exercise test variables affects the validity of the lactate threshold and VO2peak. PLOS ONE 2018;13(7):e0199794',
  doi: '10.1371/journal.pone.0199794',
}
const ZOLADZ = {
  text: 'Zoladz et al. Non-linear relationship between O2 uptake and power output at high intensities of exercise in humans. J Physiol 1995;488:211-7',
  doi: '10.1113/jphysiol.1995.sp020959',
}
const HOFMANN = {
  text: 'Hofmann et al. Heart rate performance curve during incremental cycle ergometer exercise. Med Sci Sports Exerc 1997;29:762-8',
  doi: '10.1097/00005768-199706000-00005',
}

const NEEDS_MAXIMAL: MethodId[] = ['mod_dmax', 'dmax', 'exp_dmax', 'log_poly_dmax', 'log_exp_dmax', 'ltp2']

const info = (
  id: MethodId, name: string, level: Level, minStages: number, retestCv: number, reference: Reference,
): MethodInfo => ({ id, name, level, minStages, retestCv, reference, needsMaximal: NEEDS_MAXIMAL.includes(id) })

export const METHODS: Record<MethodId, MethodInfo> = {
  baseline_plus: info('baseline_plus', 'Baseline + 0.5', 'LT1', 4, 8.2, ZOLADZ),
  baseline_plus_1: info('baseline_plus_1', 'Baseline + 1.0', 'LT1', 4, 5.0, ZOLADZ),
  log_log: info('log_log', 'Log-log', 'LT1', 5, 7.8, {
    text: 'Beaver, Wasserman, Whipp. Improved detection of lactate threshold during exercise using a log-log transformation. J Appl Physiol 1985;59:1936-40',
    doi: '10.1152/jappl.1985.59.6.1936',
  }),
  lt_ratio: info('lt_ratio', 'Lowest lactate/intensity', 'LT1', 5, 9.4, DICKHUTH),
  ltp1: info('ltp1', 'First turn point (LTP1)', 'LT1', 7, 10.6, HOFMANN),
  fixed_2: info('fixed_2', 'Fixed 2 mmol/L', 'LT1', 4, 7.7, {
    text: 'Kindermann, Simon, Keul. The significance of the aerobic-anaerobic transition for the determination of work load intensities during endurance training. Eur J Appl Physiol 1979;42:25-34',
    doi: '10.1007/BF00421101',
  }),
  mod_dmax: info('mod_dmax', 'Modified Dmax', 'LT2', 5, 5.1, {
    text: 'Bishop, Jenkins, Mackinnon. The relationship between plasma lactate parameters, Wpeak and 1-h cycling performance in women. Med Sci Sports Exerc 1998;30:1270-5',
    doi: '10.1097/00005768-199808000-00014',
  }),
  dmax: info('dmax', 'Dmax', 'LT2', 5, 5.9, {
    text: 'Cheng et al. A new approach for the determination of ventilatory and lactate thresholds. Int J Sports Med 1992;13:518-22',
    doi: '10.1055/s-2007-1021309',
  }),
  exp_dmax: info('exp_dmax', 'Exponential Dmax', 'LT2', 5, 4.3, {
    text: 'Hughson, Weisiger, Swanson. Blood lactate concentration increases as a continuous function in progressive exercise. J Appl Physiol 1987;62:1975-81',
    doi: '10.1152/jappl.1987.62.5.1975',
  }),
  log_poly_dmax: info('log_poly_dmax', 'Log-log Modified Dmax', 'LT2', 5, 5.5, JAMNICK),
  log_exp_dmax: info('log_exp_dmax', 'Log-log Exponential Dmax', 'LT2', 5, 4.9, JAMNICK),
  iat: info('iat', 'Individual threshold (IAT)', 'LT2', 5, 4.4, DICKHUTH),
  ltp2: info('ltp2', 'Second turn point (LTP2)', 'LT2', 7, 6.0, HOFMANN),
  baseline_plus_15: info('baseline_plus_15', 'Baseline + 1.5', 'LT2', 4, 4.5, ZOLADZ),
  fixed_3: info('fixed_3', 'Fixed 3 mmol/L', 'LT2', 4, 4.6, {
    text: 'Faude, Kindermann, Meyer. Lactate threshold concepts: how valid are they? Sports Med 2009;39:469-90',
    doi: '10.2165/00007256-200939060-00003',
  }),
  fixed_4: info('fixed_4', 'Fixed 4 mmol/L (OBLA)', 'LT2', 4, 4.4, {
    text: 'Heck et al. Justification of the 4-mmol/l lactate threshold. Int J Sports Med 1985;6:117-30',
    doi: '10.1055/s-2008-1025824',
  }),
}

export const METHOD_IDS = Object.keys(METHODS) as MethodId[]
export const DEFAULT_LT1: MethodId = 'baseline_plus'
export const DEFAULT_LT2: MethodId = 'mod_dmax'

/** Rise above the baseline, mmol/L. */
const RISES: Partial<Record<MethodId, number>> = { baseline_plus: 0.5, baseline_plus_1: 1, baseline_plus_15: 1.5 }
const FIXED: Partial<Record<MethodId, number>> = { fixed_2: 2, fixed_3: 3, fixed_4: 4 }
/** Bishop et al. (1998): the first rise of 0.4 mmol/L between two stages. */
const FIRST_RISE = 0.4
/** Dickhuth et al. (1999). */
const IAT_RISE = 1.5

export interface Solution {
  intensity: number | null
  lactate: number | null
  reason?: NoAnswer
  construction?: Construction
}

const none = (reason: NoAnswer): Solution => ({ intensity: null, lactate: null, reason })

interface Bent {
  at(x: number): number
  whereSlopeIs(m: number): number[]
  bend(x: number): number
}

/**
 * The point of the curve furthest below a straight line from (x1, y1) to (x2, y2). The perpendicular distance and the
 * vertical one peak at the same point, where the curve is parallel to the line. Only a point below the line, on a part
 * of the curve that bends upward, is a threshold.
 */
function furthestBelow(curve: Bent, x1: number, y1: number, x2: number, y2: number): number | null {
  if (!(x2 > x1)) return null
  const m = (y2 - y1) / (x2 - x1)
  let best: number | null = null
  let depth = 1e-9
  for (const x of curve.whereSlopeIs(m)) {
    if (x <= x1 || x >= x2 || curve.bend(x) <= 0) continue
    const below = y1 + m * (x - x1) - curve.at(x)
    if (below > depth) {
      depth = below
      best = x
    }
  }
  return best
}

/**
 * Everything that depends only on where the stages are. Build it once, then call `run` for each set of lactate
 * values: the measured one and every re-sampled one.
 */
export class Solver {
  readonly x: number[]
  readonly polynomial: PolynomialDesign | null
  readonly exponential: ExponentialDesign | null
  private readonly spline: SplineDesign | null
  private readonly two: TwoLineDesign | null
  private readonly three: ThreeLineDesign | null

  constructor(x: number[]) {
    this.x = x
    this.polynomial = polynomialDesign(x)
    this.exponential = exponentialDesign(x)
    this.spline = splineDesign(x)
    this.two = twoLineDesign(x)
    this.three = threeLineDesign(x)
  }

  run(y: Float64Array, baseline: number): Run {
    return new Run(this, y, baseline)
  }

  /** @internal */
  fits(y: Float64Array) {
    const lazy = <T>(make: () => T) => {
      let value: T | undefined
      let done = false
      return () => {
        if (!done) {
          value = make()
          done = true
        }
        return value as T
      }
    }
    return {
      cubic: lazy(() => this.polynomial && new Polynomial(this.polynomial, y)),
      exponential: lazy(() => this.exponential && Exponential.fit(this.exponential, y)),
      spline: lazy(() => this.spline && new Spline(this.spline, y)),
      two: lazy((): TwoLines | null => {
        if (!this.two) return null
        const logs = new Float64Array(y.length)
        for (let i = 0; i < y.length; i++) logs[i] = Math.log(Math.max(y[i], 0.05))
        return fitTwoLines(this.two, logs)
      }),
      three: lazy((): ThreeLines | null => this.three && fitThreeLines(this.three, y)),
    }
  }
}

export class Run {
  private readonly x: number[]
  private readonly y: Float64Array
  private readonly baseline: number
  private readonly f: ReturnType<Solver['fits']>

  constructor(solver: Solver, y: Float64Array, baseline: number) {
    this.x = solver.x
    this.y = y
    this.baseline = baseline
    this.f = solver.fits(y)
  }

  solve(id: MethodId): Solution {
    if (this.x.length < METHODS[id].minStages) return none('too-few-stages')
    const fixed = FIXED[id]
    if (fixed !== undefined) return this.reach(fixed)
    const rise = RISES[id]
    if (rise !== undefined) return this.reach(this.baseline + rise, this.baseline)
    switch (id) {
      case 'log_log':
        return this.logLog()
      case 'lt_ratio':
      case 'iat':
        return this.ratio(id)
      case 'ltp1':
      case 'ltp2':
        return this.turnPoint(id)
      default:
        return this.dmax(id)
    }
  }

  private reach(target: number, from?: number): Solution {
    const curve = this.f.cubic()
    if (!curve) return none('too-few-stages')
    const x = curve.lastRiseThrough(target)
    if (x === null) return none(curve.at(this.x[0]) > target ? 'below-first-stage' : 'not-reached')
    const lines: Construction['lines'] = [[[this.x[0], target], [x, target]]]
    if (from !== undefined) lines.unshift([[this.x[0], from], [x, from]])
    return { intensity: x, lactate: target, construction: { curve: 'cubic', lines } }
  }

  private dmax(id: MethodId): Solution {
    const { x, y } = this
    const n = x.length
    const curve = id === 'exp_dmax' || id === 'log_exp_dmax' ? this.f.exponential() : this.f.cubic()
    if (!curve) return none('not-convex')
    let start: [number, number]
    // Cheng et al. (1992) drew the line between "the two end points of the curve"; the others end it at the last
    // measured sample ("the final lactate point", Bishop et al., 1998; Jamnick et al., 2018).
    let end: [number, number] = [x[n - 1], y[n - 1]]
    if (id === 'dmax' || id === 'exp_dmax') {
      start = [x[0], curve.at(x[0])]
      end = [x[n - 1], curve.at(x[n - 1])]
    } else if (id === 'mod_dmax') {
      let i = 0
      while (i < n - 1 && y[i + 1] - y[i] < FIRST_RISE - 1e-9) i++
      if (i >= n - 2) return none('no-first-rise')
      start = [x[i], y[i]]
    } else {
      const two = this.f.two()
      if (!two) return none('lines-cross-outside')
      const from = Math.exp(two.xLog)
      start = [from, curve.at(from)]
    }
    const at = furthestBelow(curve, start[0], start[1], end[0], end[1])
    if (at === null) return none('not-convex')
    const kind = curve instanceof Exponential ? 'exponential' : 'cubic'
    return { intensity: at, lactate: curve.at(at), construction: { curve: kind, lines: [[start, end]] } }
  }

  private logLog(): Solution {
    const two = this.f.two()
    if (!two) return none('lines-cross-outside')
    const x0 = this.x[0]
    const xn = this.x[this.x.length - 1]
    const at = Math.exp(two.xLog)
    const draw = ([a, b]: [number, number], lo: number, hi: number) =>
      Array.from({ length: 13 }, (_, i): [number, number] => {
        const x = lo + ((hi - lo) * i) / 12
        return [x, Math.exp(a + b * Math.log(x))]
      })
    return {
      intensity: at,
      lactate: Math.exp(two.yLog),
      construction: { curve: 'none', lines: [draw(two.left, x0, at), draw(two.right, at, xn)] },
    }
  }

  private ratio(id: 'lt_ratio' | 'iat'): Solution {
    const curve = this.f.spline()
    if (!curve) return none('too-few-stages')
    const lowest = curve.lowestRatio()
    const at = curve.at(lowest.x)
    if (id === 'lt_ratio') {
      // At an end of the test the true minimum lies outside it.
      if (lowest.atEdge) return none(lowest.x <= this.x[0] ? 'below-first-stage' : 'not-reached')
      return { intensity: lowest.x, lactate: at, construction: { curve: 'spline', lines: [] } }
    }
    const x = curve.lastRiseThrough(at + IAT_RISE, lowest.x)
    if (x === null) return none('not-reached')
    return {
      intensity: x,
      lactate: at + IAT_RISE,
      construction: { curve: 'spline', lines: [[[lowest.x, at], [x, at]], [[x, at], [x, at + IAT_RISE]]] },
    }
  }

  private turnPoint(id: 'ltp1' | 'ltp2'): Solution {
    const three = this.f.three()
    if (!three) return none('too-few-stages')
    // A turn point is where lactate starts to rise faster; where it slows down there is none.
    if ((id === 'ltp1' ? three.turn1 : three.turn2) <= 0) return none('not-convex')
    const at = id === 'ltp1' ? three.x1 : three.x2
    const points = [this.x[0], three.x1, three.x2, this.x[this.x.length - 1]]
    return {
      intensity: at,
      lactate: three.at(at),
      construction: { curve: 'none', lines: [points.map((x): [number, number] => [x, three.at(x)])] },
    }
  }
}

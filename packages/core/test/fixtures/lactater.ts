/*
 * Test data and expected results from lactater 1.0 (https://github.com/fmmattioni/lactater, commit dfc68bf).
 *
 * The stages are `demo_data` and the made-up edge cases in tests/testthat/helper-fixtures.R; the expected thresholds
 * are those printed in its README and in tests/testthat/_snaps/fixture-snapshots.md. No lactater code is used here.
 *
 * MIT License. Copyright (c) 2020 Felipe Mattioni Maturana
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
 * rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
 * permit persons to whom the Software is furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all copies or substantial portions of
 * the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
 * WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS
 * OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
 * OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */
import type { MethodId, Sport, StepTest } from '../../src/index.ts'

type Expected = Partial<Record<MethodId, [intensity: number, lactate: number]>>

const test = (rest: number | undefined, x: number[], y: number[], hr?: number[], sport: Sport = 'cycling'): StepTest => ({
  sport,
  restLactate: rest,
  stages: x.map((intensity, i) => ({ intensity, lactate: y[i], heartRate: hr?.[i] })),
})

const DEMO_X = [50, 75, 100, 125, 150, 175, 191]
const DEMO_Y = [0.98, 1.23, 1.88, 2.8, 4.21, 6.66, 8.64]

export const demo = test(0.93, DEMO_X, DEMO_Y, [114, 134, 154, 170, 182, 193, 198])

/** README of lactater 1.0, default settings: every method we share. */
export const demoExpected: Expected = {
  log_log: [101, 1.8],
  fixed_2: [106, 2],
  fixed_3: [130, 3],
  fixed_4: [146, 4],
  baseline_plus: [83, 1.4],
  baseline_plus_1: [103, 1.9],
  baseline_plus_15: [118, 2.4],
  dmax: [132, 3.1],
  mod_dmax: [140, 3.6],
  exp_dmax: [135, 3.3],
  log_poly_dmax: [149, 4.2],
  log_exp_dmax: [152, 4.4],
  ltp1: [111, 2],
  ltp2: [160, 4.7],
  lt_ratio: [77, 1.3],
  iat: [125, 2.8],
}

export const demoHeartRate: Partial<Record<MethodId, number>> = {
  log_log: 154, fixed_2: 158, fixed_4: 180, baseline_plus: 140, dmax: 173, mod_dmax: 177, ltp1: 161, ltp2: 186, iat: 170,
}

/**
 * The edge cases. lactater's snapshots were made with the resting sample as part of the curve, which we never do, so
 * only methods that do not use that curve are listed: the Dmax family, Log-log and the turn points.
 */
export const edgeCases: Record<string, { test: StepTest; expected: Expected; tolerance: number }> = {
  noisy: {
    test: test(0.93, DEMO_X, [1.02, 1.3, 1.95, 2.72, 4.35, 6.45, 8.55]),
    expected: {
      log_log: [120, 2.4], dmax: [132, 3.1], mod_dmax: [141, 3.6], exp_dmax: [135, 3.3],
      log_poly_dmax: [158, 4.9], log_exp_dmax: [159, 5], ltp1: [117, 2.2], ltp2: [168, 5.5],
    },
    tolerance: 0.6,
  },
  /** Lactate levels off at the end, so the cubic bends the wrong way near the top. */
  plateau: {
    test: test(1, [100, 150, 200, 250, 300, 350, 400], [1.1, 1.3, 2, 3.4, 5.2, 6.4, 6.9]),
    expected: {
      log_log: [171, 1.6], dmax: [176, 1.5], mod_dmax: [188, 1.8], exp_dmax: [256, 3.7],
      log_poly_dmax: [194, 1.9], log_exp_dmax: [244, 3.4], ltp1: [185, 1.4],
    },
    tolerance: 0.6,
  },
  earlyDip: {
    test: test(1, [100, 150, 200, 250, 300, 350], [1.6, 1.2, 1.4, 2.2, 4, 7.5]),
    expected: {
      log_log: [201, 1.3], dmax: [244, 2], mod_dmax: [280, 3.1], exp_dmax: [265, 2.6],
      log_poly_dmax: [281, 3.2], log_exp_dmax: [290, 3.4],
    },
    tolerance: 0.6,
  },
  lowStart: {
    test: test(1.2, [40, 90, 140, 190, 240, 290], [1.1, 1.2, 1.6, 2.5, 4.2, 7]),
    expected: {
      log_log: [140, 1.5], dmax: [185, 2.4], mod_dmax: [201, 2.8], exp_dmax: [195, 2.7],
      log_poly_dmax: [221, 3.4], log_exp_dmax: [226, 3.6],
    },
    tolerance: 0.6,
  },
  running: {
    test: test(1.1, [8, 10, 12, 14, 16, 18], [1, 1.3, 1.9, 3.1, 5.4, 8.9], [128, 142, 156, 170, 182, 191], 'running'),
    expected: {
      log_log: [12, 1.8], dmax: [13.8, 3], mod_dmax: [14.4, 3.5], exp_dmax: [14.1, 3.3],
      log_poly_dmax: [15.2, 4.4], log_exp_dmax: [15.4, 4.5],
    },
    tolerance: 0.06,
  },
}

/** No rest sample: every method can be compared, and the baseline is the first stage. */
export const noRest = {
  test: test(undefined, DEMO_X, DEMO_Y),
  expected: {
    log_log: [101, 1.8], fixed_2: [106, 2], fixed_3: [130, 3], fixed_4: [146, 4], baseline_plus: [85, 1.5],
    baseline_plus_1: [105, 2], baseline_plus_15: [119, 2.5], dmax: [132, 3.1], mod_dmax: [140, 3.6],
    exp_dmax: [135, 3.3], log_poly_dmax: [149, 4.2], log_exp_dmax: [152, 4.4], ltp1: [111, 2], ltp2: [160, 4.7],
    lt_ratio: [77, 1.3], iat: [125, 2.8],
  } as Expected,
}

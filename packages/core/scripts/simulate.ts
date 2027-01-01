/*
 * How good are the intervals and the checks? Made-up athletes with a known lactate curve are "tested" with the
 * meter's own error, and the answers are compared with what the same method gives without any error.
 *
 *   node packages/core/scripts/simulate.ts coverage [handheld|laboratory] [true error / assumed error]
 *   node packages/core/scripts/simulate.ts checks
 *   node packages/core/scripts/simulate.ts stopping
 *
 * The results are quoted in docs/methods.md. Each run takes well under a minute.
 */
import { analyse, METERS, METHOD_IDS, METHODS, meterSd, type MethodId, type StepTest } from '../src/index.ts'
import { normals, random } from '../src/noise.ts'

declare const process: { argv: string[] }

const [part = 'coverage', meterName = 'handheld', scale = '1'] = process.argv.slice(2)
const meter = METERS[meterName as keyof typeof METERS]
const next = random(2027)
const z = normals(next)
const between = (a: number, b: number) => a + (b - a) * next()
const round = (v: number) => Math.max(0.1, Math.round(v * 10) / 10)

interface Athlete {
  rest: number
  x: number[]
  lactate: (x: number) => number
}

/** Rest 0.7 to 1.4, peak 7 to 13 mmol/L, 6 to 9 stages. Half the curves are exponential, half a power; none a cubic. */
function athlete(): Athlete {
  const rest = between(0.7, 1.4)
  const top = between(7, 13)
  const bend = between(3.2, 6.5)
  const drift = between(0, 0.6)
  const first = between(70, 140)
  const last = between(250, 400)
  const n = Math.floor(between(6, 10))
  const x = Array.from({ length: n }, (_, i) => Math.round(first + ((last - first) * i) / (n - 1)))
  const power = between(2.5, 5)
  const exponential = next() < 0.5
  const lactate = (v: number) => {
    const t = Math.max(0, (v - first) / (last - first))
    const shape = exponential ? Math.expm1(bend * t) / Math.expm1(bend) : t ** power
    return rest + drift * t + (top - rest - drift) * shape
  }
  return { rest, x, lactate }
}

/** Meters show one decimal, so the sample is rounded as well. */
function sample(a: Athlete, noise: number, x = a.x): StepTest {
  const read = (v: number) => (noise ? round(v + noise * meterSd(meter, v) * z()) : v)
  return { sport: 'cycling', restLactate: read(a.rest), stages: x.map((v) => ({ intensity: v, lactate: read(a.lactate(v)) })) }
}

const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]
const quantile = (v: number[], q: number) => [...v].sort((a, b) => a - b)[Math.floor(q * (v.length - 1))]
const pct = (v: number, digits = 0) => (100 * v).toFixed(digits).padStart(5)

if (part === 'coverage') {
  const tests = 300
  const rows = new Map(METHOD_IDS.map((id) => [id, { inside: 0, n: 0, none: 0, half: [] as number[], error: [] as number[] }]))
  const grades: Record<string, number> = {}
  for (let i = 0; i < tests; i++) {
    const a = athlete()
    const truth = new Map(analyse(sample(a, 0), { uncertainty: false }).thresholds.map((t) => [t.method, t.intensity]))
    const got = analyse(sample(a, Number(scale)), { meter, replicates: 200, seed: i })
    for (const key of ['lt1', 'lt2'] as const) {
      const g = `${key} ${got.verdicts[key].grade}`
      grades[g] = (grades[g] ?? 0) + 1
    }
    for (const t of got.thresholds) {
      const real = truth.get(t.method)
      const row = rows.get(t.method)!
      if (real == null) continue
      if (t.intensity === null || !t.interval) {
        row.none++
        continue
      }
      row.n++
      if (real >= t.interval.low && real <= t.interval.high) row.inside++
      row.half.push((t.interval.high - t.interval.low) / 2 / real)
      row.error.push((t.intensity - real) / real)
    }
  }
  console.log(`${tests} tests, ${meterName} meter, true error ${scale} x assumed, 90% intervals`)
  console.log('method                     inside%  typical +/-%  error sd%   bias%  no answer')
  for (const [id, r] of rows) {
    const rms = Math.sqrt(r.error.reduce((s, v) => s + v * v, 0) / r.n)
    const bias = r.error.reduce((s, v) => s + v, 0) / r.n
    console.log(METHODS[id].name.padEnd(28), pct(r.inside / r.n), pct(median(r.half), 1).padStart(12), pct(rms, 1).padStart(10), pct(bias, 1).padStart(8), String(r.none).padStart(8))
  }
  console.log(grades)
}

if (part === 'checks') {
  const tests = 400
  const seen: Record<string, number> = {}
  const influence = new Map<MethodId, number[]>(METHOD_IDS.map((id) => [id, []]))
  const last = new Map<MethodId, number[]>(METHOD_IDS.map((id) => [id, []]))
  const added = [0.5, 1, 1.5]
  const caught = added.map(() => 0)
  for (let i = 0; i < tests; i++) {
    const a = athlete()
    const test = sample(a, 1)
    const got = analyse(test, { meter, replicates: 20 })
    for (const c of got.checks) seen[c.code] = (seen[c.code] ?? 0) + 1
    for (const t of got.thresholds) {
      if (!t.influence || t.intensity === null) continue
      influence.get(t.method)!.push(t.influence.share)
      if (t.influence.withoutLast !== null) last.get(t.method)!.push(Math.abs(t.influence.withoutLast - t.intensity) / t.intensity)
    }
    // Sweat on the strip: the third sample reads too high.
    added.forEach((more, k) => {
      const spoilt = test.stages.map((s, j) => (j === 2 ? { ...s, lactate: s.lactate + more } : s))
      const { checks } = analyse({ ...test, stages: spoilt }, { meter, uncertainty: false })
      if (checks.some((c) => c.code === 'suspect-sample' && c.intensity === spoilt[2].intensity)) caught[k]++
    })
  }
  console.log(`${tests} ordinary tests: share with each check raised`)
  for (const [code, n] of Object.entries(seen)) console.log(code.padEnd(22), pct(n / tests, 1), '%')
  added.forEach((more, k) => console.log(`third sample ${more} mmol/L too high: pointed out in`, pct(caught[k] / tests), '%'))
  console.log('\nlargest move when one stage is left out, % of the threshold (median / 90th percentile); then the last stage')
  for (const id of METHOD_IDS) {
    const v = influence.get(id)!
    const w = last.get(id)!
    console.log(METHODS[id].name.padEnd(28), pct(median(v), 1), pct(quantile(v, 0.9), 1), '   last', pct(median(w), 1), pct(quantile(w, 0.9), 1))
  }
}

if (part === 'stopping') {
  const tests = 300
  const peaks = [3, 4, 5, 6, 8]
  const ids = METHOD_IDS.filter((id) => METHODS[id].level === 'LT2')
  const moved = new Map(ids.map((id) => [id, peaks.map(() => [] as number[])]))
  for (let i = 0; i < tests; i++) {
    const a = athlete()
    const step = (a.x[a.x.length - 1] - a.x[0]) / 24
    const fine = Array.from({ length: 25 }, (_, k) => a.x[0] + k * step)
    const full = analyse(sample(a, 0), { uncertainty: false })
    peaks.forEach((peak, p) => {
      const end = fine.findLast((x) => a.lactate(x) <= peak)!
      const x = Array.from({ length: 7 }, (_, k) => a.x[0] + ((end - a.x[0]) * k) / 6)
      const got = analyse(sample(a, 0, x), { uncertainty: false })
      for (const t of got.thresholds) {
        const real = full.thresholds.find((f) => f.method === t.method)!.intensity
        if (moved.has(t.method) && real && t.intensity) moved.get(t.method)![p].push((t.intensity - real) / real)
      }
    })
  }
  console.log('change in % when the athlete stops at a peak lactate of ... instead of 7 to 13 mmol/L (median)')
  console.log(' '.repeat(28), peaks.map((p) => String(p).padStart(6)).join(''))
  for (const id of ids) {
    console.log(METHODS[id].name.padEnd(28), moved.get(id)!.map((v) => (v.length > tests / 4 ? pct(median(v), 0).padStart(6) : '     -')).join(''))
  }
}

/*
 * Do the thresholds and their ranges hold for real athletes? Published step tests are run through the same code as the
 * app, and the answers compared with a second test of the same athlete, and with the intensity that athlete could hold.
 *
 *   node packages/core/scripts/validate.ts <folder> [retest] [compare] [steady] [ranges] [meter] [before] [hold]
 *
 * The data are not in this repository. Put these four files, under their own names, anywhere below <folder>:
 *
 *   CHDR1514 - Data Repository.xlsx          Heuberger et al. 2018   doi:10.6084/m9.figshare.7240571   CC BY 4.0
 *   Data Set.xlsx                            Jamnick et al. 2018     https://osf.io/293ns/             no licence stated
 *   S1 File.XLSX                             Pallarés et al. 2016    doi:10.1371/journal.pone.0163389  CC BY 4.0
 *   Evaluation of Biosen vs Scout DATA.xlsx  2025                    doi:10.6084/m9.figshare.28263428  CC BY 4.0
 *
 * The results are quoted in docs/methods.md. All parts together take about a minute.
 */
import { readdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import {
  analyse, compare, METERS, METHOD_IDS, METHODS, meterSd,
  type Analysis, type Grade, type MeterError, type MethodId, type Stage, type StepTest,
} from '../src/index.ts'
import { Exponential, Polynomial } from '../src/curves.ts'
import { Solver } from '../src/methods.ts'
import { noiseFactor, normals, random } from '../src/noise.ts'
import { athlete } from './made-up.ts'
import { sheets, type Cell } from './xlsx.ts'

declare const process: { argv: string[]; exit: (code: number) => never }

const [folder, ...wanted] = process.argv.slice(2)
if (!folder) {
  console.error('usage: node packages/core/scripts/validate.ts <folder with the data files> [part ...]')
  process.exit(1)
}
const files = readdirSync(folder, { recursive: true }).map((f) => join(folder, String(f)))
const open = (name: string) => {
  const path = files.find((f) => basename(f).toLowerCase() === name.toLowerCase())
  if (!path) console.log(`\n(${name} is not in ${folder}: what needs it is left out or shown as a dash)`)
  return path ? sheets(path) : []
}
const part = (name: string) => wanted.length === 0 || wanted.includes(name)

// ---------------------------------------------------------------------------------------------------------------------
// The data

interface Tested {
  athlete: string
  /** Days from the start of the study, the number of the test, or the minutes per stage. */
  when: number
  test: StepTest
}
const isNumber = (v: Cell): v is number => typeof v === 'number' && Number.isFinite(v)

/** 49 trained men, up to five tests. 175 W and up, 25 W every 5 minutes, venous blood, Lactate Pro 2, no rest sample. */
function heuberger() {
  const tests: Tested[] = []
  const trials = new Map<string, number>()
  const excluded = new Set<string>()
  const byTest = new Map<string, { athlete: string; when: number; stages: Stage[] }>()
  const rows = open('CHDR1514 - Data Repository.xlsx')[0]?.rows().slice(1) ?? []
  for (const [, athlete, time, , activity, note, parameter, , value, , sampleNote] of rows) {
    if (typeof parameter !== 'string') continue
    const when = parseInt(String(time))
    const v = value === undefined || value === '' ? NaN : Number(value)
    if (activity === 'ExercSubmax' || activity === 'Race') {
      // A power that the authors marked for exclusion, or that is missing, is left out.
      if (Number.isFinite(v) && !/exclude/i.test(String(note ?? ''))) trials.set(`${athlete} ${when}`, v)
      continue
    }
    const key = `${athlete} ${when}`
    // The authors' own decision, made before anyone looked at the treatment: ill, sore or not a full effort.
    if (/exclude/i.test(String(note ?? ''))) excluded.add(key)
    const step = /^LactMax(\d+)$/.exec(parameter)
    // A note on a sample means a blocked cannula, a finger prick instead, or a sample that came late.
    if (!step || !Number.isFinite(v) || sampleNote !== undefined) continue
    if (!byTest.has(key)) byTest.set(key, { athlete: String(athlete), when, stages: [] })
    byTest.get(key)!.stages.push({ intensity: 175 + 25 * (Number(step[1]) - 1), lactate: v })
  }
  for (const [key, { athlete, when, stages }] of byTest) {
    if (!excluded.has(key)) tests.push({ athlete, when, test: { sport: 'cycling', stageMinutes: 5, stages } })
  }
  return { tests, trials, excluded: excluded.size }
}

/** 17 trained men, one test each with stages of 3, 4, 7 and 10 minutes, venous blood, YSI 2300, rest sample. */
function jamnick() {
  const book = open('Data Set.xlsx')
  const tests: Tested[] = []
  const steady = new Map<string, number>()
  for (const sheet of book) {
    const name = /^(\d+)\w+\s*GXT(3|4|7|10)$/.exec(sheet.name)
    if (!name) continue
    const rows = sheet.rows()
    const head = rows.find((r) => r.includes('Sample') && r.includes('Lactate'))
    if (!head) continue
    const [s, l, p] = ['Sample', 'Lactate', 'Power'].map((h) => head.indexOf(h))
    const stages: Stage[] = []
    let restLactate: number | undefined
    for (const r of rows.slice(rows.indexOf(head) + 1)) {
      const lactate = r[l]
      const intensity = r[p]
      if (!isNumber(lactate)) continue
      if (r[s] === 'Rest') restLactate = lactate
      // The power of an unfinished last stage is already given by the time completed.
      else if (isNumber(intensity) && intensity > 0) stages.push({ intensity, lactate })
    }
    const minutes = Number(name[2])
    tests.push({ athlete: name[1], when: minutes, test: { sport: 'cycling', stageMinutes: minutes, restLactate, stages } })
  }
  const rows = book.find((s) => s.name === 'MLSS Lactate')?.rows() ?? []
  const from = rows.findIndex((r) => r[0] === 'MLSS')
  if (from > 0) {
    rows[from - 1].forEach((id, k) => {
      const power = rows[from + 1][k]
      if (typeof id === 'string' && isNumber(power)) steady.set(String(parseInt(id)), power)
    })
  }
  return { tests, steady }
}

/** 14 trained men, the same test twice, 2 to 5 days apart: 25 W every minute, a finger sample every 2 min, Lactate Pro. */
function pallares() {
  const tests: Tested[] = []
  const steady = new Map<string, number>()
  for (const sheet of open('S1 File.XLSX')) {
    const [athlete, kind, number] = sheet.name.trim().split(/\s+/)
    const rows = sheet.rows()
    if (kind === 'IMA') {
      // In some sheets the power is written twice, which moves the other columns one place.
      const twice = rows.filter((r) => isNumber(r[0]) && r[0] > 0 && r[0] === r[1]).length > 3
      const stages: Stage[] = []
      let restLactate: number | undefined
      for (const r of rows) {
        const lactate = r[twice ? 3 : 2]
        if (!isNumber(r[0]) || !isNumber(lactate) || lactate > 30) continue
        if (r[0] === 0) restLactate = lactate
        else stages.push({ intensity: r[0], lactate })
      }
      tests.push({ athlete, when: Number(number), test: { sport: 'cycling', stageMinutes: 1, restLactate, stages } })
    } else if (kind === 'MLSS') {
      const written = rows.find((r) => typeof r[3] === 'string' && r[3].trim() === 'MLSS')?.[4]
      const reading = (minute: string) => {
        const v = Number(rows.find((r) => r[0] === minute)?.[3])
        return v > 0.5 ? v : NaN
      }
      const power = rows.find((r) => r[0] === '10 min')?.[1]
      const last = [reading('30 min'), reading('20 min')].find(Number.isFinite)
      // The file does not hold every trial. Ours is the highest one in it that rose by less than 1 mmol/L.
      const held = last !== undefined && last - reading('10 min') < 1
      if (isNumber(written)) steady.set(athlete, written)
      else if (held && isNumber(power)) steady.set(athlete, Math.max(power, steady.get(athlete) ?? 0))
    }
  }
  return { tests, steady }
}

// ---------------------------------------------------------------------------------------------------------------------
// The arithmetic

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
const sd = (v: number[]) => v.length < 2 ? NaN : Math.sqrt(v.reduce((a, b) => a + (b - mean(v)) ** 2, 0) / (v.length - 1))
const quantile = (v: number[], q: number) => [...v].sort((a, b) => a - b)[Math.round(q * (v.length - 1))]
const correlation = (a: number[], b: number[]) =>
  a.reduce((s, v, i) => s + (v - mean(a)) * (b[i] - mean(b)), 0) / (a.length - 1) / sd(a) / sd(b)
const fixed = (v: number, digits = 1, width = 6) => (Number.isFinite(v) ? v.toFixed(digits) : '-').padStart(width)

interface Value {
  athlete: string
  when: number
  value: number
}

/**
 * Typical error between tests of one athlete in percent: what is left of the logarithms after each athlete's own level
 * and the mean change from test to test are taken out (Hopkins, 2000).
 */
function typicalError(values: Value[]): number {
  const count = new Map<string, number>()
  for (const v of values) count.set(v.athlete, (count.get(v.athlete) ?? 0) + 1)
  const used = values.filter((v) => count.get(v.athlete)! > 1)
  const left = used.map((v) => Math.log(v.value))
  const groups = (key: (v: Value) => string | number) => {
    const m = new Map<string | number, number[]>()
    used.forEach((v, i) => m.set(key(v), [...(m.get(key(v)) ?? []), i]))
    return [...m.values()]
  }
  const athletes = groups((v) => v.athlete)
  const times = groups((v) => v.when)
  // Tests are missing here and there, so the two means are taken out in turn until nothing changes.
  for (let round = 0; round < 30; round++) {
    for (const g of [...athletes, ...times]) {
      const m = mean(g.map((i) => left[i]))
      for (const i of g) left[i] -= m
    }
  }
  const df = used.length - athletes.length - times.length + 1
  if (!used.length || df < 1) return NaN
  return 100 * Math.expm1(Math.sqrt(left.reduce((s, v) => s + v * v, 0) / df))
}

/** The middle 90% of a statistic when the athletes are drawn again at random, each with all their tests. */
function between<T extends { athlete: string }>(items: T[], statistic: (items: T[]) => number, draws = 1000): [number, number] {
  const next = random(2018)
  const own = new Map<string, T[]>()
  for (const i of items) own.set(i.athlete, [...(own.get(i.athlete) ?? []), i])
  const all = [...own.values()]
  const out: number[] = []
  for (let d = 0; d < draws; d++) {
    const drawn = all.flatMap((_, k) => all[Math.floor(next() * all.length)].map((i) => ({ ...i, athlete: `${k}` })))
    const s = statistic(drawn)
    if (Number.isFinite(s)) out.push(s)
  }
  return [quantile(out, 0.05), quantile(out, 0.95)]
}

/** With too few athletes there is nothing to draw from, and the range is a dash. */
const range = ([low, high]: [number?, number?], digits = 1) => (low === undefined || high === undefined ? '-' : `${low.toFixed(digits)} to ${high.toFixed(digits)}`)

interface Pair {
  athlete: string
  first: Full
  second: Full
}
type Full = Tested & { analysis: Analysis }

/** Each test with the next one of the same athlete. */
function pairs(tests: Full[], fits: (a: Full, b: Full) => boolean = () => true): Pair[] {
  const out: Pair[] = []
  for (const first of tests) {
    const later = tests.filter((t) => t.athlete === first.athlete && t.when > first.when).sort((a, b) => a.when - b.when)
    if (later.length && fits(first, later[0])) out.push({ athlete: first.athlete, first, second: later[0] })
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------------
// The questions

const LEVELS = ['lt1', 'lt2'] as const
type Key = (typeof LEVELS)[number]
const NAMES = { lt1: 'Baseline + 0.5', lt2: 'Modified Dmax' }
const ORDER: Grade[] = ['firm', 'fair', 'shaky', 'none']

/** The analysis the app would show, made once and only when a part needs it. */
const known = new Map<MeterError, Map<StepTest, Analysis>>()
const full = (t: Tested, meter: MeterError = METERS.handheld): Full => {
  if (!known.has(meter)) known.set(meter, new Map())
  const done = known.get(meter)!
  if (!done.has(t.test)) done.set(t.test, analyse(t.test, { meter, methods: [] }))
  return { ...t, analysis: done.get(t.test)! }
}
const answered = (t: Full, key: Key) => t.analysis.verdicts[key].grade !== 'none' && t.analysis[key]?.intensity != null
const intensity = (test: StepTest, id: MethodId) =>
  analyse(test, { uncertainty: false, methods: [id] }).thresholds.find((t) => t.method === id)?.intensity ?? null
const peak = (t: Tested) => Math.max(...t.test.stages.map((s) => s.lactate))
const athletes = (t: { athlete: string }[]) => new Set(t.map((v) => v.athlete)).size
/** The sd of one test, in %, from the change between two: two tests differ by √2 times as much as one is off. */
const ofOne = (changes: number[]) => (100 * sd(changes)) / Math.SQRT2
const change = (p: Pair, key: Key) => Math.log(p.second.analysis[key]!.intensity! / p.first.analysis[key]!.intensity!)

const H = heuberger()
const P = pallares()
const J = jamnick()

console.log('\nTests used')
console.log(`  Heuberger: ${H.tests.length} tests of ${athletes(H.tests)} riders; ${H.excluded} tests were excluded by the authors`)
console.log(`  Pallarés:  ${P.tests.length} tests of ${athletes(P.tests)} riders; steady state for ${P.steady.size}, mean ${fixed(mean([...P.steady.values()]), 0, 3)} W (255 W for all 14 in the paper)`)
console.log(`  Jamnick:   ${J.tests.length} tests of ${athletes(J.tests)} riders; steady state for ${J.steady.size}, mean ${fixed(mean([...J.steady.values()]), 0, 3)} W (264 W in the paper)`)

const sets = () => ({
  'Heuberger, next test': pairs(H.tests.map((t) => full(t))),
  'Heuberger, 14 days apart': pairs(H.tests.map((t) => full(t)), (a, b) => b.when - a.when === 14),
  'Pallarés, 2-5 days apart': pairs(P.tests.map((t) => full(t))),
})

if (part('retest')) {
  const row = (name: string, assumed: string, values: Value[][]) =>
    console.log(name.padEnd(28), assumed.padStart(5), '   ', ...values.map((v) =>
      `${fixed(typicalError(v))}  (${range(between(v, typicalError, 400))})  n=${v.length}`.padEnd(36)))
  console.log('\n1. Typical error between tests of one rider, % (90% range over riders); "assumed" is retestCv')
  console.log(`${'method'.padEnd(28)}assumed   Heuberger, 5 tests in 10 weeks      Pallarés, 2 tests in 2-5 days`)
  for (const id of METHOD_IDS) {
    row(METHODS[id].name, METHODS[id].retestCv.toFixed(1), [H.tests, P.tests].map((tests) => tests.flatMap((t) => {
      const value = intensity(t.test, id)
      return value === null ? [] : [{ athlete: t.athlete, when: t.when, value }]
    })))
  }
  console.log('   only the tests where the app gives an answer:')
  for (const key of LEVELS) {
    row(NAMES[key], '', [H.tests, P.tests].map((tests) => tests.map((t) => full(t)).filter((t) => answered(t, key))
      .map((t) => ({ athlete: t.athlete, when: t.when, value: t.analysis[key]!.intensity! }))))
  }
  console.log('\n   Heuberger, by the time between two tests: sd of one test, %, and the mean change, %')
  const tests = H.tests.map((t) => full(t))
  for (const key of LEVELS) {
    for (const [low, high] of [[12, 15], [24, 30], [38, 43], [50, 70]]) {
      const changes = tests.flatMap((first) => tests
        .filter((t) => t.athlete === first.athlete && t.when - first.when >= low && t.when - first.when <= high)
        .filter((second) => answered(first, key) && answered(second, key))
        .map((second) => change({ athlete: first.athlete, first, second }, key)))
      console.log(`   ${NAMES[key].padEnd(16)} ${low}-${high} days  ${fixed(ofOne(changes))}  ${fixed(100 * mean(changes))}   n=${changes.length}`)
    }
  }
}

if (part('compare')) {
  console.log('\n2. compare(): verdicts on two tests of one rider, where little should have changed')
  for (const [name, set] of Object.entries(sets())) {
    for (const key of LEVELS) {
      const verdicts = set.map((p) => ({ athlete: p.athlete, ...compare(p.first, p.second)[key] }))
      const judged = verdicts.filter((v) => v.verdict !== 'cannot-tell')
      const share = (v: typeof judged) => (100 * v.filter((x) => x.verdict !== 'within-noise').length) / v.length
      const count = (verdict: string) => judged.filter((v) => v.verdict === verdict).length
      console.log(
        `   ${name.padEnd(25)} ${NAMES[key].padEnd(15)} called changed ${fixed(share(judged))}% (${range(between(judged, share))})`,
        ` ${count('higher')} up, ${count('lower')} down of ${judged.length}; cannot tell ${verdicts.length - judged.length};`,
        `needed ${fixed(100 * quantile(judged.map((v) => v.needed!), 0.5), 0, 3)}%`,
      )
    }
  }
}

if (part('steady')) {
  const against = (title: string, tests: Tested[], truth: (t: Tested) => number | undefined) => {
    console.log(`\n   ${title}`)
    for (const id of METHOD_IDS) {
      const key = id === 'baseline_plus' ? 'lt1' : id === 'mod_dmax' ? 'lt2' : null
      let none = 0
      const rows = tests.flatMap((t) => {
        const real = truth(t)
        if (real === undefined) return []
        // For the two defaults a number that the app would withhold is not counted as an answer.
        const at = key && analyse(t.test, { uncertainty: false, methods: [] }).verdicts[key].grade === 'none' ? null : intensity(t.test, id)
        if (at === null) none++
        return at === null ? [] : [{ athlete: t.athlete, at, real }]
      })
      if (rows.length < 3) continue
      const bias = (v: typeof rows) => mean(v.map((r) => r.at - r.real))
      console.log(
        `   ${METHODS[id].name.padEnd(28)} ${fixed(bias(rows), 0, 5)} W (${range(between(rows, bias), 0)})`.padEnd(54),
        `${fixed(100 * mean(rows.map((r) => r.at / r.real - 1)), 0, 4)}%  sd ${fixed(sd(rows.map((r) => r.at - r.real)), 0, 3)} W`,
        ` r ${fixed(correlation(rows.map((r) => r.at), rows.map((r) => r.real)), 2, 5)}  n=${rows.length}, no answer ${none}`,
      )
    }
  }
  console.log('\n3. Threshold minus the intensity that could be held (90% range of the mean over riders)')
  for (const minutes of [3, 4, 7, 10]) {
    against(`Jamnick, ${minutes}-min stages, against the measured maximal lactate steady state`,
      J.tests.filter((t) => t.when === minutes), (t) => J.steady.get(t.athlete))
  }
  against('Pallarés, 1-min stages, against the steady state as far as the file shows it', P.tests, (t) => P.steady.get(t.athlete))
  for (const [day, later, what] of [[-14, -7, '45-min time trial a week later'], [39, 46, '45-min time trial a week later'], [53, 62, 'race of about 100 min uphill']] as const) {
    against(`Heuberger, 5-min stages, test on day ${day} against a ${what}`, H.tests.filter((t) => t.when === day), (t) => H.trials.get(`${t.athlete} ${later}`))
  }

  // The ventilatory thresholds are in the paper as means only; the file has the breath data, not the readings.
  const own = LEVELS.map((key) => `${NAMES[key]} ${fixed(mean(P.tests.flatMap((t) => intensity(t.test, key === 'lt1' ? 'baseline_plus' : 'mod_dmax') ?? [])), 0, 3)} W`)
  console.log(`\n   Pallarés, mean of all ${P.tests.length} tests: ${own.join(', ')}. In the paper: first ventilatory threshold 200 W, steady state 255 W, second 304 W`)

  // The app says "stopped early" below 6 mmol/L. The Jamnick tests were maximal.
  console.log('\n   Modified Dmax in the Jamnick tests by peak lactate: mean miss of the steady state, %')
  for (const minutes of [3, 4, 7, 10]) {
    const groups = [[0, 4], [4, 6], [6, 99]].map(([low, high]) => {
      const miss = J.tests.filter((t) => t.when === minutes && peak(t) >= low && peak(t) < high).flatMap((t) => {
        const at = intensity(t.test, 'mod_dmax')
        return at === null ? [] : [100 * (at / J.steady.get(t.athlete)! - 1)]
      })
      return `${low}-${high}: ${miss.length ? fixed(mean(miss), 0, 3) : '  -'}% sd ${miss.length > 1 ? fixed(sd(miss), 0, 2) : ' -'} n=${miss.length}`.padEnd(28)
    })
    console.log(`   ${String(minutes).padStart(2)} min  `, ...groups)
  }
}

if (part('ranges')) {
  console.log('\n4a. Differences between two tests, and what the sampling error alone predicts (sd of one test, %)')
  console.log('    inside: the second threshold lies inside the first range; with sampling error alone that would be about 75%')
  for (const [name, set] of Object.entries(sets())) {
    for (const key of LEVELS) {
      const ok = set.filter((p) => [p.first, p.second].every((t) => answered(t, key) && t.analysis[key]!.interval))
      const seen = (v: Pair[]) => ofOne(v.map((p) => change(p, key)))
      const errors = ok.flatMap((p) => [p.first, p.second]).map((t) => (100 * t.analysis[key]!.interval!.sd) / t.analysis[key]!.intensity!)
      const inside = ok.filter((p) => {
        const { low, high } = p.first.analysis[key]!.interval!
        const at = p.second.analysis[key]!.intensity!
        return at >= low && at <= high
      })
      console.log(
        `    ${name.padEnd(25)} ${NAMES[key].padEnd(15)} seen ${fixed(seen(ok), 1, 4)} (${range(between(ok, seen))})`,
        ` sampling ${fixed(Math.sqrt(mean(errors.map((e) => e * e))), 1, 4)} (median ${fixed(quantile(errors, 0.5), 1, 3)})  inside ${fixed((100 * inside.length) / ok.length, 0, 3)}%  n=${ok.length}`,
      )
    }
  }

  console.log('\n4b. Does the grade mean anything? The same difference, by the worse grade of the two tests')
  for (const key of LEVELS) {
    for (const grade of ORDER.slice(0, 3)) {
      const all = sets()
      const ok = [...all['Heuberger, next test'], ...all['Pallarés, 2-5 days apart']].filter((p) =>
        ORDER[Math.max(...[p.first, p.second].map((t) => ORDER.indexOf(t.analysis.verdicts[key].grade)))] === grade)
      const seen = (v: Pair[]) => ofOne(v.map((p) => change(p, key)))
      console.log(`    ${NAMES[key].padEnd(15)} ${grade.padEnd(6)} ${fixed(seen(ok))} (${range(between(ok, seen))})  n=${ok.length}`)
    }
  }

  for (const [name, low, high] of [['4 to 6 mmol/L', 4, 6], ['6 mmol/L or more', 6, 99]] as const) {
    const all = sets()
    const ok = [...all['Heuberger, next test'], ...all['Pallarés, 2-5 days apart']].filter((p) => {
      const lower = Math.min(peak(p.first), peak(p.second))
      return lower >= low && lower < high && answered(p.first, 'lt2') && answered(p.second, 'lt2')
    })
    const seen = (v: Pair[]) => ofOne(v.map((p) => change(p, 'lt2')))
    console.log(`    ${NAMES.lt2.padEnd(15)} lower peak ${name.padEnd(17)} ${fixed(seen(ok))} (${range(between(ok, seen))})  n=${ok.length}`)
  }

  console.log('\n4c. Grades and half-widths of the ranges in the real tests')
  for (const [name, tests, meter] of [
    ['Heuberger (hand-held)', H.tests, METERS.handheld], ['Pallarés (hand-held)', P.tests, METERS.handheld], ['Jamnick (laboratory)', J.tests, METERS.laboratory],
  ] as const) {
    for (const key of LEVELS) {
      const done = tests.map((t) => full(t, meter))
      const half = done.filter((t) => answered(t, key) && t.analysis[key]!.interval)
        .map((t) => (50 * (t.analysis[key]!.interval!.high - t.analysis[key]!.interval!.low)) / t.analysis[key]!.intensity!)
      const grades = ORDER.map((g) => `${g} ${fixed((100 * done.filter((t) => t.analysis.verdicts[key].grade === g).length) / done.length, 0, 2)}%`)
      const early = done.filter((t) => t.analysis.verdicts[key].reasons.some((r) => r.code === 'stopped-early')).length
      console.log(`    ${name.padEnd(22)} ${NAMES[key].padEnd(15)} ±${fixed(quantile(half, 0.5), 1, 4)}%   ${grades.join('  ')}   shaky for "stopped early" ${early} of ${done.length}`)
    }
  }
}

if (part('meter')) {
  // How far the samples lie from the best smooth curve, as a multiple of the error we assume for the meter.
  const scatterOf = (test: StepTest, meter: MeterError) => {
    const { stages } = analyse(test, { uncertainty: false, methods: [] })
    if (stages.length < 6) return []
    const y = stages.map((s) => s.lactate)
    const solver = new Solver(stages.map((s) => s.intensity))
    const { factor, df } = noiseFactor(solver, new Polynomial(solver.polynomial!, y), y, meter)
    // Take the four samples' worth of trust in the published error out again.
    return [{ sum: factor ** 2 * df - 4, df: df - 4 }]
  }
  console.log('\n4d. Scatter around the best curve, as a multiple of the assumed error')
  const report = (name: string, v: { athlete: string; sum: number; df: number }[]) => {
    const pooled = (all: typeof v) => Math.sqrt(all.reduce((s, x) => s + x.sum, 0) / all.reduce((s, x) => s + x.df, 0))
    console.log(`    ${name.padEnd(40)} median ${fixed(quantile(v.map((x) => Math.sqrt(x.sum / x.df)), 0.5), 2, 4)}  pooled ${fixed(pooled(v), 2, 4)}  n=${v.length}`)
  }
  for (const [name, tests, meter] of [
    ['Heuberger (hand-held)', H.tests, METERS.handheld], ['Pallarés (hand-held)', P.tests, METERS.handheld], ['Jamnick (laboratory)', J.tests, METERS.laboratory],
  ] as const) report(name, tests.flatMap((t) => scatterOf(t.test, meter).map((s) => ({ athlete: t.athlete, ...s }))))
  for (const [name, meter] of Object.entries(METERS)) {
    for (const times of [0.7, 1, 1.3]) {
      const next = random(2016)
      const z = normals(next)
      const tests = Array.from({ length: 400 }, (_, i) => {
        const a = athlete(next)
        const read = (v: number) => {
          const noisy = Math.max(0.1, v + times * meterSd(meter, v) * z())
          return name === 'handheld' ? Math.round(noisy * 10) / 10 : noisy
        }
        return scatterOf({ sport: 'cycling', stages: a.x.map((x) => ({ intensity: x, lactate: read(a.lactate(x)) })) }, meter).map((s) => ({ athlete: `${i}`, ...s }))
      })
      report(`made up, ${name}, true error ${times} x`, tests.flat())
    }
  }

  const rows = open('Evaluation of Biosen vs Scout DATA.xlsx')[0]?.rows() ?? []
  const samples: { athlete: string; lab: number; lab1: Cell; lab2: Cell; scout1a: Cell; scout1b: Cell; scout2: Cell }[] = []
  let person = ''
  for (const r of rows) {
    if (typeof r[0] === 'string' && r[0].startsWith('Participant')) person = String(r[1])
    const lab = [r[3], r[4]].filter(isNumber)
    if ((r[0] === 'Rest' || isNumber(r[0])) && lab.length) {
      samples.push({ athlete: person, lab: mean(lab), lab1: r[3], lab2: r[4], scout1a: r[5], scout2: r[6], scout1b: r[7] })
    }
  }
  if (samples.length) {
    console.log(`\n4e. Two readings at the same moment of a step test: sd of one reading, mmol/L. ${samples.length} moments of ${athletes(samples)} people`)
    console.log('    (typical: from the median difference, so that a single bad strip does not count; all: with every reading)')
    for (const [name, a, b, meter] of [
      ['hand-held, same finger twice', 'scout1a', 'scout1b', METERS.handheld], ['hand-held, two fingers', 'scout1a', 'scout2', METERS.handheld],
      ['laboratory, two fingers', 'lab1', 'lab2', METERS.laboratory],
    ] as const) {
      const cells = [[0, 2], [2, 4], [4, 8], [8, 30]].map(([low, high]) => {
        const at = samples.filter((s) => s.lab >= low && s.lab < high && isNumber(s[a]) && isNumber(s[b]))
        const gaps = at.map((s) => Math.abs(Number(s[a]) - Number(s[b])) / Math.SQRT2)
        return `${low}-${high}: ${fixed(quantile(gaps, 0.5) / 0.6745, 2, 4)} all ${fixed(Math.sqrt(mean(gaps.map((g) => g * g))), 2, 4)} assumed ${fixed(meterSd(meter, mean(at.map((s) => s.lab))), 2, 4)}`
      })
      console.log(`    ${name.padEnd(30)}`, cells.join('  | '))
    }
  }
}

/** What the app assumed until January 2027. The values now are 1.5 and 2 times as large. */
const BEFORE = { handheld: { constant: 0.1, proportional: 0.05 }, laboratory: { constant: 0.04, proportional: 0.02 } }

if (part('before')) {
  console.log('\n4f. The same real tests with the error assumed before, and with the one assumed now')
  for (const [name, tests, meters] of [
    ['Heuberger', H.tests, [BEFORE.handheld, METERS.handheld]], ['Pallarés', P.tests, [BEFORE.handheld, METERS.handheld]],
    ['Jamnick', J.tests, [BEFORE.laboratory, METERS.laboratory]],
  ] as const) {
    for (const meter of meters) {
      const done = tests.map((t) => full(t, meter))
      const set = name === 'Jamnick' ? [] : pairs(done)
      const cells = LEVELS.map((key) => {
        const half = done.filter((t) => answered(t, key) && t.analysis[key]!.interval)
          .map((t) => (50 * (t.analysis[key]!.interval!.high - t.analysis[key]!.interval!.low)) / t.analysis[key]!.intensity!)
        const grades = ORDER.map((g) => fixed((100 * done.filter((t) => t.analysis.verdicts[key].grade === g).length) / done.length, 0, 2))
        const judged = set.map((p) => compare(p.first, p.second)[key]).filter((v) => v.verdict !== 'cannot-tell')
        const changed = judged.filter((v) => v.verdict !== 'within-noise').length
        return `${key.toUpperCase()} ±${fixed(quantile(half, 0.5), 1, 4)}%  firm/fair/shaky/none ${grades.join('/')}%` +
          (judged.length ? `  changed ${changed} of ${judged.length}, needed ${fixed(100 * quantile(judged.map((v) => v.needed!), 0.5), 0, 2)}%` : '')
      })
      const odd = done.filter((t) => t.analysis.checks.some((c) => c.code === 'suspect-sample')).length
      console.log(`    ${name.padEnd(10)} ${meter.constant.toFixed(2)} and ${(100 * meter.proportional).toFixed(1)}%   ${cells.join('   ')}   odd sample in ${odd} of ${done.length}`)
    }
  }
}

if (part('hold')) {
  /*
   * A real test has no known answer. So its best smooth curve is taken as the truth, and the test is made again around
   * it with the scatter that the real samples of the same study had, the few wild ones included. Some of that scatter
   * is a curve of another shape and not error, which makes the result a little too gloomy.
   */
  const smooth = (test: StepTest, meter: MeterError) => {
    const { stages } = analyse(test, { uncertainty: false, methods: [] })
    if (stages.length < 6) return null
    const x = stages.map((s) => s.intensity)
    const y = stages.map((s) => s.lactate)
    const solver = new Solver(x)
    const fit = (curve: { at: (x: number) => number }, parameters: number) => {
      const truth = x.map((v) => Math.max(0.3, curve.at(v)))
      const left = y.map((v, i) => (v - truth[i]) / meterSd(meter, truth[i]))
      const df = x.length - parameters
      const scale = Math.sqrt(x.length / df)
      return { x, truth, rest: test.restLactate, left: left.map((v) => v * scale), spread: left.reduce((s, v) => s + v * v, 0) / df }
    }
    const fits = [fit(new Polynomial(solver.polynomial!, y), 4)]
    const exponential = solver.exponential && Exponential.fit(solver.exponential, y)
    if (exponential) fits.push(fit(exponential, 3))
    return fits.sort((a, b) => a.spread - b.spread)[0]
  }
  console.log('\n4g. How often the 90% range holds the true value, when real tests are made again with their own scatter')
  for (const [name, tests, before, now, copies] of [
    ['Heuberger', H.tests, BEFORE.handheld, METERS.handheld, 5], ['Pallarés', P.tests, BEFORE.handheld, METERS.handheld, 30],
    ['Jamnick', J.tests, BEFORE.laboratory, METERS.laboratory, 12],
  ] as const) {
    for (const meter of [before, now]) {
      const next = random(2024)
      const curves = tests.flatMap((t) => smooth(t.test, now) ?? [])
      const pool = curves.flatMap((c) => c.left)
      const again = (sd: number, v: number) => {
        const noisy = Math.max(0.1, v + sd * pool[Math.floor(next() * pool.length)])
        return now === METERS.handheld ? Math.round(noisy * 10) / 10 : noisy
      }
      const hit = { lt1: [] as boolean[], lt2: [] as boolean[] }
      curves.forEach(({ x, truth, rest }, k) => {
        const ideal = analyse({ sport: 'cycling', restLactate: rest, stages: x.map((v, i) => ({ intensity: v, lactate: truth[i] })) }, { uncertainty: false, methods: [] })
        for (let c = 0; c < copies; c++) {
          const test: StepTest = {
            sport: 'cycling', restLactate: rest === undefined ? undefined : again(meterSd(now, rest), rest),
            stages: x.map((v, i) => ({ intensity: v, lactate: again(meterSd(now, truth[i]), truth[i]) })),
          }
          const got = analyse(test, { meter, methods: [], replicates: 200, seed: k * copies + c })
          for (const key of LEVELS) {
            const real = ideal[key]?.intensity
            const interval = got[key]?.interval
            if (real != null && interval && got.verdicts[key].grade !== 'none') hit[key].push(real >= interval.low && real <= interval.high)
          }
        }
      })
      const share = (key: Key) => `${NAMES[key]} ${fixed((100 * hit[key].filter(Boolean).length) / hit[key].length, 0, 3)}% of ${hit[key].length}`
      console.log(`    ${name.padEnd(10)} assumed ${meter.constant.toFixed(2)} and ${(100 * meter.proportional).toFixed(1)}%   ${share('lt1')}   ${share('lt2')}`)
    }
  }
}

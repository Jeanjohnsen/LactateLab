import { describe, expect, it } from 'vitest'
import { METHOD_IDS, type Check, type VerdictReason } from 'lactatelab'
import { da } from './da'
import { en, type Say } from './en'

const say: Say = { at: (v) => `<${v}>`, pct: (v) => `<${v}>`, pace: false }
const stages = [{ intensity: 100 }, { intensity: 130 }]

const REASONS: VerdictReason[] = [
  ...Object.keys(en.noAnswer).map((reason) => ({ code: 'no-answer', reason }) as VerdictReason),
  { code: 'wide-interval', share: 12, below: 15, above: 9 }, { code: 'often-fails', share: 30 }, { code: 'one-stage', stage: 1, without: null, share: 1 },
  { code: 'one-stage', stage: 1, without: 140, share: 1 }, { code: 'few-stages', stages: 5 }, { code: 'stopped-early', peak: 4.2 },
  { code: 'started-high' }, { code: 'early-dip' }, { code: 'last-stage-flat' }, { code: 'suspect-sample', intensity: 130 },
]
const CHECKS: Check[] = [
  { code: 'too-few-stages', severity: 'stop', stages: 3, needed: 4 }, { code: 'few-stages', severity: 'warn', stages: 5 },
  { code: 'missing-samples', severity: 'note', count: 1 }, { code: 'missing-samples', severity: 'note', count: 2 },
  { code: 'stopped-early', severity: 'stop', peak: 2.1 }, { code: 'stopped-early', severity: 'warn', peak: 5.1 },
  { code: 'started-high', severity: 'warn', first: 2.4, baseline: null }, { code: 'early-dip', severity: 'warn', first: 2.4, lowest: 1.2 },
  { code: 'last-stage-flat', severity: 'warn', rise: 0.2, before: 1.9 },
  { code: 'suspect-sample', severity: 'warn', intensity: 130, measured: 3.3, expected: 1.4 },
  { code: 'curve-bends-back', severity: 'warn', at: 200 }, { code: 'thresholds-crossed', severity: 'stop' },
  { code: 'no-rest-sample', severity: 'note' }, { code: 'short-stages', severity: 'warn', minutes: 1 },
  { code: 'short-stages', severity: 'warn', minutes: 2.5 }, { code: 'short-stages', severity: 'note', minutes: 3 },
]

/** What to call the texts with that build a sentence. The others get the words below, whatever they ask for. */
const CALLS: Record<string, unknown[][]> = {
  reason: REASONS.map((r) => [r, say, stages]),
  check: CHECKS.map((c) => [c, say]),
  paceChange: [[0, 0, '/x'], [9, 9, '/x'], [9, -9, '/x']],
  'sheet.cell': [[3, 'Xyz']],
  'sheet.decimal': [[26]],
  'paste.found': [[1, false, 0], [6, true, 1], [6, true, 2]],
  'result.hr': [[157.4]],
  'result.shortStages': [[1, 'LT1'], [2.5, 'LT2']],
  'library.restored': [[1], [3]],
  'day.planText': [['<100>', 1], ['<100>', 2.5]],
  'day.more': [[1], [3]],
  'report.lt1': [['<v>', null], ['<v>', '<hr>']],
  'report.lt2': [['<v>', null], ['<v>', '<hr>']],
  'report.protocol': [[null, 'Xyz'], [2.5, 'Xyz']],
}
const ANY = [['<a>', '<b>', '<c>']]

/** Every text in a language with the path to it: "day.more#1" is what `day.more` says the second time it is called. */
function texts(node: unknown, path = ''): [string, string][] {
  if (typeof node === 'string') return [[path, node]]
  if (typeof node === 'function') return (CALLS[path] ?? ANY).flatMap((args, i) => texts(node(...args), `${path}#${i}`))
  return Object.entries(node as object).flatMap(([key, v]) => texts(v, path ? `${path}.${key}` : key))
}

// Method names have a test of their own: English takes them from the calculations.
const all = (language: typeof en) => new Map(texts({ ...language, methodNames: {} }))
const english = all(en)
const danish = all(da)

/** Right in both languages. */
const SAME = [
  'app', 'units.pace', 'units.mmol', 'nav.test', 'level.LT1.short', 'level.LT2.short', 'zoneNames.coggan.zones.2.0',
  'zoneNames.coggan.zones.4.0', 'sheet.asPace', 'sheet.rpe', 'zones.zone', 'report.sureText.none', 'report.methodLine#0',
]

describe('the Danish texts', () => {
  it('has every text the English has, and none of them empty', () => {
    expect([...danish.keys()].sort()).toEqual([...english.keys()].sort())
    expect([...danish].filter(([path, text]) => text.trim() === '' && english.get(path) !== '')).toEqual([])
  })

  it('has nothing left in English', () => {
    expect([...danish].filter(([path, text]) => text === english.get(path)).map(([path]) => path).sort()).toEqual([...SAME].sort())
  })

  it('has a Danish name for every method that is not called the same', () => {
    expect(METHOD_IDS.filter((id) => !da.methodNames[id])).toEqual(['log_log', 'dmax'])
  })

  it('writes decimals with a comma, fills in every sentence, and uses no dash as a pause', () => {
    for (const [path, text] of [...danish, ...Object.entries(da.methodNames)]) {
      expect(text, path).not.toMatch(/\d\.\d|undefined|NaN|\[object|[\u2013\u2014]|\s-\s/)
    }
  })

  it('passes on what a sentence is about', () => {
    for (const [path, text] of english) {
      for (const [piece] of text.matchAll(/<[^>]+>/g)) expect(danish.get(path), path).toContain(piece)
    }
  })
})

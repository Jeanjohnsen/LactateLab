// Reads a step test out of whatever was on the clipboard: a spreadsheet, a CSV file, a chat message.

import { KM_PER_MILE, parseClock, parseNumber } from './units.ts'
import type { Sport, Stage } from './types.ts'

export interface ParsedTable {
  stages: Stage[]
  restLactate?: number
  /** Set when the text itself says so, by a header or by paces. */
  sport?: Sport
  /** Lines with content that could not be read as a stage. */
  skipped: number
}

type Column = 'intensity' | 'speed' | 'speed-ms' | 'pace' | 'pace-mile' | 'watts' | 'lactate' | 'heartRate' | 'rpe' | 'ignore'

// English and Danish, the two languages the app is meant for. First match wins.
const HEADERS: [RegExp, Column][] = [
  [/mmol|lact|lakt|^la$|^bla/, 'lactate'],
  [/heart|puls|bpm|^hr$|^hf$|slag/, 'heartRate'],
  [/rpe|borg|effort|anstreng/, 'rpe'],
  [/min\s*\/\s*mi|\/\s*mile/, 'pace-mile'],
  [/pace|tempo|min\s*\/\s*km|\/\s*km/, 'pace'],
  [/m\s*\/\s*s/, 'speed-ms'],
  [/km\s*\/?\s*[ht]|speed|fart|hastighed|velocity/, 'speed'],
  [/watt|power|effekt|^w$|\(w\)/, 'watts'],
  [/intensity|intensitet|belastning|load/, 'intensity'],
  [/stage|step|trin|^#$|^no\.?$|^nr\.?$|time|tid|dur|min/, 'ignore'],
]
const REST = /^(rest|resting|hvile|baseline|pre|before|før)\b/i

function split(lines: string[]): string[][] {
  const has = (c: string) => lines.filter((l) => l.includes(c)).length >= lines.length / 2
  const by = (re: RegExp) => lines.map((l) => l.split(re).map((c) => c.trim().replace(/^"|"$/g, '')))
  if (has('\t')) return by(/\t/)
  if (has(';')) return by(/;/)
  if (has('|')) return by(/\|/).map((r) => r.filter((c, i) => c !== '' || (i > 0 && i < r.length - 1)))
  // "100, 1.2, 120" and "100,1.2,120" use commas between values; "100 1,2 120" uses them inside.
  if (has(',') && !lines.some((l) => /\d\s+\d+,\d/.test(l))) return by(/,/)
  return by(/\s{2,}|\s+(?=[\d-])/)
}

/** Strip a trailing unit: "200 W", "1.8 mmol/L", "5:40 /km". */
const bare = (cell: string) => cell.replace(/\s*(w|watts?|mmol(\/l)?|mm|bpm|km\/h|km\/t|kph|\/km|min\/km|slag.*)$/i, '').trim()

const isValue = (cell: string) => parseNumber(bare(cell)) !== null || parseClock(bare(cell)) !== null

export function parseTable(text: string): ParsedTable {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  if (!lines.length) return { stages: [], skipped: 0 }
  const rows = split(lines)
  let columns: Column[] | null = null
  let body = rows
  if (!rows[0].some(isValue) && rows[0].length > 1) {
    const named = rows[0].map((h): Column => HEADERS.find(([re]) => re.test(h.trim().toLowerCase()))?.[1] ?? 'ignore')
    body = rows.slice(1)
    if (named.includes('lactate') && named.some((c) => ['intensity', 'speed', 'speed-ms', 'pace', 'pace-mile', 'watts'].includes(c))) {
      columns = named
    }
  }
  const isRest = (row: string[]) => row.some((c) => REST.test(c)) || parseNumber(bare(row[0])) === 0
  columns ??= guess(body.filter((r) => !isRest(r)))

  const stages: Stage[] = []
  let restLactate: number | undefined
  let skipped = 0
  let sport: Sport | undefined
  const at = (...wanted: Column[]) => columns.findIndex((c) => wanted.includes(c))
  const effort = at('intensity', 'speed', 'speed-ms', 'pace', 'pace-mile', 'watts')
  const kind = columns[effort]
  if (kind === 'watts') sport = 'cycling'
  else if (kind !== 'intensity' && kind !== undefined) sport = 'running'
  const number = (row: string[], i: number) => (i < 0 || row[i] === undefined ? null : parseNumber(bare(row[i])))

  for (const row of body) {
    const lactate = number(row, at('lactate'))
    if (isRest(row)) {
      const values = row.map((c) => parseNumber(bare(c))).filter((v): v is number => v !== null && v > 0 && v < 30)
      const value = lactate ?? values[0]
      if (value !== undefined) restLactate = value
      else skipped++
      continue
    }
    const cell = bare(row[effort] ?? '')
    const time = parseClock(cell)
    let intensity = parseNumber(cell)
    if (time !== null && time > 0) {
      intensity = (3600 / time) * (kind === 'pace-mile' ? KM_PER_MILE : 1)
      sport = 'running'
    } else if (intensity !== null && (kind === 'pace' || kind === 'pace-mile')) {
      // A spreadsheet pace without a colon, 5.40 for 5:40.
      const [m, s = '0'] = cell.replace(',', '.').split('.')
      const seconds = Number(m) * 60 + Number(s.padEnd(2, '0').slice(0, 2))
      intensity = seconds > 0 ? (3600 / seconds) * (kind === 'pace-mile' ? KM_PER_MILE : 1) : null
    } else if (intensity !== null && kind === 'speed-ms') intensity *= 3.6
    if (intensity === null || lactate === null) {
      skipped++
      continue
    }
    const stage: Stage = { intensity, lactate }
    const heartRate = number(row, at('heartRate'))
    const rpe = number(row, at('rpe'))
    if (heartRate !== null) stage.heartRate = heartRate
    if (rpe !== null) stage.rpe = rpe
    stages.push(stage)
  }
  return { stages, skipped, ...(restLactate !== undefined && { restLactate }), ...(sport && { sport }) }
}

/** No header: effort first, then work out which column is which from the size of the numbers. */
function guess(rows: string[][]): Column[] {
  const width = Math.max(0, ...rows.map((r) => r.length))
  const values = Array.from({ length: width }, (_, i) =>
    rows.map((r) => parseNumber(bare(r[i] ?? ''))).filter((v): v is number => v !== null))
  const columns: Column[] = new Array<Column>(width).fill('ignore')
  let first = 0
  // A leading 1, 2, 3, ... is a stage number when there are enough columns left.
  if (width > 2 && rows.length > 2 && rows.every((r, i) => parseNumber(r[0]) === i + 1)) first = 1
  const effort = values[first] ?? []
  const falling = effort.length > 2 && effort.every((v, i) => i === 0 || v < effort[i - 1])
  columns[first] = falling && effort[0] < 12 ? 'pace' : 'intensity'
  const rest = Array.from({ length: width - first - 1 }, (_, i) => i + first + 1).filter((i) => values[i].length)
  const heart = rest.find((i) => values[i].every((v) => v >= 40 && v <= 240))
  const lactate = rest.find((i) => i !== heart && values[i].every((v) => v < 35))
  if (heart !== undefined) columns[heart] = 'heartRate'
  if (lactate !== undefined) columns[lactate] = 'lactate'
  const rpe = rest.find((i) => columns[i] === 'ignore' && values[i].every((v) => v >= 0 && v <= 20))
  if (rpe !== undefined) columns[rpe] = 'rpe'
  return columns
}

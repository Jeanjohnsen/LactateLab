import {
  KM_PER_MILE, METHODS, paceSeconds, parseNumber, parseRunning, runningText, type Analysis, type Level, type MethodId, type RunningUnit, type Sport,
} from 'lactatelab'
import { t } from '@/i18n'
import type { Say } from '@/i18n/en'

/** How intensities are written for one sport: 268 W, 15.2 km/h or 3:57 /km. */
export interface Units {
  sport: Sport
  running: RunningUnit
}

/** A number the way the language writes it: 2.6 or 2,6. Only for the screen: files always have a point. */
export const number = (v: number, digits?: number) => (digits === undefined ? String(v) : v.toFixed(digits)).replace('.', t.decimalMark)

export const isPace = (u: Units) => u.sport === 'running' && u.running !== 'speed'

export function unitName(u: Units): string {
  return u.sport === 'running' ? t.units[u.running] : t.units.watts
}

export function value(v: number, u: Units): string {
  if (u.sport !== 'running') return String(Math.round(v))
  return u.running === 'speed' ? number(v, 1) : runningText(v, u.running)
}

export const withUnit = (v: number, u: Units) => `${value(v, u)} ${unitName(u)}`

/** "255 to 281 W". Paces run from slow to fast, like watts do. */
export const range = (low: number, high: number, u: Units) => `${value(low, u)} ${t.to} ${value(high, u)} ${unitName(u)}`

/** What the input field shows for a stored value. */
export function editable(v: number | null, u: Units): string {
  if (v === null) return ''
  return u.sport === 'running' && u.running !== 'speed' ? runningText(v, u.running) : number(Math.round(v * 10) / 10)
}

export const parse = (text: string, u: Units) => (u.sport === 'running' ? parseRunning(text, u.running) : parseNumber(text))

/** A change with its sign: "+12 W", "+0.6 km/h" or "9 s/km faster". */
export function difference(before: number, after: number, u: Units): string {
  if (!isPace(u)) {
    const d = after - before
    return `${signed(d, u.sport === 'running' ? 1 : 0)} ${unitName(u)}`
  }
  const per = u.running === 'pace-mile' ? KM_PER_MILE : 1
  const seconds = Math.round((paceSeconds(before) - paceSeconds(after)) * per)
  return t.paceChange(Math.abs(seconds), seconds, unitName(u))
}

export const percent = (share: number, digits = 0) => t.percent(number(Math.abs(share) * 100, digits))
export const mmol = (v: number) => number(v, 1)

/** What the sentences about a test need to write its numbers. */
export const sayIn = (u: Units): Say => ({ at: (v) => withUnit(v, u), pct: (share) => percent(share), pace: isPace(u) })

/** The warning that belongs right next to a threshold when the stages were so short that it came out too high. */
export function shortStages(analysis: Analysis, level: Level): string | null {
  const c = analysis.checks.find((c) => c.code === 'short-stages')
  return c?.severity === 'warn' ? t.result.shortStages(c.minutes, level) : null
}

export const signed = (v: number, digits = 0) =>
  `${Number(v.toFixed(digits)) === 0 ? '' : v > 0 ? '+' : '\u2212'}${number(Math.abs(v), digits)}`

export function dateText(iso: string): string {
  if (!iso) return t.noDate
  const d = new Date(`${iso}T12:00:00`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(t.locale, { day: 'numeric', month: 'long', year: 'numeric' })
}

/** What the method is called in this language. */
export const methodName = (id: MethodId) => t.methodNames[id] ?? METHODS[id].name

/** The made-up athletes are stored under one name and shown in the language of the app. */
export const athleteName = (s: { example: boolean; athlete: string }) => (s.example && t.example.names[s.athlete]) || s.athlete

/** "Cheng et al., 1992" out of the full reference. */
export function shortSource(text: string): string {
  const year = /\b(19|20)\d\d\b/.exec(text)?.[0] ?? ''
  return `${text.split('. ')[0]}, ${year}`.replace('et al,', 'et al.,')
}

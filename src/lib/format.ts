import { KM_PER_MILE, paceSeconds, parseNumber, parseRunning, runningText, type RunningUnit, type Sport } from 'lactatelab'
import { en as t } from '@/i18n'

/** How intensities are written for one sport: 268 W, 15.2 km/h or 3:57 /km. */
export interface Units {
  sport: Sport
  running: RunningUnit
}

export const isPace = (u: Units) => u.sport === 'running' && u.running !== 'speed'

export function unitName(u: Units): string {
  return u.sport === 'running' ? t.units[u.running] : t.units.watts
}

export function value(v: number, u: Units): string {
  if (u.sport !== 'running') return String(Math.round(v))
  return u.running === 'speed' ? v.toFixed(1) : runningText(v, u.running)
}

export const withUnit = (v: number, u: Units) => `${value(v, u)} ${unitName(u)}`

/** "255 to 281 W". Paces run from slow to fast, like watts do. */
export const range = (low: number, high: number, u: Units) => `${value(low, u)} ${t.to} ${value(high, u)} ${unitName(u)}`

/** What the input field shows for a stored value. */
export function editable(v: number | null, u: Units): string {
  if (v === null) return ''
  return u.sport === 'running' ? runningText(v, u.running) : String(Math.round(v * 10) / 10)
}

export const parse = (text: string, u: Units) => (u.sport === 'running' ? parseRunning(text, u.running) : parseNumber(text))

/** A change with its sign: "+12 W", "+0.6 km/h" or "9 s/km faster". */
export function difference(before: number, after: number, u: Units): string {
  if (!isPace(u)) {
    const d = after - before
    const text = u.sport === 'running' ? Math.abs(d).toFixed(1) : String(Math.round(Math.abs(d)))
    const sign = Number(text) === 0 ? '' : d > 0 ? '+' : '\u2212'
    return `${sign}${text} ${unitName(u)}`
  }
  const per = u.running === 'pace-mile' ? KM_PER_MILE : 1
  const seconds = Math.round((paceSeconds(before) - paceSeconds(after)) * per)
  return t.paceChange(Math.abs(seconds), seconds, unitName(u))
}

export const percent = (share: number, digits = 0) => `${(Math.abs(share) * 100).toFixed(digits)}%`
export const mmol = (v: number) => v.toFixed(1)
export const signed = (v: number, digits = 0) =>
  `${Number(v.toFixed(digits)) === 0 ? '' : v > 0 ? '+' : '\u2212'}${Math.abs(v).toFixed(digits)}`

export function dateText(iso: string): string {
  if (!iso) return t.noDate
  const d = new Date(`${iso}T12:00:00`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(t.locale, { day: 'numeric', month: 'long', year: 'numeric' })
}

/** "Cheng et al., 1992" out of the full reference. */
export function shortSource(text: string): string {
  const year = /\b(19|20)\d\d\b/.exec(text)?.[0] ?? ''
  return `${text.split('. ')[0]}, ${year}`.replace('et al,', 'et al.,')
}

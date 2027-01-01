// Conversions. Running is stored as km/h and rowing as watts, so that a higher number is always harder.

export const KM_PER_MILE = 1.609344

/** Seconds per kilometre at a speed in km/h; the same formula converts back. */
export function paceSeconds(kmh: number): number {
  return 3600 / kmh
}

/** Seconds per 500 m on a Concept2 ergometer: watts = 2.80 / (seconds per metre)³. */
export function splitSeconds(watts: number): number {
  return 500 * Math.cbrt(2.8 / watts)
}

export function wattsFromSplit(seconds: number): number {
  return 2.8 / (seconds / 500) ** 3
}

/** 340 becomes "5:40". */
export function clock(seconds: number): string {
  const total = Math.round(seconds)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** "5:40" becomes 340. Null when it is not a time. */
export function parseClock(text: string): number | null {
  const m = /^(\d{1,3}):([0-5]?\d)$/.exec(text.trim())
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

/** A number with a decimal point or a decimal comma. Null for anything else. */
export function parseNumber(text: string): number | null {
  const s = text.trim().replace(',', '.')
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null
}

export type RunningUnit = 'speed' | 'pace' | 'pace-mile'

/**
 * A running intensity as typed, in km/h. A colon always means pace. Without one the chosen unit decides, and a pace
 * may be typed as 5.40, 5,40, 540 or 5.
 */
export function parseRunning(text: string, unit: RunningUnit): number | null {
  const s = text.trim()
  const perKm = unit === 'pace-mile' ? KM_PER_MILE : 1
  const fromPace = (seconds: number) => (seconds > 0 ? (3600 / seconds) * perKm : null)
  if (s.includes(':')) {
    const seconds = parseClock(s)
    return seconds === null ? null : fromPace(seconds)
  }
  const value = parseNumber(s)
  if (value === null || value <= 0) return null
  if (unit === 'speed') return value
  const parts = /^(\d{1,2})[.,](\d{1,2})$/.exec(s)
  if (parts) {
    const seconds = Number(parts[2].padEnd(2, '0'))
    return seconds > 59 ? null : fromPace(Number(parts[1]) * 60 + seconds)
  }
  if (/^\d{3,4}$/.test(s)) {
    const seconds = Number(s.slice(-2))
    return seconds > 59 ? null : fromPace(Number(s.slice(0, -2)) * 60 + seconds)
  }
  return Number.isInteger(value) ? fromPace(value * 60) : null
}

export function runningText(kmh: number, unit: RunningUnit): string {
  if (unit === 'speed') return String(Math.round(kmh * 10) / 10)
  return clock(unit === 'pace' ? paceSeconds(kmh) : paceSeconds(kmh) * KM_PER_MILE)
}

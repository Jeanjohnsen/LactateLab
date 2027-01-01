// The whole library in one file, and back again. And one test as a table for other programs.

import { METHODS, zoneModels, type MethodId } from 'lactatelab'
import type { Session } from '@/state/session'
import { DEFAULT_PROTOCOLS, newSession } from '@/state/session'
import { fromOldTest } from './library'

const FORMAT = 'lactatelab-backup'

export function toBackup(sessions: Session[]): string {
  return JSON.stringify({ format: FORMAT, version: 1, exportedAt: new Date().toISOString(), tests: sessions }, null, 2)
}

/** One test as CSV. The app reads it back, and so do a spreadsheet and R. */
export function toCsv(s: Session): string {
  const line = (...cells: (string | number | null)[]) => cells.map((c) => c ?? '').join(',')
  return [
    line(s.sport === 'running' ? 'speed_kmh' : 'power_w', 'lactate', 'heart_rate', 'rpe'),
    ...(s.restLactate === null ? [] : [line(0, s.restLactate, null, null)]),
    ...s.rows.filter((r) => r.intensity !== null && r.lactate !== null).map((r) => line(r.intensity, r.lactate, r.heartRate, r.rpe)),
  ].join('\n') + '\n'
}

/** The same content always gives the same id, so that reading a file twice does not double the library. */
function contentId(text: string): string {
  let hash = 5381
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0
  return `old-${hash.toString(36)}-${text.length}`
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const numberOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** Reads a backup, or a .lactate.json file from the first version of the app. Null when it is neither. */
export function fromBackup(text: string): Session[] | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObject(data)) return null
  if (data.format === FORMAT && Array.isArray(data.tests)) {
    return data.tests.filter(isObject).flatMap((raw): Session[] => {
      const sport = raw.sport
      if ((sport !== 'cycling' && sport !== 'running' && sport !== 'rowing') || !Array.isArray(raw.rows)) return []
      const rows = raw.rows.filter(isObject).map((r) => ({
        intensity: numberOrNull(r.intensity), lactate: numberOrNull(r.lactate),
        heartRate: numberOrNull(r.heartRate), rpe: numberOrNull(r.rpe),
      }))
      const fresh = newSession(sport, DEFAULT_PROTOCOLS[sport])
      const given = raw as Partial<Session>
      const known = (m: MethodId | undefined, fallback: MethodId) => (m && Object.hasOwn(METHODS, m) ? m : fallback)
      // A file can come from anywhere, so nothing in it decides more than a value of the right kind.
      const session: Session = {
        ...fresh, ...given, sport, rows,
        athlete: String(given.athlete ?? ''), date: String(given.date ?? ''), notes: String(given.notes ?? ''),
        example: given.example === true, massKg: numberOrNull(given.massKg), restLactate: numberOrNull(given.restLactate),
        stageMinutes: numberOrNull(given.stageMinutes), lastStageMinutes: numberOrNull(given.lastStageMinutes),
        meter: given.meter === 'laboratory' ? 'laboratory' : 'handheld',
        lt1: known(given.lt1, fresh.lt1), lt2: known(given.lt2, fresh.lt2),
        zoneModel: zoneModels(sport).find((m) => m === given.zoneModel) ?? fresh.zoneModel,
      }
      // Row numbers of one desktop database mean nothing in another.
      const id = typeof raw.id === 'string' && !raw.id.startsWith('row-') ? raw.id : contentId(JSON.stringify([raw.athlete, raw.date, rows]))
      return [{ ...session, id }]
    })
  }
  if (Array.isArray(data.stages)) {
    const old = data as unknown as Parameters<typeof fromOldTest>[1]
    return [fromOldTest(contentId(text), old)]
  }
  return null
}

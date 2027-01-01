// Saved tests. IndexedDB in a browser, the SQLite file in the desktop app, behind the same three calls.

import type { MethodId, Sport } from 'lactatelab'
import { DEFAULT_LT1, DEFAULT_LT2 } from 'lactatelab'
import type { Row, Session } from '@/state/session'
import { isDesktop } from './platform'

export interface Library {
  list(): Promise<Session[]>
  /** Adds the test, or replaces the one with the same id. */
  save(session: Session): Promise<void>
  remove(id: string): Promise<void>
}

/* ---- browser ---- */

const STORE = 'tests'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('lactatelab', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function inStore<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const request = act(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

const browserLibrary: Library = {
  list: () => inStore<Session[]>('readonly', (s) => s.getAll()),
  async save(session) {
    await inStore('readwrite', (s) => s.put(session))
    // Ask the browser not to clear the library when space runs low. It may say no.
    void navigator.storage?.persist?.()
  },
  async remove(id) {
    await inStore('readwrite', (s) => s.delete(id))
  },
}

/* ---- desktop ---- */

export interface TestRow {
  id: number
  uid: string | null
  athlete_name: string
  sport: string
  date: string | null
  body_mass_kg: number | null
  primary_method: string | null
  stages_json: string
  session_json: string | null
  created_at: string
}

/** Method names of the first version that are called something else now. */
const OLD_METHODS: Partial<Record<string, MethodId>> = {
  fixed_2: 'fixed_2', fixed_4: 'fixed_4', log_log: 'log_log', dmax: 'dmax', mod_dmax: 'mod_dmax', segmented: 'ltp2', iat: 'iat',
}

interface OldStage {
  intensity: number
  lactate: number
  heartRate?: number
  rpe?: number
}

const LT1_METHODS = ['fixed_2', 'log_log']

/** A test saved by the first version of the app, in its database or in a .lactate.json file. */
export function fromOldTest(
  id: string,
  old: { athleteName?: string; sport?: string; date?: string; bodyMassKg?: number; primaryMethod?: string; stages: OldStage[] },
): Session {
  const method = OLD_METHODS[old.primaryMethod ?? '']
  const sport: Sport = old.sport === 'running' || old.sport === 'rowing' ? old.sport : 'cycling'
  const rest = old.stages.find((s) => s.intensity === 0)
  return {
    id, sport, example: false,
    athlete: old.athleteName ?? '',
    date: old.date ?? '',
    massKg: old.bodyMassKg ?? null,
    restLactate: rest?.lactate ?? null,
    rows: old.stages
      .filter((s) => s.intensity > 0)
      .map((s): Row => ({ intensity: s.intensity, lactate: s.lactate, heartRate: s.heartRate ?? null, rpe: s.rpe ?? null })),
    stageMinutes: null, lastStageMinutes: null, meter: 'handheld',
    lt1: method && LT1_METHODS.includes(method) ? method : DEFAULT_LT1,
    lt2: method && !LT1_METHODS.includes(method) ? method : DEFAULT_LT2,
    zoneModel: 'five', notes: '', savedAt: null,
  }
}

export function fromTestRow(r: TestRow): Session {
  const savedAt = r.created_at.includes('T') ? r.created_at : `${r.created_at.replace(' ', 'T')}Z`
  if (r.session_json) {
    const session = JSON.parse(r.session_json) as Session
    return { ...session, savedAt: session.savedAt ?? savedAt }
  }
  const old = {
    athleteName: r.athlete_name, sport: r.sport, date: r.date ?? undefined, bodyMassKg: r.body_mass_kg ?? undefined,
    primaryMethod: r.primary_method ?? undefined, stages: JSON.parse(r.stages_json) as OldStage[],
  }
  return { ...fromOldTest(`row-${r.id}`, old), savedAt }
}

interface SqlDatabase {
  select: <T>(query: string, values?: unknown[]) => Promise<T>
  execute: (query: string, values?: unknown[]) => Promise<{ lastInsertId?: number }>
}

export function sqlLibrary(db: SqlDatabase): Library {
  /** Rows from the first version have no uid yet and are addressed by their number. */
  const MATCH = '(uid = $1 OR (uid IS NULL AND id = $2))'
  const key = (id: string) => [id, id.startsWith('row-') ? Number(id.slice(4)) : -1]
  return {
    async list() {
      const rows = await db.select<TestRow[]>(
        'SELECT t.*, a.name AS athlete_name FROM test t JOIN athlete a ON a.id = t.athlete_id',
      )
      return rows.map(fromTestRow)
    },
    async save(session) {
      const name = session.athlete.trim() || 'Unnamed'
      const found = await db.select<{ id: number }[]>('SELECT id FROM athlete WHERE name = $1 LIMIT 1', [name])
      const athlete = found[0]?.id ?? Number((await db.execute('INSERT INTO athlete (name) VALUES ($1)', [name])).lastInsertId)
      const stages = session.rows.filter((r) => r.intensity !== null && r.lactate !== null)
      const values = [
        athlete, session.sport, session.date || null, session.massKg, session.lt2, JSON.stringify(stages), JSON.stringify(session),
      ]
      const existing = await db.select<{ id: number }[]>(`SELECT id FROM test WHERE ${MATCH}`, key(session.id))
      if (existing.length) {
        await db.execute(
          `UPDATE test SET athlete_id = $1, sport = $2, date = $3, body_mass_kg = $4, primary_method = $5,
             stages_json = $6, session_json = $7, uid = $8 WHERE id = $9`,
          [...values, session.id, existing[0].id],
        )
      } else {
        await db.execute(
          `INSERT INTO test (athlete_id, sport, date, body_mass_kg, primary_method, stages_json, session_json, uid)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [...values, session.id],
        )
      }
    },
    async remove(id) {
      await db.execute(`DELETE FROM test WHERE ${MATCH}`, key(id))
    },
  }
}

async function desktopLibrary(): Promise<Library> {
  const { default: Database } = await import('@tauri-apps/plugin-sql')
  return sqlLibrary(await Database.load('sqlite:lactate.db'))
}

let current: Promise<Library> | null = null

export function library(): Promise<Library> {
  current ??= isDesktop() ? desktopLibrary() : Promise.resolve(browserLibrary)
  return current
}

/** Newest test first. */
export const byDate = (a: Session, b: Session) => b.date.localeCompare(a.date) || (b.savedAt ?? '').localeCompare(a.savedAt ?? '')

/** The latest earlier test of the same athlete in the same sport. */
export function earlierTest(tests: Session[], s: Session): Session | undefined {
  return [...tests].sort(byDate).find((o) => o.id !== s.id && o.sport === s.sport && o.athlete.trim() === s.athlete.trim() && o.date <= s.date)
}

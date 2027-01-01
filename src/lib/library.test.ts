// @vitest-environment node
// The desktop library against a real SQLite file format, built by the same SQL as the app runs.

import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'
import { exampleCycling } from '@/state/examples'
import { sqlLibrary } from './library'

const [first, second] = [...readFileSync('src-tauri/src/lib.rs', 'utf8').matchAll(/sql: r#"([\s\S]*?)"#/g)].map((m) => m[1])

let db: DatabaseSync
const named = (values: unknown[] = []) => Object.fromEntries(values.map((v, i) => [`$${i + 1}`, v as string | number | null]))
const library = () =>
  sqlLibrary({
    select: async <T>(q: string, v?: unknown[]) => db.prepare(q).all(named(v)) as T,
    execute: async (q, v) => ({ lastInsertId: Number(db.prepare(q).run(named(v)).lastInsertRowid) }),
  })

beforeEach(() => {
  db = new DatabaseSync(':memory:')
  db.exec(first)
  db.exec(`INSERT INTO athlete (name) VALUES ('Example, first version')`)
  db.exec(`INSERT INTO test (athlete_id, sport, date, primary_method, stages_json)
           VALUES (1, 'cycling', '2025-02-01', 'mod_dmax', '[{"intensity":100,"lactate":1.1},{"intensity":130,"lactate":1.4}]')`)
  db.exec(second)
})

describe('the desktop library', () => {
  it('still reads tests saved by the first version', async () => {
    const [old] = await library().list()
    expect(old).toMatchObject({ athlete: 'Example, first version', sport: 'cycling', lt2: 'mod_dmax', date: '2025-02-01' })
    expect(old.rows.map((r) => r.lactate)).toEqual([1.1, 1.4])
  })
  it('saves, changes and deletes', async () => {
    const lib = library()
    const test = { ...exampleCycling(), notes: 'Slept badly', savedAt: '2026-11-14T10:00:00.000Z' }
    await lib.save(test)
    await lib.save({ ...test, notes: 'Slept well' })
    const saved = (await lib.list()).filter((s) => s.id === test.id)
    expect(saved).toEqual([{ ...test, notes: 'Slept well' }])
    await lib.remove(test.id)
    expect(await lib.list()).toHaveLength(1)
  })
  it('changes an old test in place, and a deleted one comes back once', async () => {
    const lib = library()
    const [old] = await lib.list()
    await lib.save({ ...old, notes: 'Changed' })
    expect(await lib.list()).toMatchObject([{ id: old.id, notes: 'Changed' }])
    await lib.remove(old.id)
    expect(await lib.list()).toHaveLength(0)
    await lib.save(old)
    await lib.save(old)
    expect(await lib.list()).toMatchObject([{ id: old.id }])
  })
})

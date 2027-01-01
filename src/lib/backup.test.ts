import { describe, expect, it } from 'vitest'
import { examples } from '@/state/examples'
import { parseTable } from 'lactatelab'
import { fromBackup, toBackup, toCsv } from './backup'

it('a test survives a trip through CSV', () => {
  for (const s of examples()) {
    const back = parseTable(toCsv(s))
    expect(back).toMatchObject({ restLactate: s.restLactate, skipped: 0, sport: s.sport })
    expect(back.stages).toEqual(s.rows)
  }
})

describe('the backup file', () => {
  it('gives the same tests back', () => {
    expect(fromBackup(toBackup(examples()))).toEqual(examples())
  })
  it('reads a .lactate.json from the first version, and twice is still one test', () => {
    const old = JSON.stringify({
      sport: 'running', athleteName: 'Example', date: '2025-03-01', primaryMethod: 'log_log',
      stages: [{ intensity: 0, lactate: 1.1 }, { intensity: 12, lactate: 1.4, heartRate: 140 }, { intensity: 13, lactate: 2 }],
    })
    const [a] = fromBackup(old)!
    expect(a).toMatchObject({ sport: 'running', athlete: 'Example', restLactate: 1.1, lt1: 'log_log' })
    expect(a.rows).toHaveLength(2)
    expect(fromBackup(old)![0].id).toBe(a.id)
  })
  it('says no to other files', () => {
    for (const text of ['', 'not json', '[]', '{"a":1}', 'null']) expect(fromBackup(text)).toBeNull()
  })
  it('does not trust the values inside', () => {
    const [s] = fromBackup(JSON.stringify({
      format: 'lactatelab-backup', tests: [{ id: 'x', sport: 'cycling', lt1: 'toString', zoneModel: 7, massKg: '<b>', rows: [{ intensity: '100', lactate: 2 }] }],
    }))!
    expect(s).toMatchObject({ lt1: 'baseline_plus', zoneModel: 'five', massKg: null })
    expect(s.rows[0].intensity).toBeNull()
  })
})

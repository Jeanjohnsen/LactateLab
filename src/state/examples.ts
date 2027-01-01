// Invented tests. The numbers were written by hand to look like ordinary ones; they belong to nobody.

import type { Sport } from 'lactatelab'
import type { Row, Session } from './session'

const rows = (values: [intensity: number, lactate: number, heartRate: number, rpe: number][]): Row[] =>
  values.map(([intensity, lactate, heartRate, rpe]) => ({ intensity, lactate, heartRate, rpe }))

const base = (id: string, sport: Sport, athlete: string, date: string): Omit<Session, 'rows' | 'restLactate'> => ({
  id, example: true, athlete, date, sport, massKg: sport === 'running' ? 62 : 68, stageMinutes: 4, lastStageMinutes: null,
  meter: 'handheld', lt1: 'baseline_plus', lt2: 'mod_dmax', zoneModel: 'five', notes: '', savedAt: null,
})

export const exampleCycling = (): Session => ({
  ...base('example-cycling-2', 'cycling', 'Example rider', '2026-11-14'),
  restLactate: 1,
  rows: rows([
    [120, 1, 108, 8], [155, 1.1, 120, 9], [190, 1.3, 132, 11], [225, 1.7, 145, 12], [260, 2.6, 157, 14],
    [295, 4.5, 169, 17], [330, 8.3, 180, 19],
  ]),
})

const exampleCyclingBefore = (): Session => ({
  ...base('example-cycling-1', 'cycling', 'Example rider', '2026-05-09'),
  restLactate: 1.1,
  rows: rows([
    [120, 1.1, 112, 8], [155, 1.2, 125, 10], [190, 1.6, 138, 12], [225, 2.5, 151, 14], [260, 4.4, 164, 16], [295, 8.2, 177, 19],
  ]),
})

const exampleRunning = (): Session => ({
  ...base('example-running-1', 'running', 'Example runner', '2026-10-03'),
  restLactate: 1.2,
  rows: rows([
    [11, 1.2, 132, 8], [12, 1.3, 141, 9], [13, 1.5, 149, 11], [14, 2, 157, 13], [15, 3.1, 166, 15], [16, 5.1, 175, 17],
    [17, 9, 184, 19],
  ]),
})

export const examples = (): Session[] => [exampleCycling(), exampleCyclingBefore(), exampleRunning()]

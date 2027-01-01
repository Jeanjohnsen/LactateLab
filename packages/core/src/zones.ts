import { measuredAt } from './analyse.ts'
import type { Sport, Stage } from './types.ts'

/**
 * - `five`: two zones below LT1, one between the thresholds, two above LT2. The thresholds sit where Seiler (2010,
 *   doi:10.1123/ijspp.5.3.276) puts them. No marker separates zone 1 from 2 or 4 from 5; those two cuts are ours.
 * - `three`: below LT1, between, above LT2.
 * - `coggan`: seven power zones in percent of LT2. They were made for functional threshold power, which is not the
 *   same thing. Cycling only.
 */
export type ZoneModel = 'five' | 'three' | 'coggan'

export interface Zone {
  /** 1 is the easiest. */
  number: number
  from: number | null
  to: number | null
  /** Heart rate at the two ends, where the test measured it. */
  heartRateFrom: number | null
  heartRateTo: number | null
}

export interface ZoneInput {
  model: ZoneModel
  sport: Sport
  lt1: number | null
  lt2: number | null
  stages: Stage[]
}

/** The zone 1 to 2 cut as a share of LT1: about 66% of maximal oxygen uptake, where Seiler (2010) puts it. */
const EASY_SHARE: Record<Sport, number> = { cycling: 0.75, rowing: 0.75, running: 0.8 }
/** Coggan and Allen: upper limits in percent of functional threshold power. */
const COGGAN = [0.55, 0.75, 0.9, 1.05, 1.2, 1.5]

export function zoneModels(sport: Sport): ZoneModel[] {
  return sport === 'cycling' ? ['five', 'three', 'coggan'] : ['five', 'three']
}

/** Null when the thresholds the model needs are missing. */
export function zones({ model, sport, lt1, lt2, stages }: ZoneInput): Zone[] | null {
  let cuts: number[]
  if (lt2 === null) return null
  if (model === 'coggan') {
    if (sport !== 'cycling') return null
    cuts = COGGAN.map((share) => share * lt2)
  } else {
    if (lt1 === null || lt1 >= lt2) return null
    const peak = stages[stages.length - 1]?.intensity ?? lt2
    cuts = model === 'three' ? [lt1, lt2] : [EASY_SHARE[sport] * lt1, lt1, lt2, (lt2 + Math.max(peak, lt2 * 1.04)) / 2]
  }
  const ends = [null, ...cuts, null]
  const hr = (x: number | null) => (x === null ? null : measuredAt(stages, 'heartRate', x))
  return ends.slice(1).map((to, i) => {
    const from = ends[i]
    return { number: i + 1, from, to, heartRateFrom: hr(from), heartRateTo: hr(to) }
  })
}

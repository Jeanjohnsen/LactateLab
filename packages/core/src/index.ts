export { analyse, cleanTest, GRADE_LIMITS, measuredAt, scatter, type CleanTest } from './analyse.ts'
export {
  compare, type Change, type ChangeVerdict, type CompareNote, type CompareOptions, type Comparison, type SameEffort,
} from './compare.ts'
export { DEFAULT_LT1, DEFAULT_LT2, METHOD_IDS, METHODS, type MethodInfo, type Reference } from './methods.ts'
export { METERS, meterSd } from './noise.ts'
export { parseTable, type ParsedTable } from './parse.ts'
export {
  clock, KM_PER_MILE, paceSeconds, parseClock, parseNumber, parseRunning, runningText, splitSeconds, wattsFromSplit,
  type RunningUnit,
} from './units.ts'
export { zoneModels, zones, type Zone, type ZoneInput, type ZoneModel } from './zones.ts'
export type * from './types.ts'

import { useDeferredValue, useMemo } from 'react'
import { analyse, METERS, type Analysis } from 'lactatelab'
import { toStepTest, type Session } from '@/state/session'

/** The chosen pair with intervals: quick enough to follow every keystroke. */
export function analyseSession(s: Session): Analysis {
  return analyse(toStepTest(s), { lt1: s.lt1, lt2: s.lt2, meter: METERS[s.meter], methods: [s.lt1, s.lt2] })
}

export const useAnalysis = (session: Session) => useMemo(() => analyseSession(session), [session])

/** Every method with intervals. Takes longer, so it may lag a little behind the typing. */
export function useAllMethods(session: Session): Analysis {
  const settled = useDeferredValue(session)
  return useMemo(
    () => analyse(toStepTest(settled), { lt1: settled.lt1, lt2: settled.lt2, meter: METERS[settled.meter] }),
    [settled],
  )
}

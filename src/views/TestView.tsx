import { useEffect, useRef, useState } from 'react'
import { ArrowDown, Save } from 'lucide-react'
import { zones as zonesOf, type Analysis } from 'lactatelab'
import { Figure } from '@/components/Figure'
import { Methods } from '@/components/Methods'
import { Checks, Result } from '@/components/Result'
import { LevelKey, type Notify } from '@/components/ui'
import { Sheet } from '@/components/Sheet'
import { ZoneSection } from '@/components/Zones'
import { en as t } from '@/i18n'
import { withUnit, type Units } from '@/lib/format'
import { library } from '@/lib/library'
import { useStore } from '@/state/session'

interface Props {
  analysis: Analysis
  units: Units
  notify: Notify
}

export function TestView({ analysis, units, notify }: Props) {
  const { session, patch } = useStore()
  const [how, setHow] = useState(false)
  const { lt1, lt2, verdicts, stages } = analysis
  const result = useRef<HTMLDivElement>(null)
  const [below, setBelow] = useState(false)
  useEffect(() => {
    if (!result.current || !('IntersectionObserver' in window)) return
    const seen = new IntersectionObserver(([e]) => setBelow(!e.isIntersecting && e.boundingClientRect.top > 0), { rootMargin: '0px 0px -180px' })
    seen.observe(result.current)
    return () => seen.disconnect()
  }, [])
  const usable = verdicts.lt2.grade !== 'none'
  const zones = usable
    ? zonesOf({
        model: session.zoneModel, sport: session.sport, stages,
        lt1: verdicts.lt1.grade === 'none' ? null : lt1?.intensity ?? null,
        lt2: lt2?.intensity ?? null,
      })
    : null

  const save = async () => {
    const saved = { ...session, savedAt: new Date().toISOString() }
    try {
      await (await library()).save(saved)
      patch({ savedAt: saved.savedAt })
      notify(t.sheet.saved)
    } catch {
      notify(t.sheet.saveFailed)
    }
  }

  return (
    <div className="lg:grid lg:grid-cols-[25rem_1fr]">
      <div className="bg-sheet px-4 py-6 sm:px-6 lg:min-h-[calc(100vh-4rem)]">
        <Sheet units={units} notify={notify} />
        {!session.example && (
          <button type="button" className="button mt-4 w-full" disabled={!analysis.curve} onClick={() => void save()}>
            <Save size={18} aria-hidden />{session.savedAt ? t.sheet.saveChanges : t.sheet.save}
          </button>
        )}
      </div>
      <div className="min-w-0 space-y-12 px-4 py-8 sm:px-6 lg:max-w-4xl lg:px-10" ref={result}>
        <Result analysis={analysis} units={units} />
        {analysis.curve && (
          <section aria-label={t.chart.title}>
            <h2 className="mb-3 text-xl">{t.chart.title}</h2>
            <Figure analysis={analysis} units={units} zones={zones} how={how} />
            <p className="text-sm text-ink-2">{t.chart.band}</p>
            <label className="mt-1 flex min-h-11 w-fit cursor-pointer items-center gap-2.5">
              <input type="checkbox" className="size-5 accent-(--action)" checked={how} onChange={(e) => setHow(e.target.checked)} />
              {t.chart.how}
            </label>
          </section>
        )}
        {(analysis.curve || stages.length > 0) && <Checks analysis={analysis} units={units} />}
        {analysis.curve && (
          <>
            <ZoneSection zones={zones} model={session.zoneModel} units={units} sport={session.sport}
              shaky={verdicts.lt1.grade === 'shaky' || verdicts.lt2.grade === 'shaky'} onModel={(zoneModel) => patch({ zoneModel })} />
            <Methods units={units} />
          </>
        )}
      </div>
      {/* On a phone the answer is below the numbers, so it follows along while they are typed. */}
      {below && analysis.curve && (
        <button type="button" onClick={() => result.current?.scrollIntoView()}
          className="fixed inset-x-0 bottom-[calc(4.1rem+env(safe-area-inset-bottom))] z-20 flex min-h-13 items-center justify-between gap-3 border-t border-line bg-paper px-4 text-left lg:hidden">
          <span className="flex flex-wrap gap-x-5">
            {([['LT1', lt1, verdicts.lt1], ['LT2', lt2, verdicts.lt2]] as const).map(([level, th, v]) => (
              <span key={level} className="inline-flex items-center gap-2"><LevelKey level={level} />{level}{' '}
                <span className="font-semibold">{th?.intensity && v.grade !== 'none' ? withUnit(th.intensity, units) : '?'}</span>
              </span>
            ))}
          </span>
          <span className="sr-only">{t.result.show}</span><ArrowDown size={20} aria-hidden />
        </button>
      )}
    </div>
  )
}

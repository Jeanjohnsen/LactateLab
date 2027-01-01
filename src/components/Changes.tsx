import type { Comparison, SameEffort } from 'lactatelab'
import { t } from '@/i18n'
import { difference, mmol, percent, signed, withUnit, type Units } from '@/lib/format'
import { LevelKey } from './ui'

/** What moved, in words first. */
export function Changes({ result, units }: { result: Comparison; units: Units }) {
  return (
    <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
      {[result.lt1, result.lt2].map((c) => {
        const needed = c.needed === null ? '' : percent(c.needed)
        const known = c.change !== null && c.verdict !== 'cannot-tell'
        return (
          <section key={c.level} aria-label={t.level[c.level].name} data-change={c.level}>
            <h2 className="flex items-baseline gap-2 text-lg"><LevelKey level={c.level} />{t.compare.verdict[c.verdict](t.level[c.level].short)}</h2>
            {known && (
              <>
                <p className="mt-1 text-3xl font-semibold">
                  {difference(c.before!.intensity!, c.after!.intensity!, units)}
                  <span className="ml-2 text-lg font-normal">{t.percent(signed(c.share! * 100))}</span>
                </p>
                <p className="text-ink-2">{withUnit(c.before!.intensity!, units)} {t.to} {withUnit(c.after!.intensity!, units)}</p>
              </>
            )}
            <p className="mt-1">{t.compare.why[c.verdict](needed)}{known && c.limitedByTest && ` ${t.compare.limited}`}</p>
          </section>
        )
      })}
    </div>
  )
}

export function SameEffortTable({ rows, units }: { rows: SameEffort[]; units: Units }) {
  const withHr = rows.some((r) => r.heartRate)
  const pair = (a: string, b: string, d: string) => (
    <>{a} {t.to} {b} <span className="text-ink-2">({d})</span></>
  )
  return (
    <table className="table">
      <thead><tr><th>{t.zones.effort}</th><th>{t.compare.lactate}, {t.units.mmol}</th>{withHr && <th>{t.compare.hr}, {t.units.bpm}</th>}</tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.intensity}>
            <td className="font-medium whitespace-nowrap">{withUnit(r.intensity, units)}</td>
            <td>{pair(mmol(r.lactate[0]), mmol(r.lactate[1]), signed(r.lactate[1] - r.lactate[0], 1))}</td>
            {withHr && <td>{r.heartRate && pair(String(Math.round(r.heartRate[0])), String(Math.round(r.heartRate[1])), signed(r.heartRate[1] - r.heartRate[0]))}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

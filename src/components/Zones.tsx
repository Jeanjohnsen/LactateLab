import type { Sport, Zone, ZoneModel } from 'lactatelab'
import { zoneModels } from 'lactatelab'
import { t } from '@/i18n'
import { isPace, unitName, value, type Units } from '@/lib/format'
import { zoneStep } from '@/lib/chart'
import { Field } from './ui'

const limits = (from: number | null, to: number | null, show: (v: number) => string, withUnit: (v: string) => string, pace = false) =>
  from === null ? t.zones[pace ? 'slower' : 'below'](withUnit(show(to!)))
    : to === null ? t.zones[pace ? 'faster' : 'above'](withUnit(show(from)))
      : withUnit(t.zones.between(show(from), show(to)))

export function ZoneTable({ zones, model, units }: { zones: Zone[]; model: ZoneModel; units: Units }) {
  const names = t.zoneNames[model].zones
  const withHr = zones.some((z) => z.heartRateFrom !== null || z.heartRateTo !== null)
  return (
    <table className="table">
      <thead>
        <tr>
          <th>{t.zones.zone}</th>
          <th>{isPace(units) ? t.sheet.pace : t.zones.effort}</th>
          {withHr && <th>{t.zones.hr}</th>}
        </tr>
      </thead>
      <tbody>
        {zones.map((z) => {
          const [name, feel] = names[z.number - 1]
          const shade = zoneStep(z.number, zones.length)
          const hrKnown = (z.from === null || z.heartRateFrom !== null) && (z.to === null || z.heartRateTo !== null)
          return (
            <tr key={z.number}>
              <td>
                <span className="flex gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center font-medium" style={{ background: `var(--zone-${shade})`, color: `var(--on-zone-${shade})` }}>{z.number}</span>
                  <span><span className="font-medium">{name}</span><span className={`block text-sm text-ink-2 ${zones.length > 5 ? 'print:ml-2 print:inline' : ''}`}>{feel}</span></span>
                </span>
              </td>
              <td className="sm:whitespace-nowrap">{limits(z.from, z.to, (v) => value(v, units), (v) => `${v} ${unitName(units)}`, isPace(units))}</td>
              {withHr && <td className="sm:whitespace-nowrap">{hrKnown && limits(z.heartRateFrom, z.heartRateTo, (v) => String(Math.round(v)), t.zones.hrLimit)}</td>}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

export function ZoneSection({ zones, model, units, sport, shaky, onModel }: {
  zones: Zone[] | null; model: ZoneModel; units: Units; sport: Sport; shaky: boolean; onModel: (m: ZoneModel) => void
}) {
  return (
    <section aria-label={t.zones.title}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl">{t.zones.title}</h2>
        <div className="w-52">
          <Field label={t.zones.model}>
            {(id) => (
              <select id={id} className="field" value={model} onChange={(e) => onModel(e.target.value as ZoneModel)}>
                {zoneModels(sport).map((m) => <option key={m} value={m}>{t.zoneNames[m].name}</option>)}
              </select>
            )}
          </Field>
        </div>
      </div>
      {zones ? (
        <>
          <div className="mt-3"><ZoneTable zones={zones} model={model} units={units} /></div>
          <p className="mt-2 max-w-prose text-sm text-ink-2">{shaky && `${t.zones.shaky} `}{t.zoneNames[model].note}</p>
        </>
      ) : <p className="mt-2 text-ink-2">{t.zones.none}</p>}
    </section>
  )
}

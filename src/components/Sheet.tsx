import { useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { ClipboardPaste, Download, Plus, X } from 'lucide-react'
import { parseTable, type ParsedTable, type RunningUnit, type Sport } from 'lactatelab'
import { t } from '@/i18n'
import { toCsv } from '@/lib/backup'
import { saveFile } from '@/lib/platform'
import { athleteName, editable, mmol, number, parse, unitName, type Units } from '@/lib/format'
import { emptyRow, newId, newSession, useStore, type Meter, type Row } from '@/state/session'
import { Choice, Dialog, Field, NumberField, type Notify } from './ui'

/** Enter goes to the same column one stage down, the way the samples come. */
function down(e: KeyboardEvent<HTMLInputElement>) {
  const column = e.currentTarget.dataset.column
  const all = [...document.querySelectorAll<HTMLInputElement>(`input[data-column="${column}"]`)]
  const next = all[all.indexOf(e.currentTarget) + 1]
  if (next) next.focus()
  else e.currentTarget.blur()
}

const SPORTS: Sport[] = ['cycling', 'running', 'rowing']

export function Sheet({ units, notify }: { units: Units; notify: Notify }) {
  const { session, prefs, patch, setRow, addRow, removeRow, setSport, replace, undo, setPrefs } = useStore()
  const [pasting, setPasting] = useState(false)
  const running = session.sport === 'running'
  const effort = running && units.running !== 'speed' ? t.sheet.pace : t.sheet.effort[session.sport]
  const showRpe = session.rows.some((r) => r.rpe !== null)

  const fill = (table: ParsedTable) => {
    const sport = table.sport === 'running' ? 'running' : session.sport === 'running' && table.sport ? table.sport : session.sport
    const fresh = session.example || sport !== session.sport
    const from = fresh ? newSession(sport, prefs.protocols[sport]) : { ...session, id: newId(), savedAt: null }
    replace({
      ...from,
      restLactate: table.restLactate ?? null,
      lastStageMinutes: null,
      rows: table.stages.map((s): Row => ({ ...emptyRow(s.intensity), lactate: s.lactate, heartRate: s.heartRate ?? null, rpe: s.rpe ?? null })),
    })
    setPasting(false)
    notify(t.paste.done, undo)
  }

  // A table pasted into any cell fills the whole sheet. Text areas keep what is pasted into them.
  const onPaste = (e: ClipboardEvent) => {
    if (e.target instanceof HTMLTextAreaElement) return
    const text = e.clipboardData.getData('text')
    if (!text.trim().includes('\n')) return
    const table = parseTable(text)
    if (!table.stages.length) return
    e.preventDefault()
    fill(table)
  }

  const clear = () => {
    replace(newSession(session.sport, prefs.protocols[session.sport], { meter: session.meter, lt1: session.lt1, lt2: session.lt2 }))
    notify(t.sheet.cleared, undo)
  }

  return (
    <section aria-label={t.sheet.title} onPaste={onPaste}>
      {session.example && (
        <div className="mb-5 border-l-4 border-alert py-1 pl-3">
          <p>{t.example.banner}</p>
          <button type="button" className="button button-main mt-2" onClick={clear}>{t.example.start}</button>
        </div>
      )}
      <Choice
        label={t.sheet.sport}
        hideLabel
        value={session.sport}
        options={SPORTS.map((s) => [s, t.sport[s]])}
        onChange={(sport) => {
          const started = session.rows.some((r) => r.lactate !== null)
          setSport(sport)
          if (started) notify(t.sheet.sportChanged, undo)
        }}
      />
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Field label={t.sheet.athlete}>
          {(id) => (
            <input id={id} className="field" value={athleteName(session)} placeholder={t.sheet.athletePlaceholder} autoComplete="off"
              onChange={(e) => patch({ athlete: e.target.value })} />
          )}
        </Field>
        <Field label={t.sheet.date}>
          {(id) => <input id={id} type="date" className="field" value={session.date} onChange={(e) => patch({ date: e.target.value })} />}
        </Field>
      </div>
      {running && (
        <div className="mt-4">
          <Choice<RunningUnit>
            label={t.sheet.show}
            value={prefs.runningUnit}
            options={[['pace', t.sheet.asPace], ['speed', t.sheet.asSpeed], ['pace-mile', t.sheet.asPaceMile]]}
            onChange={(runningUnit) => setPrefs({ runningUnit })}
          />
        </div>
      )}

      <div role="group" aria-label={t.sheet.title} className="mt-5">
        <div className={`grid items-end gap-x-2 pb-1 text-sm text-ink-2 ${showRpe ? 'grid-cols-[1fr_1fr_1fr_3.25rem_2rem]' : 'grid-cols-[1fr_1fr_1fr_2rem]'}`} aria-hidden>
          <span>{effort}<br />{unitName(units)}</span>
          <span>{t.sheet.lactate}<br />{t.units.mmol}</span>
          <span>{t.sheet.heartRate}<br />{t.units.bpm}</span>
          {showRpe && <span>{t.sheet.rpe}</span>}
        </div>
        <div className={`grid items-center gap-x-2 border-t border-line py-1.5 ${showRpe ? 'grid-cols-[1fr_1fr_1fr_3.25rem_2rem]' : 'grid-cols-[1fr_1fr_1fr_2rem]'}`}>
          <span className="pl-2.5">{t.sheet.rest}</span>
          <NumberField label={t.sheet.restLabel} hideLabel column="lactate" value={session.restLactate} show={mmol}
            onChange={(restLactate) => patch({ restLactate })} onEnter={down} />
        </div>
        {session.rows.map((row, i) => (
          <div key={i} className="border-t border-line py-1.5">
            <div className={`grid items-center gap-x-2 ${showRpe ? 'grid-cols-[1fr_1fr_1fr_3.25rem_2rem]' : 'grid-cols-[1fr_1fr_1fr_2rem]'}`}>
              <NumberField label={t.sheet.cell(i + 1, effort)} hideLabel column="intensity" value={row.intensity}
                show={(v) => editable(v, units)} read={(s) => parse(s, units)} onChange={(intensity) => setRow(i, { intensity })} onEnter={down} />
              <NumberField label={t.sheet.cell(i + 1, t.sheet.lactate)} hideLabel column="lactate" value={row.lactate} className="font-medium"
                show={(v) => (Number.isInteger(v * 10) ? mmol(v) : number(v))} onChange={(lactate) => setRow(i, { lactate })} onEnter={down} />
              <NumberField label={t.sheet.cell(i + 1, t.sheet.heartRate)} hideLabel column="heartRate" value={row.heartRate}
                onChange={(heartRate) => setRow(i, { heartRate })} onEnter={down} />
              {showRpe && (
                <NumberField label={t.sheet.cell(i + 1, t.sheet.rpe)} hideLabel column="rpe" value={row.rpe} onChange={(rpe) => setRow(i, { rpe })} onEnter={down} />
              )}
              <button type="button" aria-label={t.sheet.remove(i + 1)} onClick={() => removeRow(i)}
                className="grid h-11 w-8 place-items-center text-ink-2 hover:text-ink">
                <X size={18} aria-hidden />
              </button>
            </div>
            {row.lactate !== null && row.lactate > 25 && (
              <p className="py-1 text-sm text-alert">
                <button type="button" className="underline underline-offset-4" onClick={() => setRow(i, { lactate: row.lactate! / 10 })}>{t.sheet.decimal(row.lactate)}</button>
              </p>
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="button" onClick={addRow}><Plus size={18} aria-hidden />{t.sheet.add}</button>
        <button type="button" className="button" onClick={() => setPasting(true)}><ClipboardPaste size={18} aria-hidden />{t.sheet.paste}</button>
        {!session.example && <button type="button" className="button button-plain" onClick={clear}>{t.sheet.clear}</button>}
      </div>

      <details className="mt-5 border-t border-line">
        <summary className="flex min-h-11 items-center font-medium">{t.sheet.details}</summary>
        <div className="grid grid-cols-2 gap-3 pb-3">
          <NumberField label={t.sheet.minutes} value={session.stageMinutes} onChange={(stageMinutes) => patch({ stageMinutes })} />
          <NumberField label={t.sheet.mass} value={session.massKg} onChange={(massKg) => patch({ massKg })} />
          <div className="col-span-2">
            <NumberField label={t.sheet.lastMinutes} hint={t.sheet.lastMinutesHint} value={session.lastStageMinutes}
              onChange={(lastStageMinutes) => patch({ lastStageMinutes })} />
          </div>
          <div className="col-span-2">
            <Choice<Meter> label={t.sheet.meter} value={session.meter} options={[['handheld', t.sheet.meters.handheld], ['laboratory', t.sheet.meters.laboratory]]}
              onChange={(meter) => patch({ meter })} />
            <p className="mt-1 text-sm text-ink-2">{t.sheet.meterHint}</p>
          </div>
          <div className="col-span-2">
            <Field label={t.sheet.notes}>
              {(id) => (
                <textarea id={id} rows={3} className="field py-2" value={session.notes} placeholder={t.sheet.notesPlaceholder}
                  onChange={(e) => patch({ notes: e.target.value })} />
              )}
            </Field>
          </div>
          <div className="col-span-2">
            <button type="button" className="button" onClick={() => void saveFile(`${session.sport}-${session.date || 'test'}.csv`, toCsv(session), 'csv')}>
              <Download size={18} aria-hidden />{t.sheet.csv}
            </button>
          </div>
        </div>
      </details>
      {pasting && <PasteDialog onUse={fill} onClose={() => setPasting(false)} />}
    </section>
  )
}

function PasteDialog({ onUse, onClose }: { onUse: (table: ParsedTable) => void; onClose: () => void }) {
  const [text, setText] = useState('')
  const table = parseTable(text)
  const n = table.stages.length
  return (
    <Dialog title={t.paste.title} onClose={onClose}>
      <p className="text-ink-2">{t.paste.text}</p>
      <label className="mt-3 block">
        <span className="sr-only">{t.paste.label}</span>
        <textarea autoFocus rows={8} className="field py-2" value={text} placeholder={t.paste.placeholder} onChange={(e) => setText(e.target.value)} />
      </label>
      <p className="mt-2 min-h-6" role="status">
        {text.trim() && (n ? t.paste.found(n, table.restLactate !== undefined, table.skipped) : t.paste.none)}
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" className="button button-main" disabled={!n} onClick={() => onUse(table)}>{t.paste.use}</button>
        <label className="button cursor-pointer focus-within:outline-2">
          {t.paste.file}
          <input type="file" accept=".csv,.tsv,.txt,text/plain,text/csv" className="sr-only" onChange={(e) => void e.target.files?.[0]?.text().then(setText)} />
        </label>
        <button type="button" className="button button-plain" onClick={onClose}>{t.cancel}</button>
      </div>
    </Dialog>
  )
}

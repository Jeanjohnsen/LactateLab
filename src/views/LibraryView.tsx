import { useRef } from 'react'
import { Download, FolderOpen, Trash2, Upload } from 'lucide-react'
import type { Notify } from '@/components/ui'
import { t } from '@/i18n'
import { fromBackup, toBackup } from '@/lib/backup'
import { athleteName, dateText, withUnit } from '@/lib/format'
import { byDate, library } from '@/lib/library'
import { isDesktop, saveFile } from '@/lib/platform'
import { analyseSession } from '@/lib/useAnalysis'
import { examples } from '@/state/examples'
import { today, useStore, type Session } from '@/state/session'

interface Props {
  tests: Session[] | null
  reload: () => Promise<void>
  notify: Notify
}

export function LibraryView({ tests, reload, notify }: Props) {
  const { replace, undo, prefs } = useStore()
  const file = useRef<HTMLInputElement>(null)

  const add = async (sessions: Session[]) => {
    const store = await library()
    for (const s of sessions) await store.save({ ...s, savedAt: s.savedAt ?? new Date().toISOString() })
    await reload()
  }
  const remove = async (s: Session) => {
    await (await library()).remove(s.id)
    await reload()
    notify(t.library.removed, () => void add([s]))
  }
  const restore = async (picked: File | undefined) => {
    if (!picked) return
    const sessions = fromBackup(await picked.text())
    if (!sessions) return notify(t.library.unreadable)
    await add(sessions)
    notify(t.library.restored(sessions.length))
  }

  const athletes = new Map<string, Session[]>()
  for (const s of [...(tests ?? [])].sort(byDate)) {
    const name = athleteName(s).trim() || t.library.unnamed
    athletes.set(name, [...(athletes.get(name) ?? []), s])
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl">{t.library.title}</h1>
      <p className="mt-1 max-w-prose text-ink-2">{isDesktop() ? t.library.desktop : t.library.browser}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="button" disabled={!tests?.length}
          onClick={() => void saveFile(`lactatelab-${today()}.json`, toBackup(tests ?? []), 'json')}>
          <Download size={18} aria-hidden />{t.library.backup}
        </button>
        <button type="button" className="button" disabled={!tests} onClick={() => file.current?.click()}><Upload size={18} aria-hidden />{t.library.restore}</button>
        <input ref={file} type="file" accept=".json,application/json" className="hidden" data-testid="backup-file"
          onChange={(e) => {
            void restore(e.target.files?.[0])
            e.target.value = ''
          }} />
      </div>
      {tests === null ? <p className="mt-8">{t.library.failed}</p> : tests.length === 0 ? (
        <div className="mt-8">
          <p>{t.library.empty}</p>
          <button type="button" className="button mt-3" onClick={() => void add(examples())}>{t.library.examples}</button>
        </div>
      ) : [...athletes].map(([name, list]) => (
        <section key={name} className="mt-8" aria-label={name}>
          <h2 className="text-lg">{name}{list[0].example && <span className="ml-2 text-sm font-normal text-ink-2">{t.example.tag}</span>}</h2>
          <ul className="mt-1 border-t border-line">
            {list.map((s) => {
              const when = dateText(s.date)
              const { lt2, verdicts } = analyseSession(s)
              const units = { sport: s.sport, running: prefs.runningUnit }
              return (
                <li key={s.id} className="flex items-center gap-2 border-b border-line py-2 sm:gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{when}</p>
                    <p className="text-sm text-ink-2">
                      {t.sport[s.sport]}, {t.level.LT2.short} {lt2?.intensity && verdicts.lt2.grade !== 'none' ? withUnit(lt2.intensity, units) : t.grade.none.toLowerCase()}
                    </p>
                  </div>
                  <button type="button" className="button" aria-label={t.library.openLabel(name, when)}
                    onClick={() => {
                      replace(s)
                      notify(t.library.opened, undo)
                      location.hash = '#/test'
                    }}><FolderOpen size={18} aria-hidden />{t.library.open}</button>
                  <button type="button" className="button button-plain" aria-label={t.library.removeLabel(name, when)}
                    onClick={() => void remove(s)}><Trash2 size={18} aria-hidden /></button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}

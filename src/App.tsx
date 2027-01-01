import { useCallback, useEffect, useState } from 'react'
import { ChartSpline, GitCompareArrows, Globe, Library as LibraryIcon, Timer } from 'lucide-react'
import { Notice, type Notify } from '@/components/ui'
import { language, LANGUAGES, t } from '@/i18n'
import { library } from '@/lib/library'
import { useAnalysis } from '@/lib/useAnalysis'
import { useDay } from '@/state/day'
import { useStore, type Session } from '@/state/session'
import { CompareView } from '@/views/CompareView'
import { DayView } from '@/views/DayView'
import { LibraryView } from '@/views/LibraryView'
import { ReportView } from '@/views/ReportView'
import { TestView } from '@/views/TestView'

type View = 'test' | 'day' | 'compare' | 'library' | 'report'

const TABS = [
  ['test', ChartSpline],
  ['day', Timer],
  ['compare', GitCompareArrows],
  ['library', LibraryIcon],
] as const

const viewFromHash = (): View => {
  const name = location.hash.replace(/^#\//, '')
  return name === 'day' || name === 'compare' || name === 'library' || name === 'report' ? name : 'test'
}

const REPO = 'https://github.com/Jeanjohnsen/LactateLab'

export default function App() {
  const [view, setView] = useState<View>(viewFromHash)
  const [tests, setTests] = useState<Session[] | null>([])
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null)
  // Every screen is drawn again from here when the language in the preferences changes.
  const { session, prefs, setPrefs } = useStore()
  const testing = useDay((s) => s.day !== null)
  const analysis = useAnalysis(session)
  const units = { sport: session.sport, running: prefs.runningUnit }

  const notify = useCallback<Notify>((text, undo) => setNotice({ text, undo }), [])
  const dismiss = useCallback(() => setNotice(null), [])
  const reload = useCallback(async () => {
    try {
      setTests(await (await library()).list())
    } catch {
      setTests(null)
    }
  }, [])

  useEffect(() => {
    const go = () => {
      setView(viewFromHash())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', go)
    return () => window.removeEventListener('hashchange', go)
  }, [])
  useEffect(() => {
    void library().then((l) => l.list()).then(setTests, () => setTests(null))
  }, [view, session.savedAt])

  const full = view === 'day' && testing
  const other = language === 'da' ? 'en' : 'da'
  return (
    <div className={full ? '' : 'pb-20 lg:pb-0 print:pb-0'}>
      {!full && (
        <header className="no-print flex min-h-14 items-center justify-between gap-6 border-b border-line px-4 sm:px-6 lg:min-h-16">
          <a href="#/test" className="text-xl font-semibold tracking-tight">{t.app}</a>
          <nav aria-label={t.nav.main} className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] lg:static lg:ml-auto lg:flex lg:gap-1 lg:border-0 lg:pb-0">
            {TABS.map(([name, Icon]) => {
              const here = view === name || (view === 'report' && name === 'test')
              return (
                <a key={name} href={`#/${name}`} aria-current={here ? 'page' : undefined}
                  className={`flex min-h-16 flex-col items-center justify-center gap-0.5 border-t-3 text-sm lg:min-h-16 lg:flex-row lg:gap-2 lg:border-t-0 lg:border-b-3 lg:px-4 lg:text-base ${here ? 'border-ink font-medium' : 'border-transparent text-ink-2 hover:text-ink'}`}>
                  <Icon size={20} aria-hidden />{t.nav[name]}
                </a>
              )
            })}
          </nav>
          <button type="button" lang={other} className="button button-plain -mr-2" onClick={() => setPrefs({ language: other })}>
            <Globe size={18} aria-hidden />{LANGUAGES[other]}
          </button>
        </header>
      )}
      <main>
        {view === 'test' && <TestView analysis={analysis} units={units} notify={notify} />}
        {view === 'day' && <DayView notify={notify} />}
        {view === 'compare' && <CompareView tests={tests} reload={reload} notify={notify} />}
        {view === 'library' && <LibraryView tests={tests} reload={reload} notify={notify} />}
        {view === 'report' && <ReportView analysis={analysis} units={units} tests={tests} />}
      </main>
      {!full && view !== 'report' && (
        <footer className="no-print flex flex-wrap gap-x-6 gap-y-1 border-t border-line px-4 py-5 text-sm text-ink-2 sm:px-6">
          <p>{t.footer.privacy}</p>
          <a className="underline underline-offset-4" href={`${REPO}/blob/main/docs/methods.md`} target="_blank" rel="noreferrer">{t.footer.methods}</a>
          <a className="underline underline-offset-4" href={REPO} target="_blank" rel="noreferrer">{t.footer.code}</a>
        </footer>
      )}
      {notice && (
        <Notice key={notice.text} text={notice.text} action={notice.undo && t.undo} onDone={dismiss}
          onAction={() => {
            notice.undo?.()
            dismiss()
          }} />
      )}
    </div>
  )
}

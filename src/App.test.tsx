import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { analyse, METERS } from 'lactatelab'
import App from './App'
import { toCsv } from './lib/backup'
import { exampleCycling } from './state/examples'
import { toStepTest, useStore } from './state/session'

const region = (name: RegExp) => screen.getByRole('region', { name })

beforeEach(() => {
  localStorage.clear()
  location.hash = ''
  useStore.setState({ session: exampleCycling(), replaced: null, prefs: { ...useStore.getState().prefs, language: 'en' } })
})

describe('the app', () => {
  it('opens with an example that says it is made up, and both thresholds', () => {
    render(<App />)
    expect(screen.getByText(/made-up test/)).toBeInTheDocument()
    const { lt1, lt2 } = analyse(toStepTest(exampleCycling()), { meter: METERS.handheld })
    expect(within(region(/First threshold/)).getByText(String(Math.round(lt1!.intensity!)))).toBeInTheDocument()
    expect(within(region(/Second threshold/)).getByText(String(Math.round(lt2!.intensity!)))).toBeInTheDocument()
  })

  it('answers as soon as there are enough stages, and not before', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Enter my own' }))
    const values = [1, 1.1, 1.3, 2.1, 4.2, 8.1]
    for (const [i, v] of values.entries()) {
      if (i < 4) expect(screen.queryByText(/^Likely/)).not.toBeInTheDocument()
      await user.type(screen.getByLabelText(`Stage ${i + 1}, lactate`), String(v))
    }
    await user.tab()
    expect(screen.getAllByText(/^Likely/)).toHaveLength(2)
  })

  it('warns in plain words when the test stops too early', async () => {
    const session = exampleCycling()
    useStore.setState({ session: { ...session, rows: session.rows.slice(0, 5) } })
    render(<App />)
    expect(within(region(/What to know/)).queryByText(/Nothing looks wrong/)).not.toBeInTheDocument()
  })

  it('asks whether the athlete went on to exhaustion, instead of saying that they did not', () => {
    const session = exampleCycling()
    useStore.setState({ session: { ...session, rows: session.rows.slice(0, 6) } })
    render(<App />)
    const note = within(region(/What to know/))
    expect(note.getByText('The highest lactate was 4.5 mmol/L')).toBeInTheDocument()
    expect(note.getByText(/Did the athlete go on to exhaustion\?.*half of such tests.*If they could have gone on.*too low/)).toBeInTheDocument()
    expect(within(region(/Second threshold/)).getByText(/The highest lactate was 4.5 mmol\/L. If the athlete could have gone on/)).toBeInTheDocument()
  })

  it('says next to the thresholds, and in the report, that short stages put them too high', () => {
    useStore.setState({ session: { ...exampleCycling(), stageMinutes: 1 } })
    const { unmount } = render(<App />)
    const lt1 = within(region(/First threshold/))
    expect(lt1.getByText('With 1-minute stages LT1 is probably too high. Keep easy days well below it.')).toBeInTheDocument()
    expect(lt1.queryByText(/the low end of the range/)).not.toBeInTheDocument()
    expect(within(region(/Second threshold/)).getByText('With 1-minute stages LT2 is probably too high.')).toBeInTheDocument()
    expect(within(region(/What to know/)).getByText(/244 W.*200 W.*Do not use LT1 as the limit for easy days/)).toBeInTheDocument()
    unmount()
    location.hash = '#/report'
    render(<App />)
    expect(screen.getByText(/Your first threshold is at about.*Keep easy days well below it/)).toBeInTheDocument()
  })

  it('does not say so about stages of three minutes', () => {
    useStore.setState({ session: { ...exampleCycling(), stageMinutes: 3 } })
    render(<App />)
    expect(screen.queryByText(/is probably too high/)).not.toBeInTheDocument()
    expect(within(region(/What to know/)).getByText(/20 to 30 W above/)).toBeInTheDocument()
  })

  it('reads a pasted table and can take it back', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: /Paste a table/ }))
    await user.click(screen.getByLabelText('The table'))
    await user.paste('Watt;Laktat;Puls\n100;1,0;110\n140;1,2;124\n180;1,9;139\n220;4,1;155\n260;8,8;172')
    await user.click(screen.getByRole('button', { name: 'Use these' }))
    expect(screen.getByLabelText('Stage 4, lactate')).toHaveValue('4.1')
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(screen.getByLabelText('Stage 4, lactate')).toHaveValue('1.7')
  })

  it('changes language on the spot, remembers it, and keeps what was typed', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Enter my own' }))
    await user.type(screen.getByLabelText('Stage 1, lactate'), '1.3')
    await user.click(screen.getByRole('button', { name: 'Dansk' }))
    expect(screen.getByRole('link', { name: 'Sammenlign' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Compare' })).not.toBeInTheDocument()
    expect(document.documentElement.lang).toBe('da')
    expect(JSON.parse(localStorage.getItem('lactatelab.prefs')!)).toMatchObject({ language: 'da' })
    expect(screen.getByLabelText('Trin 1, laktat')).toHaveValue('1,3')

    await user.type(screen.getByLabelText('Trin 2, laktat'), '1,4')
    await user.type(screen.getByLabelText('Trin 3, laktat'), '1.7')
    await user.tab()
    expect(screen.getByLabelText('Trin 3, laktat')).toHaveValue('1,7')
    expect(useStore.getState().session.rows.slice(0, 3).map((r) => r.lactate)).toEqual([1.3, 1.4, 1.7])
    expect(toCsv(useStore.getState().session)).toContain('\n100,1.3,,\n')

    await user.click(screen.getByRole('button', { name: 'English' }))
    expect(screen.getByLabelText('Stage 3, lactate')).toHaveValue('1.7')
  })

  it('calls the made-up athlete by a Danish name on screen, and the same as before in files', async () => {
    useStore.setState({ prefs: { ...useStore.getState().prefs, language: 'da' } })
    render(<App />)
    expect(screen.getByLabelText('Atlet')).toHaveValue('Eksempelrytter')
    expect(useStore.getState().session.athlete).toBe('Example rider')
  })
})

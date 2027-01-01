import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { analyse, METERS } from 'lactatelab'
import App from './App'
import { exampleCycling } from './state/examples'
import { toStepTest, useStore } from './state/session'

const region = (name: RegExp) => screen.getByRole('region', { name })

beforeEach(() => {
  localStorage.clear()
  location.hash = ''
  useStore.setState({ session: exampleCycling(), replaced: null })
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
})

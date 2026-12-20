// @vitest-environment jsdom
// Budget: lib/budget helpers, BudgetSummary (headline, scenario/state, stacked bar, legend, line dialogs,
// "How this is calculated", context cards, gaps, Expandable) and its placement as the first block of the Hero.
import { act, fireEvent, render, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import BudgetSummary from '@/components/BudgetSummary'
import { TooltipProvider } from '@/components/ui/tooltip'
import { setAppState } from '@/hooks/useAppState'
import {
  budget, bufferPct, croreRange, croreText, lineRange, mid, money, moneyRange, pct, pctText, totalRange, type BudgetLine, type OfWhich,
} from '@/lib/budget'
import { getFact } from '@/lib/data'
import Hero from '@/sections/Hero'

const DASH = '\u2013'
const STATES = ['TG', 'AP'] as const
const SCENARIOS = budget.scenarios.map((s) => s.id)

async function mount(ui: React.ReactElement = <BudgetSummary />) {
  let r!: ReturnType<typeof render>
  await act(async () => {
    r = render(<TooltipProvider>{ui}</TooltipProvider>)
  })
  return r
}
const root = () => document.querySelector('[aria-labelledby="budget-h"]') as HTMLElement
const headline = () => [...root().querySelectorAll('p[aria-live="polite"]')].find((p) => /^Rs /.test(p.textContent ?? ''))!.textContent
const expectedHeadline = (sc: string, st: string, base = false) => {
  const t = (base ? budget.totals_base : budget.totals)[sc][st]
  const f = (n: number) => Number((n / 1e7).toFixed(2)).toLocaleString('en-IN', { maximumFractionDigits: 2 })
  return `Rs ${f(t.min)}${DASH}${f(t.max)} crore`
}
const bar = () => root().querySelector('[role="group"][aria-label^="Share of the total"]') as HTMLElement
const segments = () => [...bar().querySelectorAll('button')] as HTMLButtonElement[]
const legendTable = () => root().querySelector('table') as HTMLTableElement
const legendRows = () => [...legendTable().querySelectorAll('tbody tr')] as HTMLTableRowElement[]
const dialogs = () => [...document.querySelectorAll('[role="dialog"]')] as HTMLElement[]
const lastDialog = () => dialogs().at(-1)!
const titleOf = (d: HTMLElement) => d.querySelector('h2')?.textContent
const click = async (el: Element) => {
  await act(async () => {
    fireEvent.click(el)
  })
}
const pickScenario = async (label: string) => click(within(root()).getByRole('radio', { name: label }))
const pickState = async (st: 'TG' | 'AP') => click(within(root()).getByRole('radio', { name: st === 'TG' ? 'Telangana' : 'Andhra Pradesh' }))
const linesFor = (sc: string, st: string) => budget.lines.filter((l) => lineRange(l, sc, st))
/** Mirrors the "Sourced estimate X -> with 65% buffer Y" text, recomputed from json. */
const both = (x: BudgetLine | OfWhich, sc: string, st: string) =>
  `Sourced estimate ${moneyRange(x.base[sc][st].min, x.base[sc][st].max)} \u2192 with ${bufferPct} buffer ${moneyRange(x.by[sc][st].min, x.by[sc][st].max)}`
const baseToggle = () => within(root()).getByRole('button', { name: /^Show (sourced base|with \d+% buffer)$/ })
const noBroken = (el: HTMLElement) => {
  const t = el.textContent ?? ''
  expect(t).not.toMatch(/\bNaN\b/)
  expect(t).not.toMatch(/\bundefined\b/)
  expect(t).not.toMatch(/\bnull\b/)
  expect(t).not.toMatch(/Infinity/)
}
/** FactChip renders an outlined "id?" badge in destructive colour when an id does not resolve. */
const brokenChips = (el: HTMLElement) => [...el.querySelectorAll('.text-destructive')].filter((b) => /\?$/.test(b.textContent ?? ''))

beforeEach(() => {
  setAppState('TG')
})

// ---------------------------------------------------------------- helpers
describe('lib/budget helpers', () => {
  it('mid is the midpoint; zero-width range is itself', () => {
    expect(mid({ min: 10, max: 30 })).toBe(20)
    expect(mid({ min: 7, max: 7 })).toBe(7)
    expect(mid({ min: 0, max: 0 })).toBe(0)
  })

  it('pct rounds to whole percent and guards a zero whole', () => {
    expect(pct(1, 3)).toBe(33)
    expect(pct(2, 3)).toBe(67)
    expect(pct(1, 2)).toBe(50)
    expect(pct(5, 5)).toBe(100)
    expect(pct(0, 10)).toBe(0)
    expect(pct(5, 0)).toBe(0)
    expect(pctText(1, 1000)).toBe('<1%')
    expect(pctText(0, 10)).toBe('0%')
    expect(pctText(5, 10)).toBe('50%')
  })

  it('money: below 1 lakh is plain rupees with Indian grouping', () => {
    expect(money(0)).toBe('Rs 0')
    expect(money(500)).toBe('Rs 500')
    expect(money(99_999)).toBe('Rs 99,999')
  })

  it('money: lakh boundary (1,00,000) on both sides', () => {
    expect(money(99_999)).not.toMatch(/lakh/)
    expect(money(100_000)).toBe('Rs 1 lakh')
    expect(money(150_000)).toBe('Rs 1.5 lakh')
    expect(money(2_500_000)).toBe('Rs 25 lakh')
    expect(money(9_990_000)).toBe('Rs 99.9 lakh')
  })

  it('money: crore boundary (1,00,00,000) on both sides, incl. lakh values that round to 100', () => {
    expect(money(10_000_000)).toBe('Rs 1 crore')
    // 99.99999 lakh rounds to 100.00 lakh: must be shown as 1 crore, never "100 lakh".
    expect(money(9_999_999)).toBe('Rs 1 crore')
    expect(money(9_999_499)).toBe('Rs 99.99 lakh')
    expect(money(9_994_000)).toBe('Rs 99.94 lakh')
    expect(money(423_600_000)).toBe('Rs 42.36 crore')
    expect(money(15_000_000_000)).toBe('Rs 1,500 crore')
    expect(money(1e12)).toBe('Rs 1,00,000 crore')
  })

  it('money: at most two decimals', () => {
    expect(money(12_345_678)).toBe('Rs 1.23 crore')
    expect(money(123_456)).toBe('Rs 1.23 lakh')
  })

  it('moneyRange: shared unit uses one unit and an en dash', () => {
    expect(moneyRange(300_000, 800_000)).toBe(`Rs 3${DASH}8 lakh`)
    expect(moneyRange(423_600_000, 1_650_900_000)).toBe(`Rs 42.36${DASH}165.09 crore`)
    expect(moneyRange(300_000, 800_000)).not.toContain('-')
  })

  it('moneyRange: mixed units spell out both sides', () => {
    expect(moneyRange(500_000, 20_000_000)).toBe(`Rs 5 lakh${DASH}Rs 2 crore`)
    expect(moneyRange(500, 200_000)).toBe(`Rs 500${DASH}Rs 2 lakh`)
    expect(moneyRange(500, 900)).toBe(`Rs 500${DASH}Rs 900`)
  })

  it('moneyRange: equal ends collapse to a single amount', () => {
    expect(moneyRange(1e7, 1e7)).toBe('Rs 1 crore')
    expect(moneyRange(0, 0)).toBe('Rs 0')
  })

  it('croreRange and croreText', () => {
    expect(croreRange(423_600_000, 1_650_900_000)).toBe(`42.36${DASH}165.09`)
    expect(croreRange(1_243_175_000, 2_350_175_000)).toBe(`124.32${DASH}235.02`)
    expect(croreRange(0, 1e7)).toBe(`0${DASH}1`)
    expect(croreText(19.8)).toBe('Rs 19.8 crore')
    expect(croreText(64.107)).toBe('Rs 64.11 crore')
    expect(croreText(4400)).toBe('Rs 4,400 crore')
  })

  it('totalRange returns budget.totals; lineRange is undefined for a missing scenario/state', () => {
    expect(totalRange('recognition', 'TG')).toEqual(budget.totals.recognition.TG)
    expect(totalRange('recognition', 'TG', true)).toEqual(budget.totals_base.recognition.TG)
    expect(lineRange(budget.lines[0], 'recognition', 'TG', true)).toEqual(budget.lines[0].base.recognition.TG)
    expect(lineRange(budget.lines[0], 'nope', 'TG')).toBeUndefined()
    expect(lineRange(budget.lines[0], 'recognition', 'XX')).toBeUndefined()
  })
})

// ---------------------------------------------------------------- data
describe('budget.json shape (kg/SCHEMA.md)', () => {
  it('two scenarios (recognition, full-slate), six lines, gaps present', () => {
    expect(SCENARIOS).toEqual(['recognition', 'full-slate'])
    expect(budget.lines.map((l) => l.id)).toEqual(['setup', 'running', 'campaign', 'candidates', 'deposits', 'election-compliance'])
    expect(budget.gaps.length).toBeGreaterThan(0)
  })

  it('totals[scenario][state] = sum of line min and max, for every scenario and state', () => {
    for (const sc of SCENARIOS) {
      for (const st of STATES) {
        const ls = budget.lines.map((l) => l.by[sc][st])
        expect(ls.every((r) => Number.isFinite(r.min) && Number.isFinite(r.max) && r.min <= r.max)).toBe(true)
        expect(budget.totals[sc][st].min).toBeCloseTo(ls.reduce((a, r) => a + r.min, 0), 0)
        expect(budget.totals[sc][st].max).toBeCloseTo(ls.reduce((a, r) => a + r.max, 0), 0)
      }
    }
  })

  it('totals_base[scenario][state] = sum of line base min and max', () => {
    for (const sc of SCENARIOS) {
      for (const st of STATES) {
        const ls = budget.lines.map((l) => l.base[sc][st])
        expect(budget.totals_base[sc][st].min).toBeCloseTo(ls.reduce((a, r) => a + r.min, 0), 0)
        expect(budget.totals_base[sc][st].max).toBeCloseTo(ls.reduce((a, r) => a + r.max, 0), 0)
      }
    }
  })

  it('uplift is 65%; every line, of_which and total is base x 1.65 (to the rupee)', () => {
    expect(budget.uplift.rate).toBe(0.65)
    expect(bufferPct).toBe('65%')
    const k = 1 + budget.uplift.rate
    const pairs: [Record<string, Record<string, { min: number; max: number }>>, Record<string, Record<string, { min: number; max: number }>>][] = [
      [budget.totals, budget.totals_base],
      ...budget.lines.map((l) => [l.by, l.base] as [typeof l.by, typeof l.base]),
      ...budget.lines.flatMap((l) => l.of_which.map((o) => [o.by, o.base] as [typeof o.by, typeof o.base])),
    ]
    for (const [by, base] of pairs) {
      for (const sc of Object.keys(base)) for (const st of Object.keys(base[sc])) {
        expect(Math.abs(by[sc][st].min - base[sc][st].min * k)).toBeLessThanOrEqual(1)
        expect(Math.abs(by[sc][st].max - base[sc][st].max * k)).toBeLessThanOrEqual(1)
      }
    }
  })

  it('context is unbuffered: win power stays Rs 900-4,400 crore', () => {
    expect(budget.context.win_power.min).toBe(9e9)
    expect(budget.context.win_power.max).toBe(44e9)
  })

  it('of_which items are never added: each is no larger than its parent line', () => {
    for (const l of budget.lines) {
      for (const o of l.of_which) {
        expect(o.added ?? false).toBe(false)
        for (const sc of SCENARIOS) for (const st of STATES) {
          const r = o.by[sc]?.[st]
          if (r) expect(r.max).toBeLessThanOrEqual(l.by[sc][st].max + 1)
        }
      }
    }
  })

  it('every fact id in lines, of_which and context resolves', () => {
    const ids = [
      ...budget.lines.flatMap((l) => [...l.fact_ids, ...l.of_which.flatMap((o) => o.fact_ids)]),
      ...budget.context.win_power.fact_ids,
      ...budget.context.reported_spend_per_candidate.fact_ids,
      ...budget.context.benchmarks.spent.map((b) => b.fact_id),
      ...budget.context.benchmarks.income.map((b) => b.fact_id),
    ]
    expect(ids.filter((id) => !getFact(id))).toEqual([])
  })

  it('context is excluded from every total (win power alone exceeds the largest total)', () => {
    const maxTotal = Math.max(...SCENARIOS.flatMap((sc) => STATES.map((st) => budget.totals[sc][st].max)))
    expect(budget.context.win_power.min).toBeGreaterThan(maxTotal)
    expect((budget.context.win_power as { added?: boolean }).added ?? false).toBe(false)
  })
})

// ---------------------------------------------------------------- placement
describe('Hero placement', () => {
  it('BudgetSummary is the first block of the Hero', async () => {
    await mount(<Hero />)
    const container = document.querySelector('#top > div') as HTMLElement
    const first = container.firstElementChild as HTMLElement
    expect(first.getAttribute('aria-labelledby')).toBe('budget-h')
    expect(first.querySelector('#budget-h')?.textContent).toBe('Operational budget')
    // The headline total comes before the h1 in document order.
    const h1 = document.querySelector('#top h1')!
    expect(first.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('Hero headline is the buffered recognition / TG total', async () => {
    await mount(<Hero />)
    expect(headline()).toBe(`Rs 69.89${DASH}272.4 crore`)
  })
})

// ---------------------------------------------------------------- headline
describe('BudgetSummary headline', () => {
  it('default: Operational budget, recognition path, TG, Rs 69.89–272.4 crore (buffered), recomputed from json', async () => {
    await mount()
    expect(within(root()).getByRole('radio', { name: 'Recognition path' }).getAttribute('aria-checked')).toBe('true')
    expect(within(root()).getByRole('radio', { name: 'Telangana' }).getAttribute('aria-checked')).toBe('true')
    expect(root().querySelector('#budget-h')!.textContent).toBe('Operational budget')
    expect(headline()).toBe(`Rs 69.89${DASH}272.4 crore`)
    expect(headline()).toBe(expectedHeadline('recognition', 'TG'))
    expect(root().textContent).toContain('Includes 65% buffer')
  })

  it('Full slate TG -> 155.5–338.15; AP -> 205.12–387.78; back to TG', async () => {
    await mount()
    await pickScenario('Full slate')
    expect(within(root()).getByRole('radio', { name: 'Full slate' }).getAttribute('aria-checked')).toBe('true')
    expect(headline()).toBe(`Rs 155.5${DASH}338.15 crore`)
    await pickState('AP')
    expect(headline()).toBe(`Rs 205.12${DASH}387.78 crore`)
    expect(headline()).toBe(expectedHeadline('full-slate', 'AP'))
    await pickState('TG')
    expect(headline()).toBe(`Rs 155.5${DASH}338.15 crore`)
  })

  it('follows the global state set elsewhere (setAppState)', async () => {
    await mount()
    await pickScenario('Full slate')
    await act(async () => setAppState('AP'))
    expect(headline()).toBe(expectedHeadline('full-slate', 'AP'))
    expect(within(root()).getByRole('radio', { name: 'Andhra Pradesh' }).getAttribute('aria-checked')).toBe('true')
  })

  it('recognition is the same in TG and AP; scenario description follows the pick', async () => {
    await mount()
    await pickState('AP')
    expect(headline()).toBe(expectedHeadline('recognition', 'AP'))
    expect(root().textContent).toContain(budget.scenarios[0].description)
    await pickScenario('Full slate')
    expect(root().textContent).toContain(budget.scenarios[1].description)
  })

  it('every scenario x state shows finite, ordered numbers and no broken text', async () => {
    await mount()
    for (const s of budget.scenarios) {
      await pickScenario(s.label)
      for (const st of STATES) {
        await pickState(st)
        expect(headline()).toBe(expectedHeadline(s.id, st))
        noBroken(root())
      }
    }
  })
})

// ---------------------------------------------------------------- stacked bar + legend
describe('BudgetSummary stacked bar and legend', () => {
  for (const sc of ['recognition', 'full-slate']) {
    for (const st of STATES) {
      it(`${sc}/${st}: one segment per line, width proportional to midpoint share`, async () => {
        await mount()
        await pickScenario(budget.scenarios.find((s) => s.id === sc)!.label)
        await pickState(st)
        const ls = linesFor(sc, st)
        const segs = segments()
        expect(segs).toHaveLength(ls.length)
        const midTotal = ls.reduce((a, l) => a + mid(l.by[sc][st]), 0)
        segs.forEach((b, i) => {
          const w = parseFloat(b.style.width)
          expect(w).toBeCloseTo((mid(ls[i].by[sc][st]) / midTotal) * 100, 4)
        })
        expect(segs.reduce((a, b) => a + parseFloat(b.style.width), 0)).toBeCloseTo(100, 4)
      })
    }
  }

  it('each segment is a button whose name has the label, the amount and the share', async () => {
    await mount()
    const ls = linesFor('recognition', 'TG')
    const midTotal = ls.reduce((a, l) => a + mid(l.by.recognition.TG), 0)
    segments().forEach((b, i) => {
      const r = ls[i].by.recognition.TG
      const name = b.getAttribute('aria-label') ?? ''
      expect(b.type).toBe('button')
      expect(b.getAttribute('aria-haspopup')).toBe('dialog')
      expect(name).toContain(ls[i].label)
      expect(name).toContain(moneyRange(r.min, r.max))
      expect(name).toContain(pctText(mid(r), midTotal))
    })
  })

  it('legend: one row per line with a button, the amount and a share', async () => {
    await mount()
    const ls = linesFor('recognition', 'TG')
    const rows = legendRows()
    expect(rows).toHaveLength(ls.length)
    rows.forEach((tr, i) => {
      const r = ls[i].by.recognition.TG
      const btn = tr.querySelector('button')!
      expect(btn.textContent).toContain(ls[i].label)
      expect(tr.cells[1].textContent).toBe(moneyRange(r.min, r.max))
      expect(tr.cells[2].textContent).toMatch(/^(<1|\d+)%$/)
    })
  })

  it('legend row buttons: accessible name includes label and amount (AC)', async () => {
    await mount()
    const ls = linesFor('recognition', 'TG')
    legendRows().forEach((tr, i) => {
      const r = ls[i].by.recognition.TG
      const btn = within(tr).getByRole('button')
      // Accessible name = aria-label or text content.
      const name = btn.getAttribute('aria-label') ?? btn.textContent ?? ''
      expect(name).toContain(ls[i].label)
      expect(name).toContain(moneyRange(r.min, r.max))
    })
  })

  it('a share above 0 that rounds to 0 shows "<1%" in the legend, bar label and aria-label', async () => {
    await mount()
    const ls = linesFor('recognition', 'TG')
    const midTotal = ls.reduce((a, l) => a + mid(l.by.recognition.TG), 0)
    const i = ls.findIndex((l) => pctText(mid(l.by.recognition.TG), midTotal) === '<1%')
    expect(i).toBeGreaterThanOrEqual(0)
    expect(legendRows()[i].cells[2].textContent).toBe('<1%')
    expect(segments()[i].getAttribute('aria-label')).toContain('<1% of the total')
  })

  it('legend shares sum to ~100% in every scenario and state', async () => {
    await mount()
    for (const s of budget.scenarios) {
      await pickScenario(s.label)
      for (const st of STATES) {
        await pickState(st)
        const sum = legendRows().reduce((a, tr) => a + (tr.cells[2].textContent === '<1%' ? 0 : parseInt(tr.cells[2].textContent!, 10)), 0)
        expect(sum).toBeGreaterThanOrEqual(97)
        expect(sum).toBeLessThanOrEqual(103)
      }
    }
  })

  it('bar group label names the state and scenario', async () => {
    await mount()
    expect(bar().getAttribute('aria-label')).toContain('Telangana')
    expect(bar().getAttribute('aria-label')).toContain('Recognition path')
    await pickState('AP')
    expect(bar().getAttribute('aria-label')).toContain('Andhra Pradesh')
  })
})

// ---------------------------------------------------------------- line dialogs
function checkLineDialog(d: HTMLElement, l: BudgetLine, sc: string, st: string) {
  const r = l.by[sc][st]
  expect(titleOf(d)).toBe(l.label)
  const text = d.textContent ?? ''
  expect(text).toContain(moneyRange(r.min, r.max))
  expect(text).toContain(both(l, sc, st))
  expect(text).toContain(l.description)
  expect(text).toContain(l.formula_text)
  expect(text).toContain(l.assumption)
  for (const o of l.of_which) {
    expect(text).toContain(o.label)
    if (o.base[sc]?.[st]) expect(text).toContain(both(o, sc, st))
    expect(text).toContain(o.formula_text)
  }
  const indicative = [...d.querySelectorAll('*')].filter((e) => e.children.length === 0 && /indicative split/.test(e.textContent ?? ''))
  expect(indicative).toHaveLength(l.of_which.filter((o) => o.indicative).length)
  expect(brokenChips(d)).toEqual([])
  noBroken(d)
}

describe('BudgetSummary line dialogs', () => {
  it('clicking each segment opens a dialog with description, formula, assumption and of_which', async () => {
    await mount()
    const ls = linesFor('recognition', 'TG')
    for (let i = 0; i < ls.length; i++) {
      await click(segments()[i])
      checkLineDialog(lastDialog(), ls[i], 'recognition', 'TG')
      await act(async () => {
        fireEvent.keyDown(lastDialog(), { key: 'Escape' })
      })
      expect(dialogs()).toHaveLength(0)
    }
  })

  it('clicking each legend row opens the same dialog (full slate, AP)', async () => {
    await mount()
    await pickScenario('Full slate')
    await pickState('AP')
    const ls = linesFor('full-slate', 'AP')
    for (let i = 0; i < ls.length; i++) {
      await click(legendRows()[i].querySelector('button')!)
      checkLineDialog(lastDialog(), ls[i], 'full-slate', 'AP')
      expect(lastDialog().textContent).toContain('Andhra Pradesh')
      expect(lastDialog().textContent).toContain('Full slate')
      await act(async () => {
        fireEvent.keyDown(lastDialog(), { key: 'Escape' })
      })
    }
  })

  it('dialog Evidence lists each fact claim; chips resolve', async () => {
    await mount()
    const l = budget.lines.find((x) => x.fact_ids.length > 0)!
    const i = linesFor('recognition', 'TG').indexOf(l)
    await click(segments()[i])
    const d = lastDialog()
    for (const id of new Set(l.fact_ids)) expect(d.textContent).toContain(getFact(id)!.claim)
    expect(brokenChips(d)).toEqual([])
  })

  it('campaign dialog shows the 4-category mini bar with shares summing ~100%', async () => {
    await mount()
    const ls = linesFor('recognition', 'TG')
    const i = ls.findIndex((l) => l.id === 'campaign')
    await click(segments()[i])
    const d = lastDialog()
    const h = [...d.querySelectorAll('h4')].find((x) => /Campaign split/.test(x.textContent ?? ''))!
    expect(h).toBeTruthy()
    const items = [...h.parentElement!.querySelectorAll('ul > li')]
    const cats = budget.lines[i].of_which.filter((o) => o.id.startsWith('cat-'))
    expect(cats).toHaveLength(4)
    expect(items).toHaveLength(4)
    const shares = items.map((li) => parseInt(li.querySelector('.font-semibold')!.textContent!, 10))
    expect(shares.every((n) => Number.isFinite(n) && n >= 0 && n <= 100)).toBe(true)
    const sum = shares.reduce((a, b) => a + b, 0)
    expect(sum).toBeGreaterThanOrEqual(97)
    expect(sum).toBeLessThanOrEqual(103)
    // Each bar has a width.
    items.forEach((li) => expect(parseFloat((li.querySelector('[aria-hidden] > div') as HTMLElement).style.width)).toBeGreaterThan(0))
  })

  it('a line without of_which shows no of_which section', async () => {
    await mount()
    const ls = linesFor('recognition', 'TG')
    const i = ls.findIndex((l) => l.of_which.length === 0)
    expect(i).toBeGreaterThanOrEqual(0)
    await click(segments()[i])
    expect([...lastDialog().querySelectorAll('h4')].some((h) => /Of which/.test(h.textContent ?? ''))).toBe(false)
  })

  it('Esc returns focus to the segment that opened it', async () => {
    await mount()
    const seg = segments()[1]
    seg.focus()
    await click(seg)
    await act(async () => {
      fireEvent.keyDown(lastDialog(), { key: 'Escape' })
    })
    expect(dialogs()).toHaveLength(0)
    await waitFor(() => expect(document.activeElement).toBe(seg))
  })
})

// ---------------------------------------------------------------- how it is calculated
describe('How this is calculated', () => {
  it('lists every line with its amount, formula and assumption, and the total', async () => {
    await mount()
    await click(within(root()).getByRole('button', { name: /How this is calculated/ }))
    const d = lastDialog()
    expect(titleOf(d)).toBe('How this is calculated')
    const items = [...d.querySelectorAll('ol > li')]
    expect(items).toHaveLength(budget.lines.length)
    budget.lines.forEach((l, i) => {
      expect(items[i].textContent).toContain(l.label)
      expect(items[i].textContent).toContain(both(l, 'recognition', 'TG'))
      expect(items[i].textContent).toContain(l.formula_text)
      expect(items[i].textContent).toContain(l.assumption)
    })
    const t = budget.totals.recognition.TG
    const b = budget.totals_base.recognition.TG
    expect(d.textContent).toContain(`Sourced estimate ${moneyRange(b.min, b.max)} \u2192 with 65% buffer ${moneyRange(t.min, t.max)}`)
    expect(d.textContent).toContain(`Total shown: min ${money(t.min)}, max ${money(t.max)}.`)
    expect(d.textContent).toContain(budget.uplift.assumption)
    expect(brokenChips(d)).toEqual([])
    noBroken(d)
  })

  it('follows scenario and state', async () => {
    await mount()
    await pickScenario('Full slate')
    await pickState('AP')
    await click(within(root()).getByRole('button', { name: /How this is calculated/ }))
    const t = budget.totals['full-slate'].AP
    expect(lastDialog().textContent).toContain(moneyRange(t.min, t.max))
    expect(lastDialog().textContent).toContain('Andhra Pradesh')
  })
})

// ---------------------------------------------------------------- context
describe('Context cards (not added to the total)', () => {
  it('win power card reads Rs 900–4,400 crore and opens a dialog with its note and fact', async () => {
    await mount()
    const btn = within(root()).getByRole('button', { name: /^Details: .*win power$/i })
    const card = btn.parentElement!
    expect(card.textContent).toContain(`Rs 900${DASH}4,400 crore`)
    await click(btn)
    const d = lastDialog()
    expect(titleOf(d)).toMatch(/win power$/i)
    expect(d.textContent).toMatch(/not (added to the total|part of the operational budget)/i)
    expect(d.textContent).toContain(budget.context.win_power.note)
    expect(d.textContent).toContain(moneyRange(budget.context.win_power.min, budget.context.win_power.max))
    for (const id of budget.context.win_power.fact_ids) expect(d.textContent).toContain(getFact(id)!.claim)
    expect(brokenChips(d)).toEqual([])
  })

  it('real spend warning reads Rs 15–50 crore and opens a dialog', async () => {
    await mount()
    const btn = within(root()).getByRole('button', { name: 'Details: Reported real spend per candidate' })
    expect(btn.parentElement!.textContent).toContain(`Rs 15${DASH}50 crore`)
    await click(btn)
    const d = lastDialog()
    expect(d.textContent).toContain(budget.context.reported_spend_per_candidate.text)
    expect(brokenChips(d)).toEqual([])
  })

  for (const [title, key] of [['What parties actually spent', 'spent'], ['What parties raised', 'income']] as const) {
    it(`${title}: card shows every benchmark; dialog lists label and crore`, async () => {
      await mount()
      const items = budget.context.benchmarks[key]
      const btn = within(root()).getByRole('button', { name: `Details: ${title}` })
      const card = btn.parentElement!
      for (const b of items) expect(card.textContent).toContain(croreText(b.crore))
      await click(btn)
      const d = lastDialog()
      expect(titleOf(d)).toBe(title)
      for (const b of items) expect(d.textContent).toContain(`${b.label}: ${croreText(b.crore)}`)
      expect(brokenChips(d)).toEqual([])
      noBroken(d)
    })
  }

  it('context figures are not in the headline or the bar', async () => {
    await mount()
    const segNames = segments().map((b) => b.getAttribute('aria-label')).join(' ')
    expect(segNames).not.toMatch(/win power|benchmark|real spend/i)
    expect(segments()).toHaveLength(budget.lines.length)
    expect(headline()).toBe(expectedHeadline('recognition', 'TG'))
  })
})

// ---------------------------------------------------------------- planning buffer / sourced base toggle
describe('Planning buffer and "Show sourced base" toggle', () => {
  it('starts buffered: aria-pressed false, "Includes 65% buffer" badge', async () => {
    await mount()
    const t = baseToggle()
    expect(t.textContent).toBe('Show sourced base')
    expect(t.getAttribute('aria-pressed')).toBe('false')
    expect(root().textContent).toContain('Includes 65% buffer')
    expect(root().textContent).not.toContain('Sourced base, no buffer')
  })

  it('toggle swaps headline, badge, bar and legend to the sourced base, and back', async () => {
    await mount()
    await click(baseToggle())
    expect(baseToggle().getAttribute('aria-pressed')).toBe('true')
    expect(baseToggle().textContent).toBe('Show with 65% buffer')
    expect(headline()).toBe(`Rs 42.36${DASH}165.09 crore`)
    expect(headline()).toBe(expectedHeadline('recognition', 'TG', true))
    expect(root().textContent).toContain('Sourced base, no buffer')
    const ls = linesFor('recognition', 'TG')
    segments().forEach((b, i) => {
      const r = ls[i].base.recognition.TG
      expect(b.getAttribute('aria-label')).toContain(moneyRange(r.min, r.max))
    })
    legendRows().forEach((tr, i) => {
      const r = ls[i].base.recognition.TG
      expect(tr.cells[1].textContent).toBe(moneyRange(r.min, r.max))
    })
    await click(baseToggle())
    expect(baseToggle().getAttribute('aria-pressed')).toBe('false')
    expect(headline()).toBe(expectedHeadline('recognition', 'TG'))
  })

  it('base mode follows scenario and state (full slate TG 94.24–204.94, AP 124.32–235.02)', async () => {
    await mount()
    await click(baseToggle())
    await pickScenario('Full slate')
    expect(headline()).toBe(`Rs 94.24${DASH}204.94 crore`)
    await pickState('AP')
    expect(headline()).toBe(`Rs 124.32${DASH}235.02 crore`)
    expect(headline()).toBe(expectedHeadline('full-slate', 'AP', true))
  })

  it('segment widths are the same share in base and buffered mode (uniform uplift)', async () => {
    await mount()
    const w1 = segments().map((b) => parseFloat(b.style.width))
    await click(baseToggle())
    const w2 = segments().map((b) => parseFloat(b.style.width))
    w1.forEach((w, i) => expect(w2[i]).toBeCloseTo(w, 3))
  })

  it('in base mode a line dialog still shows both the sourced and the buffered figure', async () => {
    await mount()
    await click(baseToggle())
    const ls = linesFor('recognition', 'TG')
    await click(segments()[0])
    expect(lastDialog().textContent).toContain(both(ls[0], 'recognition', 'TG'))
  })

  it('"How this is calculated" Total shown follows the toggle', async () => {
    await mount()
    await click(baseToggle())
    await click(within(root()).getByRole('button', { name: /How this is calculated/ }))
    const b = budget.totals_base.recognition.TG
    expect(lastDialog().textContent).toContain(`Total shown: min ${money(b.min)}, max ${money(b.max)}.`)
  })

  it('answer card warns that the cost to win power is not part of the operational budget', async () => {
    await mount()
    const wp = budget.context.win_power
    expect(root().textContent).toContain(`Not part of the operational budget: the reported cost to win power is ${moneyRange(wp.min, wp.max)}`)
    expect(moneyRange(wp.min, wp.max)).toBe(`Rs 900${DASH}4,400 crore`)
  })
})

// ---------------------------------------------------------------- gaps, expand, sanity
describe('Gaps, Expandable, sanity', () => {
  it('gaps list shows every budget.gaps entry and the count', async () => {
    await mount()
    const det = root().querySelector('details')!
    expect(det.querySelector('summary')!.textContent).toContain(`Not costed yet (${budget.gaps.length})`)
    expect([...det.querySelectorAll('li')].map((li) => li.textContent)).toEqual(budget.gaps)
  })

  it('Expand buttons exist for the answer and the where-it-goes blocks', async () => {
    await mount()
    expect(within(root()).getByRole('button', { name: 'Expand Total cost' })).toBeTruthy()
    expect(within(root()).getByRole('button', { name: 'Expand Where the money goes' })).toBeTruthy()
  })

  it('Expand Total cost opens a full view with the same headline and the horizon text', async () => {
    await mount()
    await click(within(root()).getByRole('button', { name: 'Expand Total cost' }))
    const d = lastDialog()
    expect(titleOf(d)).toBe('Total cost')
    expect(d.textContent).toContain(expectedHeadline('recognition', 'TG'))
    expect(d.textContent).toContain(budget.horizon_text)
    noBroken(d)
  })

  it('Expand Where the money goes shows the bar with full labels and every line; a segment there opens its dialog', async () => {
    await mount()
    await click(within(root()).getByRole('button', { name: 'Expand Where the money goes' }))
    const d = lastDialog()
    expect(titleOf(d)).toBe('Where the money goes')
    const segs = [...d.querySelectorAll('[role="group"] button')]
    expect(segs).toHaveLength(budget.lines.length)
    expect(d.querySelectorAll('tbody tr')).toHaveLength(budget.lines.length)
    for (const l of budget.lines) expect(d.textContent).toContain(l.label)
    await click(segs[0])
    expect(titleOf(lastDialog())).toBe(budget.lines[0].label)
  })

  it('Expand dialog closes on Esc and focus returns to the expand button', async () => {
    await mount()
    const b = within(root()).getByRole('button', { name: 'Expand Where the money goes' })
    b.focus()
    await click(b)
    await act(async () => {
      fireEvent.keyDown(lastDialog(), { key: 'Escape' })
    })
    expect(dialogs()).toHaveLength(0)
    await waitFor(() => expect(document.activeElement).toBe(b))
  })

  it('no NaN / undefined / null text anywhere and no broken chips', async () => {
    await mount()
    noBroken(root())
    expect(brokenChips(root())).toEqual([])
  })

  it('estimate badge names the overall trust floor', async () => {
    await mount()
    expect(root().textContent).toContain(`weakest source tier ${budget.trust_floor}`)
  })
})


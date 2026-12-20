// @vitest-environment jsdom
// Sub-task F: useHashTarget retry cleanup, mobile Compliance filter bar + sheet, card summary/details, "Show all N", #req-… deep links.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ComplianceCard, moneyText } from '@/components/ComplianceCard'
import { TooltipProvider } from '@/components/ui/tooltip'
import { setAppState } from '@/hooks/useAppState'
import { useHashTarget } from '@/hooks/useHashTarget'
import { SEVERITY_LABEL, authorityGroup, dedupe, filterRequirements, hasPenalty, type AppliesTo } from '@/lib/compliance'
import { requirements, slug } from '@/lib/data'
import Compliance from '@/sections/Compliance'
import { req } from './fixtures'

const origMatchMedia = window.matchMedia

function setWidth(desktop: boolean) {
  window.matchMedia = ((query: string) =>
    ({
      matches: /min-width/.test(query) ? desktop : false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList) as typeof window.matchMedia
}

function setHash(h: string) {
  history.replaceState(null, '', `/${h}`)
}
function navigate(h: string) {
  setHash(h)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

// Mirrors App: the hook lives in the parent, so its effect (and hashchange listener) registers after Compliance's.
function Host({ children }: { children?: ReactNode }) {
  useHashTarget()
  return <TooltipProvider>{children}</TooltipProvider>
}

const tg = (f: { appliesTo?: AppliesTo | null; penaltyOnly?: boolean } = {}) => filterRequirements(dedupe(requirements), { state: 'TG', ...f })
const cardIds = () => [...document.querySelectorAll('#compliance article[id^="req-"]')].map((a) => a.id)
const showAllBtn = () => screen.queryByRole('button', { name: /^Show all \d+$/, hidden: true })
const liveCount = () => Number(document.querySelector('#compliance [aria-live="polite"] strong')?.textContent)

async function renderCompliance(hash = '') {
  setHash(hash)
  let r!: ReturnType<typeof render>
  await act(async () => {
    r = render(<Host><Compliance /></Host>)
  })
  return r
}

function addEl(id: string) {
  const el = document.createElement('div')
  el.id = id
  document.body.appendChild(el)
  return el
}

beforeEach(() => {
  setWidth(true)
  setAppState('TG')
  setHash('')
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  window.matchMedia = origMatchMedia
  setHash('')
  document.body.querySelectorAll(':scope > div[id^="role-"], :scope > div[id^="req-"]').forEach((e) => e.remove())
})

// ---------------------------------------------------------------- useHashTarget
describe('useHashTarget: retry timers', () => {
  beforeEach(() => vi.useFakeTimers())

  it('unmount clears pending retries: a late #role-x element is never focused afterwards', () => {
    setHash('#role-x')
    const r = render(<Host />)
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    r.unmount()
    expect(vi.getTimerCount()).toBe(0)
    const el = addEl('role-x')
    const spy = vi.spyOn(el, 'focus')
    vi.advanceTimersByTime(2000)
    expect(spy).not.toHaveBeenCalled()
    expect(document.activeElement).not.toBe(el)
  })

  it('deep link #role-x, unmount, then a new render without a hash: stale element is not focused', () => {
    setHash('#role-x')
    const r = render(<Host />)
    r.unmount()
    setHash('')
    render(<Host />)
    const el = addEl('role-x')
    const spy = vi.spyOn(el, 'focus')
    vi.advanceTimersByTime(2000)
    expect(spy).not.toHaveBeenCalled()
  })

  it('deep link #role-x, unmount, new render with #role-y: only role-y is focused', () => {
    setHash('#role-x')
    render(<Host />).unmount()
    setHash('#role-y')
    render(<Host />)
    const x = addEl('role-x')
    const y = addEl('role-y')
    const spyX = vi.spyOn(x, 'focus')
    vi.advanceTimersByTime(150)
    expect(spyX).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(y)
  })

  it('rapid hash changes A -> B focus only B', () => {
    render(<Host />)
    navigate('#role-a')
    navigate('#role-b')
    const a = addEl('role-a')
    const b = addEl('role-b')
    const spyA = vi.spyOn(a, 'focus')
    vi.advanceTimersByTime(2000)
    expect(spyA).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(b)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('hash change to a non-target hash cancels a pending #req- retry', () => {
    render(<Host />)
    navigate('#req-a')
    navigate('#compliance')
    const a = addEl('req-a')
    const spy = vi.spyOn(a, 'focus')
    vi.advanceTimersByTime(2000)
    expect(spy).not.toHaveBeenCalled()
  })

  it('a target that appears late (within retries) is focused and gets tabindex=-1', () => {
    setHash('#role-late')
    render(<Host />)
    vi.advanceTimersByTime(350)
    const el = addEl('role-late')
    vi.advanceTimersByTime(100)
    expect(document.activeElement).toBe(el)
    expect(el.getAttribute('tabindex')).toBe('-1')
  })

  it('boundary: target appearing just before the last retry (750ms) is focused', () => {
    setHash('#req-edge')
    render(<Host />)
    vi.advanceTimersByTime(750)
    const el = addEl('req-edge')
    vi.advanceTimersByTime(100)
    expect(document.activeElement).toBe(el)
  })

  it('boundary: target appearing after the last retry (850ms) is not focused; no timers left', () => {
    setHash('#req-edge')
    render(<Host />)
    vi.advanceTimersByTime(850)
    expect(vi.getTimerCount()).toBe(0)
    const el = addEl('req-edge')
    const spy = vi.spyOn(el, 'focus')
    vi.advanceTimersByTime(2000)
    expect(spy).not.toHaveBeenCalled()
  })

  it('a target that never appears gives up without errors', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    setHash('#role-ghost')
    render(<Host />)
    expect(() => vi.advanceTimersByTime(5000)).not.toThrow()
    expect(vi.getTimerCount()).toBe(0)
    expect(err).not.toHaveBeenCalled()
  })

  it('malformed percent-encoding in the hash does not throw', () => {
    setHash('#role-%E0%A4')
    expect(() => render(<Host />)).not.toThrow()
    expect(() => vi.advanceTimersByTime(2000)).not.toThrow()
  })
})

// ---------------------------------------------------------------- ComplianceCard
describe('ComplianceCard: summary + Details disclosure', () => {
  const sample = dedupe(requirements).find((r) => hasPenalty(r) && r.due?.trim())

  it('summary shows title, due, fee, professional cost and penalty badge without expanding', () => {
    const r = sample ?? req('req:sample', { name: 'Sample', due: 'Within 30 days', penalty: { text: 'Fine of Rs 100', severity: 'fine' } as never })
    render(<TooltipProvider><ComplianceCard req={r} /></TooltipProvider>)
    const card = document.getElementById(slug(r.id))!
    const details = document.getElementById(`details-${slug(r.id)}`)!
    expect(details.hidden).toBe(true)
    const summary = (sel: string) => [...card.querySelectorAll(sel)].filter((e) => !details.contains(e))
    expect(within(card).getByRole('heading', { level: 3 }).textContent).toContain(r.name)
    const dds = summary('dd').map((d) => d.textContent)
    expect(dds).toContain(r.due!.trim())
    expect(dds).toContain(moneyText(r.fee_inr, r.fee_text))
    expect(dds).toContain(moneyText(r.pro_cost_inr, r.pro_cost_text))
    const dts = summary('dt').map((d) => d.textContent)
    expect(dts).toEqual(expect.arrayContaining(['Due / trigger', 'Official fee', 'Professional cost']))
    const header = card.querySelector('header')!
    expect(header.textContent).toContain(SEVERITY_LABEL[r.penalty!.severity])
  })

  it('empty fields: summary falls back to "Not recorded" / "n/a" and no penalty badge', () => {
    const r = req('req:empty', { name: 'Empty one' })
    render(<TooltipProvider><ComplianceCard req={r} /></TooltipProvider>)
    const header = document.querySelector('#req-empty header')!
    for (const label of Object.values(SEVERITY_LABEL)) expect(header.textContent).not.toContain(label)
    const dds = [...document.querySelectorAll('#req-empty > dl dd')].map((d) => d.textContent)
    expect(dds).toEqual(['Not recorded', 'n/a', 'n/a'])
  })

  it('Details button: aria-expanded false -> true -> false, aria-controls points at an existing hidden details-req-… element', () => {
    const r = req('req:x:1', { name: 'X' })
    render(<TooltipProvider><ComplianceCard req={r} /></TooltipProvider>)
    const btn = screen.getByRole('button', { name: 'Details' })
    expect(btn.getAttribute('aria-expanded')).toBe('false')
    const ctl = btn.getAttribute('aria-controls')!
    expect(ctl).toBe('details-req-x-1')
    const panel = document.getElementById(ctl)!
    expect(panel).not.toBeNull()
    expect(panel.hidden).toBe(true)
    fireEvent.click(btn)
    expect(btn.getAttribute('aria-expanded')).toBe('true')
    expect(panel.hidden).toBe(false)
    fireEvent.click(btn)
    expect(btn.getAttribute('aria-expanded')).toBe('false')
    expect(panel.hidden).toBe(true)
  })

  it('a card whose id is the current hash mounts expanded; other cards stay collapsed', () => {
    setHash('#req-x-1')
    render(<TooltipProvider><ComplianceCard req={req('req:x:1')} /><ComplianceCard req={req('req:x:2')} /></TooltipProvider>)
    expect(document.querySelector('#req-x-1 button[aria-expanded]')!.getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelector('#req-x-2 button[aria-expanded]')!.getAttribute('aria-expanded')).toBe('false')
  })

  it('hashchange to a mounted card expands it', () => {
    render(<TooltipProvider><ComplianceCard req={req('req:x:1')} /></TooltipProvider>)
    act(() => navigate('#req-x-1'))
    expect(document.querySelector('#req-x-1 button[aria-expanded]')!.getAttribute('aria-expanded')).toBe('true')
  })

  it('malformed percent-encoded hash does not crash card render', () => {
    setHash('#req-%E0%A4')
    expect(() => render(<TooltipProvider><ComplianceCard req={req('req:x:1')} /></TooltipProvider>)).not.toThrow()
  })
})

// ---------------------------------------------------------------- Compliance section
describe('Compliance: ids', () => {
  it('no req-…-details ids; every req-<slug> id is unique; every aria-controls resolves', async () => {
    await renderCompliance()
    const all = [...document.querySelectorAll('[id]')].map((e) => e.id)
    expect(all.filter((id) => /^req-.*-details$/.test(id))).toEqual([])
    const reqIds = all.filter((id) => id.startsWith('req-'))
    expect(reqIds.length).toBeGreaterThan(0)
    expect(new Set(reqIds).size).toBe(reqIds.length)
    const known = new Set(dedupe(requirements).map((r) => slug(r.id)))
    expect(reqIds.filter((id) => !known.has(id))).toEqual([])
    for (const b of document.querySelectorAll('#compliance article button[aria-controls^="details-"]')) {
      expect(document.getElementById(b.getAttribute('aria-controls')!)).not.toBeNull()
    }
  })
})

describe('Compliance >= 768', () => {
  it('renders every card, inline filters, no Filters button and no "Show all"', async () => {
    await renderCompliance()
    expect(cardIds().sort()).toEqual(tg().map((r) => slug(r.id)).sort())
    expect(showAllBtn()).toBeNull()
    expect(screen.queryByRole('button', { name: /^Filters/ })).toBeNull()
    expect(screen.getByRole('combobox', { name: 'Category' })).toBeTruthy()
  })
})

describe('Compliance < 768: sticky filter bar + sheet', () => {
  beforeEach(() => setWidth(false))
  // hidden: true because the open modal sheet aria-hides the rest of the page
  const filtersBtn = () => screen.getByRole('button', { name: /^Filters/, hidden: true })

  it('sticky bar sits under the nav via var(--nav-h…) and is one row: search + Filters', async () => {
    await renderCompliance()
    const search = screen.getByRole('textbox', { name: 'Search requirements' })
    const bar = search.closest('.sticky') as HTMLElement
    expect(bar).not.toBeNull()
    expect(bar.className).toMatch(/top-\[var\(--nav-h/)
    const row = bar.firstElementChild as HTMLElement
    expect(row.className.split(/\s+/)).not.toContain('flex-wrap')
    expect(row.children).toHaveLength(2)
    expect(row.children[0].contains(search)).toBe(true)
    expect(row.children[1]).toBe(filtersBtn())
    // inline desktop controls are not in the bar
    expect(within(bar).queryByRole('combobox', { name: 'Category' })).toBeNull()
    expect(within(bar).queryByRole('switch')).toBeNull()
  })

  it('Filters button shows no count with no filters, then the active-filter count', async () => {
    await renderCompliance()
    expect(filtersBtn().textContent).toBe('Filters')
    fireEvent.click(filtersBtn())
    const sheet = await screen.findByRole('dialog')
    fireEvent.click(within(sheet).getByRole('radio', { name: 'candidate' }))
    expect(filtersBtn().textContent).toBe('Filters1')
    fireEvent.click(within(sheet).getByRole('switch'))
    expect(filtersBtn().textContent).toBe('Filters2')
    // toggling off decrements
    fireEvent.click(within(sheet).getByRole('radio', { name: 'candidate' }))
    expect(filtersBtn().textContent).toBe('Filters1')
  })

  it('the sheet contains category, applies-to and penalty filters', async () => {
    await renderCompliance()
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(filtersBtn())
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('combobox', { name: 'Category' })).toBeTruthy()
    const group = within(sheet).getByRole('radiogroup', { name: 'Applies to' })
    for (const a of ['party', 'candidate', 'office']) expect(within(group).getByRole('radio', { name: a })).toBeTruthy()
    expect(within(sheet).getByRole('switch')).toBeTruthy()
    expect(sheet.textContent).toContain('Has penalty')
  })

  it('filters applied in the sheet change the list (count, Show all N, and rendered cards)', async () => {
    await renderCompliance()
    fireEvent.click(filtersBtn())
    const sheet = await screen.findByRole('dialog')
    fireEvent.click(within(sheet).getByRole('switch'))
    const want = tg({ penaltyOnly: true })
    expect(liveCount()).toBe(want.length)
    expect(within(sheet).getByRole('button', { name: `Show ${want.length} ${want.length === 1 ? 'item' : 'items'}` })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: /^Show \d+ items?$/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const wantIds = new Set(want.map((r) => slug(r.id)))
    expect(cardIds().every((id) => wantIds.has(id))).toBe(true)
    expect(cardIds()).toHaveLength(Math.min(9, want.length))
  })
})

describe('Compliance < 768: first 9 then "Show all N"', () => {
  beforeEach(() => setWidth(false))

  it('only the first 9 cards render, then "Show all N" with N = matching count; clicking renders all', async () => {
    const want = tg()
    expect(want.length).toBeGreaterThan(9) // precondition of this AC
    await renderCompliance()
    expect(cardIds()).toEqual(want.slice(0, 9).map((r) => slug(r.id)))
    expect(showAllBtn()!.textContent).toBe(`Show all ${want.length}`)
    fireEvent.click(showAllBtn()!)
    expect(cardIds().sort()).toEqual(want.map((r) => slug(r.id)).sort())
    expect(showAllBtn()).toBeNull()
  })

  it('both sides of the 9-card limit across filter combinations: N tracks the filters, button iff N > 9', async () => {
    await renderCompliance()
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }))
    const sheet = await screen.findByRole('dialog')
    const sw = within(sheet).getByRole('switch')
    const seen = { over: false, under: false }
    for (const a of [null, 'party', 'candidate', 'office'] as const) {
      if (a) fireEvent.click(within(sheet).getByRole('radio', { name: a }))
      for (const pen of [false, true]) {
        if ((sw.getAttribute('aria-checked') === 'true') !== pen) fireEvent.click(sw)
        const n = tg({ appliesTo: a, penaltyOnly: pen }).length
        expect(liveCount(), `${a}/${pen}`).toBe(n)
        expect(cardIds(), `${a}/${pen}`).toHaveLength(Math.min(9, n))
        if (n > 9) {
          seen.over = true
          expect(showAllBtn()?.textContent, `${a}/${pen}`).toBe(`Show all ${n}`)
        } else {
          seen.under = true
          expect(showAllBtn(), `${a}/${pen}`).toBeNull()
        }
      }
      if (a) fireEvent.click(within(sheet).getByRole('radio', { name: a })) // deselect
    }
    expect(seen.over).toBe(true)
  })

  it('search narrowing to <= 9 hides the button; clearing it brings it back with the full N', async () => {
    await renderCompliance()
    const target = tg()[0]
    const input = screen.getByRole('textbox', { name: 'Search requirements' })
    fireEvent.change(input, { target: { value: target.name } })
    const n = liveCount()
    expect(n).toBeGreaterThanOrEqual(1)
    if (n <= 9) expect(showAllBtn()).toBeNull()
    fireEvent.change(input, { target: { value: '' } })
    expect(showAllBtn()!.textContent).toBe(`Show all ${tg().length}`)
  })

  it('no-match search shows the empty state and no button', async () => {
    await renderCompliance()
    fireEvent.change(screen.getByRole('textbox', { name: 'Search requirements' }), { target: { value: 'zzqqxx-no-such-thing' } })
    expect(cardIds()).toEqual([])
    expect(showAllBtn()).toBeNull()
    expect(screen.getByText('No requirements match these filters.')).toBeTruthy()
  })

  it('authority view is capped too and its "Show all N" renders every card', async () => {
    await renderCompliance()
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'By authority' }))
    await waitFor(() => expect(screen.getByRole('tab', { name: 'By authority' }).getAttribute('aria-selected')).toBe('true'))
    expect(cardIds()).toHaveLength(9)
    fireEvent.click(showAllBtn()!)
    expect(cardIds()).toHaveLength(tg().length)
  })
})

// ---------------------------------------------------------------- deep links
describe('#req-… deep links render, expand and focus the card', () => {
  const expectLinked = async (id: string) => {
    await waitFor(() => expect(document.activeElement?.id).toBe(id), { timeout: 3000 })
    const card = document.getElementById(id)!
    expect(card.tagName).toBe('ARTICLE')
    expect(card.querySelector('button[aria-controls]')!.getAttribute('aria-expanded')).toBe('true')
    expect(document.getElementById(`details-${id}`)!.hidden).toBe(false)
  }

  it('mobile, on load: a card beyond the first 9', async () => {
    setWidth(false)
    const target = tg()[10] ?? tg().at(-1)!
    const id = slug(target.id)
    await renderCompliance(`#${id}`)
    await expectLinked(id)
  })

  it('mobile, hashchange after mount: a card beyond the first 9', async () => {
    setWidth(false)
    const target = tg().at(-1)!
    const id = slug(target.id)
    await renderCompliance()
    expect(document.getElementById(id)).toBeNull()
    await act(async () => navigate(`#${id}`))
    await expectLinked(id)
  })

  it('a card in a collapsed authority group', async () => {
    await renderCompliance()
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'By authority' }))
    const target = tg()[0]
    const group = authorityGroup(target.authority)
    const trigger = screen.getAllByRole('button').find((b) => b.getAttribute('aria-expanded') === 'true' && b.textContent?.startsWith(group))!
    expect(trigger).toBeTruthy()
    fireEvent.click(trigger)
    const id = slug(target.id)
    await waitFor(() => expect(document.getElementById(id)).toBeNull())
    await act(async () => navigate(`#${id}`))
    await expectLinked(id)
  })

  it('while the Table view is active (table rows share the req- id)', async () => {
    await renderCompliance()
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Table' }))
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Table' }).getAttribute('aria-selected')).toBe('true'))
    const id = slug(tg()[0].id)
    await act(async () => navigate(`#${id}`))
    await expectLinked(id)
  })

  it('mobile + Table view + card beyond 9', async () => {
    setWidth(false)
    await renderCompliance()
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Table' }))
    const id = slug(tg().at(-1)!.id)
    await act(async () => navigate(`#${id}`))
    await expectLinked(id)
  })

  it('a card hidden by an active filter is still reached', async () => {
    setWidth(false)
    await renderCompliance()
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }))
    const sheet = await screen.findByRole('dialog')
    fireEvent.click(within(sheet).getByRole('switch'))
    fireEvent.click(within(sheet).getByRole('button', { name: /^Show \d+ items?$/ }))
    const target = tg().find((r) => !hasPenalty(r))
    if (!target) return // every TG requirement has a penalty
    const id = slug(target.id)
    await act(async () => navigate(`#${id}`))
    await expectLinked(id)
  })
})

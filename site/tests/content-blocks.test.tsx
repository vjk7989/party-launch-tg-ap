// @vitest-environment jsdom
// H1 content blocks: Process MCC tiles, Seats BoothMath, Money consultancy fees.
import { act, fireEvent, render, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import bodiesJson from '@/data/bodies.json'
import factsJson from '@/data/facts.json'
import phasesJson from '@/data/phases.json'
import thresholdsJson from '@/data/thresholds.json'
import { BoothMath } from '@/components/BoothMath'
import { TooltipProvider } from '@/components/ui/tooltip'
import { setAppState } from '@/hooks/useAppState'
import Money from '@/sections/Money'
import Process from '@/sections/Process'
import Seats from '@/sections/Seats'

type RawFact = { id: string; value: string; unit?: string }
type StateCode = 'TG' | 'AP'
const FACTS = factsJson as unknown as RawFact[]
const FACT_IDS = new Set(FACTS.map((f) => f.id))
const raw = (id: string) => FACTS.find((f) => f.id === id)!
const num = (id: string) => Number(raw(id).value.replace(/[^\d]/g, ''))
const fmt = (n: number) => Math.round(n).toLocaleString('en-IN')

const ELECTORS: Record<StateCode, string> = { TG: 'WS3-010', AP: 'WS3-013' }
const BOOTHS: Record<StateCode, string> = { TG: 'WS3-011', AP: 'WS3-014' }

/** Independent recompute from the JSON exports (not via the component's helpers). */
function expected(state: StateCode) {
  const booths = num(BOOTHS[state])
  const electors = num(ELECTORS[state])
  const acs = (bodiesJson as { id: string; seats: Record<StateCode, number> }[]).find((b) => b.id === 'body:assembly')!.seats[state]
  // WS4-015: "15-18 members per booth"; WS4-001: "1 polling agent + 2 relievers".
  const [min, max] = /(\d+)-(\d+)/.exec(raw('WS4-015').value)!.slice(1).map(Number)
  const m = /(\d+)\s*polling agent\s*\+\s*(\d+)\s*relievers/.exec(raw('WS4-001').value)!
  const pollDay = Number(m[1]) + Number(m[2])
  const contest = Number((thresholdsJson as { id: string; value: Record<StateCode, number | string> }[]).find((t) => t.id === 'thr:para10b-contest')!.value[state])
  const growth = (phasesJson as { id: string; kind: string; order: number; seats_needed?: Record<StateCode, number> }[])
    .filter((p) => p.kind === 'growth')
    .sort((a, b) => a.order - b.order)
  const seats = growth
    .map((p) => {
      const won = p.seats_needed?.[state] ?? 0
      return won > 0 ? won : p.id === 'phase:symbol' ? contest : 0
    })
    .filter((s) => s > 0)
  seats.push(acs)
  const bpa = booths / acs
  return {
    booths,
    min,
    max,
    pollDay,
    boothsPerAC: bpa,
    votersPerBooth: electors / booths,
    rows: seats.map((s) => ({ seats: s, booths: s * bpa, team: [s * bpa * min, s * bpa * max], agents: s * bpa * pollDay })),
  }
}

async function mount(ui: React.ReactElement) {
  let r!: ReturnType<typeof render>
  await act(async () => {
    r = render(<TooltipProvider>{ui}</TooltipProvider>)
  })
  return r
}

const BAD_TEXT = /\bNaN\b|\bundefined\b|\bInfinity\b/

/** Every FactChip label is a plain fact id or "<id> +N"; broken chips render "<ids>?". */
function chipLabels(root: ParentNode) {
  return [...root.querySelectorAll('[data-slot="badge"], .font-mono')]
    .map((b) => b.textContent ?? '')
    .filter((t) => /^WS\d/.test(t))
}
function assertChipsOk(root: HTMLElement) {
  const buttons = [...root.querySelectorAll('button[aria-label^="Source for:"]')]
  expect(buttons.length).toBeGreaterThan(0)
  for (const t of chipLabels(root)) {
    expect(t, `broken chip "${t}"`).not.toMatch(/\?$/)
    const id = /^(\S+)/.exec(t)![1]
    expect(FACT_IDS.has(id), `chip id ${id} not in facts.json`).toBe(true)
  }
  // Belt and braces: no "?"-terminated WS badge anywhere.
  expect(root.textContent ?? '').not.toMatch(/WS\d+-\d+\w*\?/)
}

const blockByHeading = (root: HTMLElement, text: RegExp, tag = 'h3') => {
  const h = [...root.querySelectorAll(tag)].find((e) => text.test(e.textContent ?? ''))
  expect(h, `heading ${text}`).toBeTruthy()
  return h as HTMLElement
}

beforeEach(() => {
  act(() => setAppState('TG'))
})

// ---------------- Process: MCC ----------------
describe('Process MCC block', () => {
  const mccGrid = (root: HTMLElement) => blockByHeading(root, /Model Code of Conduct applies/).nextElementSibling as HTMLElement

  it('renders tiles for WS2-059 and WS2-060 with resolving chips and badges', async () => {
    const { container } = await mount(<Process />)
    const grid = mccGrid(container)
    expect(grid).toBeTruthy()
    for (const id of ['WS2-059', 'WS2-060']) {
      const btn = within(grid).getByText(id, { selector: '*' }).closest('button')!
      expect(btn).toBeTruthy()
      const tile = btn.closest('h4')?.parentElement ?? (btn.closest('div.flex.flex-col') as HTMLElement)
      expect(tile.querySelector('h4')).toBeTruthy()
      // ConfidenceBadge: "<level> confidence" + "reported".
      expect(tile.textContent).toMatch(/confidence/)
      expect(tile.textContent).toMatch(/reported/)
    }
    expect(grid.querySelectorAll('h4').length).toBe(2)
  })

  it('renders the WS7-039 note with its penalty value and a chip', async () => {
    const { container } = await mount(<Process />)
    const grid = mccGrid(container)
    expect(grid.textContent).toContain(raw('WS7-039').value)
    expect(within(grid).getByText('WS7-039')).toBeTruthy()
    expect(grid.textContent).toMatch(/not a statute/)
  })

  it('MCC tiles carry the fact claims and no empty/undefined text', async () => {
    const { container } = await mount(<Process />)
    const grid = mccGrid(container)
    for (const id of ['WS2-059', 'WS2-060']) {
      const claim = (factsJson as unknown as { id: string; claim: string }[]).find((f) => f.id === id)!.claim
      expect(grid.textContent).toContain(claim)
    }
    expect(grid.textContent).not.toMatch(BAD_TEXT)
    assertChipsOk(grid)
  })
})

// ---------------- BoothMath ----------------
const boothRoot = (root: HTMLElement) => blockByHeading(root, /^Booth arithmetic/).closest('div.flex.flex-col.gap-4') as HTMLElement
const dd = (root: HTMLElement, label: string) => {
  const dt = [...root.querySelectorAll('dt')].find((d) => d.textContent === label)
  expect(dt, label).toBeTruthy()
  return dt!.nextElementSibling!.textContent ?? ''
}

function assertBoothMath(root: HTMLElement, state: StateCode) {
  const e = expected(state)
  expect(blockByHeading(root, /^Booth arithmetic/).textContent).toContain(`(${state})`)
  expect(dd(root, 'Booths')).toBe(fmt(e.booths))
  expect(dd(root, 'Booths per constituency')).toBe(`~${fmt(e.boothsPerAC)}`)
  expect(dd(root, 'Voters per booth')).toBe(`~${fmt(e.votersPerBooth)}`)
  expect(dd(root, 'Workers per booth')).toBe(`${e.min}-${e.max}`)
  const rows = [...root.querySelectorAll('tbody tr')]
  expect(rows.length).toBe(e.rows.length)
  rows.forEach((tr, i) => {
    const r = e.rows[i]
    const cells = [...tr.querySelectorAll('td')].map((c) => c.textContent)
    expect(cells).toEqual([String(r.seats), `~${fmt(r.booths)}`, `~${fmt(r.team[0])}-${fmt(r.team[1])}`, `~${fmt(r.agents)}`])
  })
  // Full-coverage row: booths equal the reported booth count (rounding only).
  const last = rows.at(-1)!
  expect(last.querySelector('th')!.textContent).toMatch(/full coverage/)
  expect(last.querySelectorAll('td')[1].textContent).toBe(`~${fmt(e.booths)}`)
  expect(root.textContent).not.toMatch(BAD_TEXT)
  // Derived numbers carry an estimate badge.
  expect([...root.querySelectorAll('[data-slot="badge"], span')].some((b) => b.textContent === 'estimate')).toBe(true)
  assertChipsOk(root)
  const chip = root.querySelector('button[aria-label^="Source for:"]')!
  expect(chip.textContent).toBe(`${BOOTHS[state]} +5`)
}

describe('BoothMath', () => {
  it.each(['TG', 'AP'] as const)('direct render matches facts.json recompute (%s)', async (s) => {
    const { container } = await mount(<BoothMath state={s} />)
    assertBoothMath(container, s)
  })

  it('TG and AP give different numbers', async () => {
    const tg = expected('TG')
    const ap = expected('AP')
    expect(fmt(tg.boothsPerAC)).not.toBe(fmt(ap.boothsPerAC))
    expect(fmt(tg.votersPerBooth)).not.toBe(fmt(ap.votersPerBooth))
  })

  it('sanity: recomputed values are finite and plausible', () => {
    for (const s of ['TG', 'AP'] as const) {
      const e = expected(s)
      for (const n of [e.boothsPerAC, e.votersPerBooth, ...e.rows.flatMap((r) => [r.booths, ...r.team, r.agents])]) {
        expect(Number.isFinite(n)).toBe(true)
        expect(n).toBeGreaterThan(0)
      }
      // A polling station holds at most ~1500 electors (ECI norm); averages should sit well under that.
      expect(e.votersPerBooth).toBeLessThan(1500)
      expect(e.min).toBeLessThan(e.max)
      expect(e.pollDay).toBe(3)
    }
  })

  it('inside Seats: follows the global state and switches TG -> AP -> TG', async () => {
    const { container } = await mount(<Seats />)
    assertBoothMath(boothRoot(container), 'TG')
    act(() => setAppState('AP'))
    assertBoothMath(boothRoot(container), 'AP')
    act(() => setAppState('TG'))
    assertBoothMath(boothRoot(container), 'TG')
  })

  it('inside Seats: the in-section StateToggle drives BoothMath', async () => {
    const { container } = await mount(<Seats />)
    const ap = [...container.querySelectorAll('button, [role="radio"], [role="tab"]')].find((b) => b.textContent?.trim().startsWith('AP') || b.textContent?.includes('Andhra'))
    expect(ap, 'AP toggle').toBeTruthy()
    await act(async () => {
      fireEvent.click(ap!)
    })
    assertBoothMath(boothRoot(container), 'AP')
  })
})

// ---------------- Money: consultancy fees ----------------
const FEE_IDS = ['WS4-022', 'WS4-022v', 'WS4-023', 'WS4-024', 'WS4-027', 'WS4-028']

describe('Money consultancy fees', () => {
  const block = (root: HTMLElement) => blockByHeading(root, /Political consultancy fees/).parentElement as HTMLElement

  it('table (sm+) and stacked cards (<sm) both exist with six rows each, same order', async () => {
    const { container } = await mount(<Money />)
    const b = block(container)
    const tableWrap = b.querySelector('div.hidden.sm\\:block') as HTMLElement
    const list = b.querySelector('ul.sm\\:hidden') as HTMLElement
    expect(tableWrap).toBeTruthy()
    expect(list).toBeTruthy()
    const trs = [...tableWrap.querySelectorAll('tbody tr')]
    const lis = [...list.querySelectorAll(':scope > li')]
    expect(trs.length).toBe(6)
    expect(lis.length).toBe(trs.length)
    const ids = (els: Element[]) => els.map((e) => e.querySelector('button[aria-label^="Source for:"]')!.textContent)
    expect(ids(trs)).toEqual(FEE_IDS)
    expect(ids(lis)).toEqual(FEE_IDS)
  })

  it('each row/card has a reported or estimate badge, a confidence badge and a resolving chip', async () => {
    const { container } = await mount(<Money />)
    const b = block(container)
    const rows = [...b.querySelectorAll('tbody tr'), ...b.querySelectorAll('ul > li')]
    expect(rows.length).toBe(12)
    for (const r of rows) {
      const badges = [...r.querySelectorAll('[data-slot="badge"]')].map((x) => x.textContent)
      const kinds = badges.filter((t) => t === 'reported' || t === 'estimate')
      expect(kinds.length, r.textContent ?? '').toBe(1)
      expect(badges.some((t) => /confidence$/.test(t ?? ''))).toBe(true)
    }
    // WS4-023 and WS4-027 are estimates; the rest reported.
    const kindOf = (id: string) => {
      const tr = [...b.querySelectorAll('tbody tr')].find((t) => t.querySelector('button')?.textContent === id)!
      return [...tr.querySelectorAll('[data-slot="badge"]')].map((x) => x.textContent).find((t) => t === 'reported' || t === 'estimate')
    }
    expect(FEE_IDS.map(kindOf)).toEqual(['reported', 'reported', 'estimate', 'reported', 'estimate', 'reported'])
    assertChipsOk(b)
  })

  it('no raw unit text, n/a, or broken values in either layout', async () => {
    const { container } = await mount(<Money />)
    const b = block(container)
    const text = b.textContent ?? ''
    expect(text).not.toMatch(/INR crore/)
    expect(text).not.toMatch(/\bINR\b/)
    expect(text).not.toMatch(/\bn\/a\b/i)
    expect(text).not.toMatch(BAD_TEXT)
    // WS4-022v (value 41.49, unit "INR crore") renders as a formatted rupee figure.
    expect(text).toMatch(/Rs 41\.49 crore/)
    // Every figure cell / card figure is non-empty.
    for (const cell of b.querySelectorAll('tbody tr td:nth-child(2)')) expect(cell.textContent?.trim()).not.toBe('')
    for (const p of b.querySelectorAll('ul > li > p.text-lg')) expect(p.textContent?.trim()).not.toBe('')
  })

  it('every fee id exists in facts.json', () => {
    for (const id of FEE_IDS) expect(FACT_IDS.has(id), id).toBe(true)
  })
})

// ---------------- Global ----------------
describe('global: no broken FactChips in Process, Seats, Money', () => {
  it.each([
    ['Process', Process],
    ['Seats', Seats],
    ['Money', Money],
  ] as const)('%s: every chip resolves (TG and AP)', async (_n, C) => {
    for (const s of ['TG', 'AP'] as const) {
      act(() => setAppState(s))
      const { container, unmount } = await mount(<C />)
      assertChipsOk(container)
      unmount()
    }
  })
})

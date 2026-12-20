// @vitest-environment jsdom
// SourceRegister sort/links, Money cost chart layout, Evidence sentiment headings.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SourceRegister from '@/components/SourceRegister'
import { TooltipProvider } from '@/components/ui/tooltip'
import { setAppState } from '@/hooks/useAppState'
import { costs, facts, getPhase, sources, type Source } from '@/lib/data'
import Evidence from '@/sections/Evidence'
import Money from '@/sections/Money'

// Real data has no archive_url / link_status yet, so decorate a few real records.
// The top three by default (trust) order get: archive+blocked, archive only, missing optional fields.
vi.mock('@/data/sources.json', async (importOriginal) => {
  const m = await importOriginal<{ default: Record<string, unknown>[] }>()
  const arr = structuredClone(m.default) as (Record<string, unknown> & { trust_tier: string; facts: string[]; title: string })[]
  // Real data now carries archive_url/link_status; strip them so only the decorated records below have them.
  for (const s of arr) {
    delete s.archive_url
    delete s.link_status
  }
  const rank: Record<string, number> = { A: 0, B: 1, C: 2 }
  const top = [...arr].sort((a, b) => rank[a.trust_tier] - rank[b.trust_tier] || b.facts.length - a.facts.length || a.title.localeCompare(b.title))
  top[0].archive_url = 'https://web.archive.org/web/2026/https://example.org/a'
  top[0].link_status = 'blocked'
  top[1].archive_url = 'https://web.archive.org/web/2026/https://example.org/b'
  top[1].link_status = 'ok'
  delete top[2].trust_condition
  delete top[2].publisher
  delete top[2].domain
  delete top[2].trust_reason
  return { default: arr }
})

type Src = Source & { archive_url?: string; link_status?: string }
const RANK = { A: 0, B: 1, C: 2 } as const
const byTitle = (a: Src, b: Src) => a.title.localeCompare(b.title)
const ORDER = {
  trust: (a: Src, b: Src) => RANK[a.trust_tier] - RANK[b.trust_tier] || b.facts.length - a.facts.length || byTitle(a, b),
  cited: (a: Src, b: Src) => b.facts.length - a.facts.length || byTitle(a, b),
  az: byTitle,
}
const expected = (k: keyof typeof ORDER) => [...(sources as Src[])].sort(ORDER[k]).slice(0, 25).map((s) => s.title)
const table = () => document.getElementById('sources-table')!
const tableTitles = () => [...table().querySelectorAll('tbody tr td p.font-semibold')].map((p) => p.textContent)
const sortSelect = () => screen.getByLabelText('Sort') as HTMLSelectElement
const rowOf = (title: string) => [...table().querySelectorAll('tbody tr')].find((tr) => tr.querySelector('p.font-semibold')?.textContent === title) as HTMLElement

const RAW_VALUES = new Set(facts.map((f) => (f.value ?? '').trim()))

async function mount(ui: React.ReactElement) {
  await act(async () => {
    render(<TooltipProvider>{ui}</TooltipProvider>)
  })
}

describe('SourceRegister', () => {
  it('eyebrow reads "Sources"', async () => {
    await mount(<SourceRegister />)
    const header = document.querySelector('#sources header')!
    expect(header.querySelector('p')?.textContent).toBe('Sources')
  })

  it('default order: tier A first, then fact count desc, then title', async () => {
    await mount(<SourceRegister />)
    expect(sortSelect().value).toBe('trust')
    expect(tableTitles()).toEqual(expected('trust'))
    const shown = (sources as Src[]).filter((s) => tableTitles().includes(s.title))
    const tiers = tableTitles().map((t) => shown.find((s) => s.title === t)!.trust_tier)
    expect(tiers[0]).toBe('A')
    expect([...tiers].sort()).toEqual(tiers)
  })

  it('Sort select offers Trust, Most cited and A-Z', async () => {
    await mount(<SourceRegister />)
    const opts = [...sortSelect().options].map((o) => [o.value, o.textContent])
    expect(opts.map((o) => o[0])).toEqual(['trust', 'cited', 'az'])
    expect(opts[0][1]).toBe('Trust')
    expect(opts[1][1]).toBe('Most cited')
    expect(opts[2][1]).toMatch(/^A[-\u2013]Z$/)
  })

  it.each(['cited', 'az'] as const)('Sort=%s reorders the rows', async (k) => {
    await mount(<SourceRegister />)
    fireEvent.change(sortSelect(), { target: { value: k } })
    expect(tableTitles()).toEqual(expected(k))
  })

  it('A-Z then back to Trust restores the default order', async () => {
    await mount(<SourceRegister />)
    fireEvent.change(sortSelect(), { target: { value: 'az' } })
    fireEvent.change(sortSelect(), { target: { value: 'trust' } })
    expect(tableTitles()).toEqual(expected('trust'))
  })

  it('changing the sort resets to page 1', async () => {
    await mount(<SourceRegister />)
    const nav = screen.getByRole('navigation', { name: 'Register pages' })
    fireEvent.click(within(nav).getByRole('button', { name: 'Next' }))
    expect(within(nav).getByText(/^Page 2 of/)).toBeTruthy()
    fireEvent.change(sortSelect(), { target: { value: 'cited' } })
    expect(within(nav).getByText(/^Page 1 of/)).toBeTruthy()
    expect(tableTitles()).toEqual(expected('cited'))
    expect((within(nav).getByRole('button', { name: 'Previous' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('every visible source has an "Open source" link with target=_blank and rel noopener', async () => {
    await mount(<SourceRegister />)
    const rows = [...table().querySelectorAll('tbody tr')]
    expect(rows.length).toBe(25)
    for (const tr of rows) {
      const a = within(tr as HTMLElement).getByRole('link', { name: /Open source/ }) as HTMLAnchorElement
      expect(a.target).toBe('_blank')
      expect(a.rel.split(/\s+/)).toContain('noopener')
      expect(a.getAttribute('href')).toBeTruthy()
    }
    // Mobile list mirrors the table: same number of links overall.
    const all = screen.getAllByRole('link', { name: /Open source/ })
    expect(all.length).toBe(50)
    for (const a of all) expect((a as HTMLAnchorElement).rel).toMatch(/\bnoopener\b/)
  })

  it('"Archived copy" appears only when archive_url is set', async () => {
    await mount(<SourceRegister />)
    const top = (sources as Src[]).slice().sort(ORDER.trust)
    for (const s of top.slice(0, 25)) {
      const links = within(rowOf(s.title)).queryAllByRole('link', { name: /Archived copy/ })
      if (s.archive_url) {
        expect(links).toHaveLength(1)
        expect(links[0].getAttribute('href')).toBe(s.archive_url)
        expect((links[0] as HTMLAnchorElement).target).toBe('_blank')
        expect((links[0] as HTMLAnchorElement).rel).toMatch(/\bnoopener\b/)
      } else expect(links, s.title).toHaveLength(0)
    }
    // two decorated sources x (table + mobile card)
    expect(screen.getAllByRole('link', { name: /Archived copy/ })).toHaveLength(4)
  })

  it('"site blocks automated checks" only for link_status === "blocked"', async () => {
    await mount(<SourceRegister />)
    const top = (sources as Src[]).slice().sort(ORDER.trust)
    expect(within(rowOf(top[0].title)).getByText('site blocks automated checks')).toBeTruthy()
    // link_status "ok" with an archive must not show the note
    expect(within(rowOf(top[1].title)).queryByText('site blocks automated checks')).toBeNull()
    expect(screen.getAllByText('site blocks automated checks')).toHaveLength(2)
  })

  it('a source missing optional fields renders and expands without crashing', async () => {
    await mount(<SourceRegister />)
    const s = (sources as Src[]).slice().sort(ORDER.trust)[2]
    expect(s.publisher).toBeUndefined()
    const tr = rowOf(s.title)
    expect(tr).toBeTruthy()
    fireEvent.click(within(tr).getByRole('button', { name: `Show facts of ${s.title}` }))
    expect(document.getElementById(`src-${s.sid}`)).toBeTruthy()
    const text = document.getElementById(`src-${s.sid}`)!.textContent ?? ''
    expect(text).not.toMatch(/undefined|NaN|n\/a/)
  })

  it('expanded fact values use formatFactValue (no raw units)', async () => {
    await mount(<SourceRegister />)
    fireEvent.change(sortSelect(), { target: { value: 'cited' } })
    for (const btn of [...table().querySelectorAll('button[aria-expanded="false"]')].slice(0, 5)) {
      fireEvent.click(btn)
      const strongs = [...table().querySelectorAll('tbody strong')].map((x) => x.textContent ?? '')
      const hits: string[] = []
      for (const t of strongs) {
        if (/ INR crore| INR lakh|percent percent|undefined|NaN|\bn\/a\b/i.test(t)) hits.push(t)
        // A trailing unit word is a leak only if the formatter appended it, not when it is the value's own wording.
        for (const w of ['text', 'date', 'rule', 'condition']) if (t.endsWith(` ${w}`) && !RAW_VALUES.has(t)) hits.push(`[trailing ${w}] ${t}`)
      }
      expect(hits).toEqual([])
    }
  })

  it('empty state shows with filters and survives a sort change', async () => {
    await mount(<SourceRegister />)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzqqxx-no-such-source' } })
    expect(screen.getAllByText(/No sources match/)).toHaveLength(2)
    const status = screen.getAllByRole('status').find((el) => / sources, \d+ facts$/.test(el.textContent ?? ''))
    expect(status?.textContent).toBe(`0 of ${sources.length} sources, 0 facts`)
    expect(screen.getByText('Page 1 of 1')).toBeTruthy()
    fireEvent.change(sortSelect(), { target: { value: 'az' } })
    expect(screen.getAllByText(/No sources match/)).toHaveLength(2)
    expect(screen.queryAllByRole('link', { name: /Open source/ })).toHaveLength(0)
    const nav = screen.getByRole('navigation', { name: 'Register pages' })
    for (const b of within(nav).getAllByRole('button')) expect((b as HTMLButtonElement).disabled).toBe(true)
  })

  it('tier filter + sort: only that tier, still sorted', async () => {
    await mount(<SourceRegister />)
    fireEvent.change(screen.getByLabelText('Trust tier'), { target: { value: 'C' } })
    fireEvent.change(sortSelect(), { target: { value: 'az' } })
    const want = (sources as Src[]).filter((s) => s.trust_tier === 'C').sort(byTitle).slice(0, 25).map((s) => s.title)
    expect(tableTitles()).toEqual(want)
  })
})

describe('Money cost chart', () => {
  beforeEach(() => setAppState('TG'))
  const chart = () => screen.getByRole('heading', { name: 'Cost ranges by phase, on a log scale' }).closest('div')!

  it('has no fixed min-width or horizontal-scroll wrapper', async () => {
    await mount(<Money />)
    const c = chart()
    expect(c.querySelector('.min-w-\\[640px\\]')).toBeNull()
    expect(c.querySelector('.overflow-x-auto')).toBeNull()
    expect(c.innerHTML).not.toContain('min-w-[640px]')
  })

  it('renders every cost row plus "Opposition relevance" reading "not estimated"', async () => {
    await mount(<Money />)
    const items = [...chart().querySelectorAll('ul > li')]
    const names = items.map((li) => li.querySelector('p.font-semibold')?.textContent)
    for (const c of costs) expect(names).toContain(getPhase(c.phase)?.name ?? c.label)
    expect(items).toHaveLength(costs.length + 1)
    const opp = items.find((li) => li.querySelector('p.font-semibold')?.textContent === 'Opposition relevance')!
    expect(opp).toBeTruthy()
    expect(opp.textContent).toContain('not estimated')
    expect(opp.querySelector('[role="img"]')).toBeNull()
    // sits immediately before "win power"
    const iOpp = items.indexOf(opp)
    expect(names[iOpp + 1]).toBe(getPhase('phase:power')?.name)
  })

  it('every bar has an aria-label with a real range (no undefined/NaN)', async () => {
    await mount(<Money />)
    const imgs = [...chart().querySelectorAll('[role="img"]')]
    expect(imgs).toHaveLength(costs.length)
    for (const i of imgs) expect(i.getAttribute('aria-label')).toMatch(/^[^:]+: Rs .+, estimate$/)
    for (const i of imgs) expect(i.getAttribute('aria-label')).not.toMatch(/undefined|NaN/)
  })

  it('renders all seven tick labels in long and short form', async () => {
    await mount(<Money />)
    const text = chart().textContent ?? ''
    for (const t of ['1 lakh', '10 lakh', '1 cr', '10 cr', '100 cr', '1,000 cr', '10,000 cr']) expect(text).toContain(t)
    for (const t of ['1L', '10L', '1cr', '10cr', '100cr', '1,000cr', '10,000cr']) expect(text).toContain(t)
  })

  it('recognition row shows crore (cost:recognition is 2e8-9e8)', async () => {
    await mount(<Money />)
    const rec = costs.find((c) => c.id === 'cost:recognition')!
    expect(rec.min_inr).toBe(2e8)
    expect(rec.max_inr).toBe(9e8)
    const name = getPhase(rec.phase)?.name ?? rec.label
    const li = [...chart().querySelectorAll('ul > li')].find((x) => x.querySelector('p.font-semibold')?.textContent === name)!
    expect(li.textContent).toContain('crore')
    expect(li.textContent).not.toContain('lakh')
  })

  it('section text has no raw units or broken values (TG and AP)', async () => {
    await mount(<Money />)
    for (const st of ['TG', 'AP'] as const) {
      await act(async () => setAppState(st))
      const t = document.getElementById('costs')?.closest('section')?.textContent ?? document.body.textContent ?? ''
      expect(t).not.toMatch(/ INR crore| INR lakh|percent percent|undefined|NaN/)
    }
  })
})

describe('Evidence sentiment headings', () => {
  it('are sentence case without a capitalize class', async () => {
    await mount(<Evidence />)
    const sec = document.getElementById('sentiment')!
    const hs = [...sec.querySelectorAll('h3')]
    expect(hs.length).toBeGreaterThan(0)
    for (const h of hs) {
      expect(h.className).not.toMatch(/\bcapitalize\b/)
      const label = (h.firstChild?.textContent ?? '').trim()
      expect(label.charAt(0), label).toBe(label.charAt(0).toUpperCase())
    }
    const labels = hs.map((h) => (h.firstChild?.textContent ?? '').trim())
    expect(labels).toContain('Cash-for-vote cynicism')
    // only the first letter changes: not Title Case
    expect(labels).not.toContain('Cash-For-Vote Cynicism')
    expect(labels).toContain('Commentary and opinion')
  })

  it('sentiment meta lines never show n/a, undefined or a dangling separator', async () => {
    await mount(<Evidence />)
    const metas = [...document.getElementById('sentiment')!.querySelectorAll('li p.text-xs')]
    expect(metas.length).toBeGreaterThan(0)
    for (const p of metas) {
      const t = p.textContent ?? ''
      expect(t).not.toMatch(/n\/a|undefined|NaN/)
      expect(t).not.toMatch(/^\s*·|·\s*$/)
    }
  })
})

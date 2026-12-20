// @vitest-environment jsdom
// E3: detail dialogs for case cards, lesson cards, sentiment cards, source titles and compliance table rows;
// Expandable full views (source register, compliance cards); Esc closes and focus returns.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CaseStudyCard } from '@/components/CaseStudyCard'
import SourceRegister from '@/components/SourceRegister'
import { TooltipProvider } from '@/components/ui/tooltip'
import { setAppState } from '@/hooks/useAppState'
import { dedupe, filterRequirements } from '@/lib/compliance'
import { cases, facts, formatFactValue, getFact, getSourceOfFact, lessons, requirements, slug, sources, type Source } from '@/lib/data'
import Compliance from '@/sections/Compliance'
import Evidence, { LessonCard } from '@/sections/Evidence'

type Src = Source & { archive_url?: string; link_status?: string }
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

async function mount(ui: React.ReactElement) {
  await act(async () => {
    render(<TooltipProvider>{ui}</TooltipProvider>)
  })
}
const click = async (el: Element) => {
  await act(async () => {
    fireEvent.click(el)
  })
}
/**
 * Esc on the top layer. jsdom has no :focus-visible, so a FactChip that receives the dialog's autofocus opens its
 * popover (also role="dialog"); the first Esc may close only that popover, so repeat once per open layer.
 */
const esc = async (el: Element) => {
  await act(async () => {
    fireEvent.keyDown(el, { key: 'Escape' })
  })
  for (let i = 0; i < 3 && document.querySelector('[role="dialog"]'); i++) {
    await act(async () => {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    })
  }
}
const dialogs = () => [...document.querySelectorAll('[role="dialog"]')] as HTMLElement[]
const lastDialog = () => dialogs().at(-1)!
const titleOf = (d: HTMLElement) => d.querySelector('h2')?.textContent
const noBroken = (el: HTMLElement) => {
  const t = el.textContent ?? ''
  expect(t).not.toMatch(/\bNaN\b/)
  expect(t).not.toMatch(/\bundefined\b/)
  expect(t).not.toMatch(/\bnull\b/)
}
const brokenChips = (el: HTMLElement) => [...el.querySelectorAll('.text-destructive')].filter((b) => /\?$/.test(b.textContent ?? ''))
const tg = () => filterRequirements(dedupe(requirements), { state: 'TG' })

beforeEach(() => {
  setAppState('TG')
  history.replaceState(null, '', '/')
})
afterEach(() => {
  window.matchMedia = origMatchMedia
})

// ---------------------------------------------------------------- cases
describe('Case study card dialog', () => {
  it('every case card title is a dialog button', async () => {
    await mount(<Evidence />)
    const sec = document.getElementById('cases')!
    for (const c of cases) {
      const b = within(sec).getByRole('button', { name: c.label })
      expect(b.getAttribute('aria-haspopup')).toBe('dialog')
    }
  })

  for (const c of cases) {
    it(`${c.id}: dialog shows every field, all lessons and the full timeline`, async () => {
      await mount(<CaseStudyCard study={c} />)
      await click(screen.getByRole('button', { name: c.label }))
      const d = lastDialog()
      expect(titleOf(d)).toBe(c.label)
      const t = d.textContent ?? ''
      expect(t).toContain(`Founded ${c.founded}`)
      expect(t).toContain(c.first_election)
      for (const r of c.results) expect(t).toContain(r)
      expect(t).toContain(c.outcome_text)
      const m = c.time_to_power_months
      expect(t).toContain(m == null ? 'Not reached' : `${m} months (${(m / 12).toFixed(1)} years)`)
      const lessonsH = [...d.querySelectorAll('h4')].find((h) => h.textContent === 'Lessons')!
      expect([...lessonsH.parentElement!.querySelectorAll('li')].map((li) => li.textContent)).toEqual(c.takeaways)
      const timelineH = [...d.querySelectorAll('h4')].find((h) => h.textContent === 'Timeline')!
      const items = [...timelineH.parentElement!.querySelectorAll('ol > li')]
      expect(items).toHaveLength(c.timeline.length)
      c.timeline.forEach((e, i) => {
        expect(items[i].textContent).toContain(String(e.year))
        expect(items[i].textContent).toContain(e.event)
      })
      expect(brokenChips(d)).toEqual([])
      noBroken(d)
    })
  }

  it('Esc closes the case dialog and focus returns to the title button', async () => {
    const c = cases[0]
    await mount(<CaseStudyCard study={c} />)
    const b = screen.getByRole('button', { name: c.label })
    b.focus()
    await click(b)
    expect(dialogs()).toHaveLength(1)
    await esc(lastDialog())
    expect(dialogs()).toHaveLength(0)
    await waitFor(() => expect(document.activeElement).toBe(b))
  })

  it('Timeline button still opens its own dialog (not the full case)', async () => {
    const c = cases[0]
    await mount(<CaseStudyCard study={c} />)
    await click(screen.getByRole('button', { name: 'Timeline' }))
    expect(titleOf(lastDialog())).toBe(`${c.label}: timeline`)
  })

  it('Expandable "Comparable launches" full view shows every case card', async () => {
    await mount(<Evidence />)
    await click(screen.getByRole('button', { name: 'Expand Comparable launches' }))
    const d = lastDialog()
    expect(d.querySelectorAll('article')).toHaveLength(cases.length)
  })
})

// ---------------------------------------------------------------- lessons
describe('Lesson card dialog', () => {
  const sample = [lessons[0], lessons[Math.floor(lessons.length / 2)], lessons.at(-1)!]
  for (const l of sample) {
    it(`${l.id}: dialog has statement, implication, evidence and every fact claim with source`, async () => {
      await mount(<LessonCard lesson={l} />)
      await click(screen.getByRole('button', { name: l.statement }))
      const d = lastDialog()
      expect(titleOf(d)).toBe(l.statement)
      const t = d.textContent ?? ''
      expect(t).toContain(l.theme)
      expect(t).toContain(l.implication)
      expect(t).toContain(l.evidence)
      for (const id of l.fact_ids) {
        const f = getFact(id)!
        expect(t).toContain(f.claim)
        const v = formatFactValue(f)
        if (v) expect(t).toContain(v)
        const s = getSourceOfFact(id)
        if (s) expect(t).toContain(s.title)
      }
      expect(brokenChips(d)).toEqual([])
      noBroken(d)
    })
  }

  it('Esc closes the lesson dialog and focus returns', async () => {
    const l = lessons[0]
    await mount(<LessonCard lesson={l} />)
    const b = screen.getByRole('button', { name: l.statement })
    b.focus()
    await click(b)
    await esc(lastDialog())
    expect(dialogs()).toHaveLength(0)
    await waitFor(() => expect(document.activeElement).toBe(b))
  })

  it('lesson theme full view lists all lessons of the theme (not only the first 6)', async () => {
    await mount(<Evidence />)
    const btn = [...document.querySelectorAll('#lessons button[aria-label^="Expand Lessons: "]')]
    expect(btn.length).toBeGreaterThan(0)
    // Pick the largest theme group.
    const counts = btn.map((b) => {
      const h = b.parentElement!.querySelector('h3 span')!.textContent!
      return Number(/\((\d+)\)/.exec(h)![1])
    })
    const i = counts.indexOf(Math.max(...counts))
    await click(btn[i])
    expect(lastDialog().querySelectorAll('article')).toHaveLength(counts[i])
  })
})

// ---------------------------------------------------------------- sentiment
describe('Sentiment card dialog', () => {
  const sent = facts.filter((f) => f.section === '11-sentiment')

  it('every sentiment item has a dialog button', async () => {
    await mount(<Evidence />)
    const sec = document.getElementById('sentiment')!
    const btns = [...sec.querySelectorAll('li button[title="Open detail"]')]
    expect(btns).toHaveLength(sent.length)
  })

  it('opening a sentiment item shows its text, state, value and source', async () => {
    await mount(<Evidence />)
    const sec = document.getElementById('sentiment')!
    const f = sent[0]
    const text = f.claim.replace(/^\[[^\]]+\]\s*/, '')
    const b = [...sec.querySelectorAll('li button[title="Open detail"]')].find((x) => x.textContent === text)!
    b instanceof HTMLElement && b.focus()
    await click(b)
    const d = lastDialog()
    expect(titleOf(d)).toBe(text)
    const t = d.textContent ?? ''
    expect(t).toContain('A signal, not evidence')
    if (f.state) expect(t).toContain(f.state)
    const v = formatFactValue(f)
    if (v) expect(t).toContain(v)
    const s = getSourceOfFact(f.id)
    if (s) expect(t).toContain(s.title)
    expect(brokenChips(d)).toEqual([])
    noBroken(d)
    await esc(d)
    expect(dialogs()).toHaveLength(0)
    await waitFor(() => expect(document.activeElement).toBe(b))
  })
})

// ---------------------------------------------------------------- sources
const citing = (sid: string) => facts.filter((f) => f.sid === sid)
const tableEl = () => document.getElementById('sources-table')!
const search = async (q: string) => {
  await act(async () => {
    fireEvent.change(screen.getByPlaceholderText(/Search title, publisher/), { target: { value: q } })
  })
}

describe('Source detail dialog', () => {
  it('source facts[] agree with facts.json sid (recomputed)', () => {
    for (const s of sources) expect([...s.facts].sort()).toEqual(citing(s.sid).map((f) => f.id).sort())
  })

  const withArchive = [...(sources as Src[])].filter((s) => s.archive_url).sort((a, b) => b.facts.length - a.facts.length)[0]
  const blocked = (sources as Src[]).find((s) => s.link_status === 'blocked')
  const plain = (sources as Src[]).find((s) => !s.archive_url)
  const picks = [withArchive, blocked, plain].filter((s): s is Src => !!s)

  for (const s of picks) {
    it(`${s.sid}: title opens a dialog listing every citing fact, link status and links`, async () => {
      await mount(<SourceRegister />)
      await search(s.sid)
      const b = within(tableEl()).getByRole('button', { name: s.title })
      expect(b.getAttribute('aria-haspopup')).toBe('dialog')
      b.focus()
      await click(b)
      const d = lastDialog()
      expect(titleOf(d)).toBe(s.title)
      const t = d.textContent ?? ''
      const fs = citing(s.sid)
      expect(t).toContain(`Facts citing this source (${fs.length})`)
      const h = [...d.querySelectorAll('h4')].find((x) => /^Facts citing/.test(x.textContent ?? ''))!
      expect(h.parentElement!.querySelectorAll('li')).toHaveLength(fs.length)
      for (const f of fs) expect(t).toContain(f.claim)
      expect(t).toContain(s.link_status ?? 'not checked')
      const links = [...d.querySelectorAll('a')]
      expect(links.some((a) => a.getAttribute('href') === s.url && /Open source/.test(a.textContent ?? ''))).toBe(true)
      if (s.archive_url) expect(links.some((a) => a.getAttribute('href') === s.archive_url && /Archived copy/.test(a.textContent ?? ''))).toBe(true)
      else expect(t).not.toContain('Archived copy')
      if (s.link_status === 'blocked') expect(t).toContain('site blocks automated checks')
      expect(brokenChips(d)).toEqual([])
      noBroken(d)
      await esc(d)
      expect(dialogs()).toHaveLength(0)
      await waitFor(() => expect(document.activeElement).toBe(b))
    })
  }

  it('mobile list titles open the same dialog', async () => {
    await mount(<SourceRegister />)
    const s = sources[0]
    await search(s.sid)
    const mobile = document.querySelector('#sources ul.md\\:hidden') as HTMLElement
    await click(within(mobile).getByRole('button', { name: s.title }))
    expect(titleOf(lastDialog())).toBe(s.title)
  })
})

describe('Source register full view', () => {
  it('shows every filtered row (not one page) and the extra columns', async () => {
    await mount(<SourceRegister />)
    expect(tableEl().querySelectorAll('tbody tr').length).toBeLessThanOrEqual(25 * 2) // inline page (+ expanded fact rows)
    await click(screen.getByRole('button', { name: 'Expand Source register' }))
    const d = lastDialog()
    const heads = [...d.querySelectorAll('thead th')].map((th) => th.textContent)
    expect(heads).toEqual(['Source', 'Publisher', 'Type', 'Trust', 'Link status', 'Archive', 'Facts'])
    const rows = [...d.querySelectorAll('tbody tr')]
    expect(rows).toHaveLength(sources.length)
    expect(sources.length).toBeGreaterThan(25)
    // Fact counts match the recomputation, archive column matches archive_url.
    const bySid = new Map((sources as Src[]).map((s) => [s.title, s]))
    for (const tr of rows.slice(0, 40)) {
      const cells = tr.querySelectorAll('td')
      const s = bySid.get(cells[0].querySelector('button')!.textContent!)!
      expect(cells[6].textContent).toBe(String(citing(s.sid).length))
      expect(cells[4].textContent).toBe(s.link_status ?? 'not checked')
      expect(cells[5].textContent!.trim()).toBe(s.archive_url ? 'Archived' : 'none')
    }
    noBroken(d)
  })

  it('full view honours the active filter', async () => {
    await mount(<SourceRegister />)
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Trust tier'), { target: { value: 'C' } })
    })
    await click(screen.getByRole('button', { name: 'Expand Source register' }))
    expect(lastDialog().querySelectorAll('tbody tr')).toHaveLength(sources.filter((s) => s.trust_tier === 'C').length)
  })

  it('no match: full view shows the empty row', async () => {
    await mount(<SourceRegister />)
    await search('zzzz-no-such-source-qqq')
    await click(screen.getByRole('button', { name: 'Expand Source register' }))
    expect(lastDialog().textContent).toContain('No sources match.')
  })

  it('a title in the full view opens the source dialog on top', async () => {
    await mount(<SourceRegister />)
    await click(screen.getByRole('button', { name: 'Expand Source register' }))
    const s = sources[0]
    await click(within(lastDialog()).getAllByRole('button', { name: s.title })[0])
    expect(titleOf(lastDialog())).toBe(s.title)
  })
})

// ---------------------------------------------------------------- compliance
async function renderCompliance() {
  await mount(<Compliance />)
}
async function toTable() {
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Table' }))
  await waitFor(() => expect(screen.getByRole('tab', { name: 'Table' }).getAttribute('aria-selected')).toBe('true'))
}
const tableRowButtons = () => [...document.querySelectorAll('#compliance table tbody button[title="Open full details"]')] as HTMLButtonElement[]

describe('Compliance table row dialog', () => {
  it('every row name is a dialog button', async () => {
    await renderCompliance()
    await toTable()
    expect(tableRowButtons()).toHaveLength(tg().length)
  })

  it('row opens ComplianceCard inDialog: no duplicate req- id, details open, "Hide details"', async () => {
    await renderCompliance()
    await toTable()
    const r = tg()[0]
    const b = tableRowButtons().find((x) => x.textContent!.includes(r.name))!
    b.focus()
    await click(b)
    const d = lastDialog()
    const art = d.querySelector('article')!
    expect(art).toBeTruthy()
    expect(art.id).toBe('')
    expect(document.querySelectorAll(`[id="${slug(r.id)}"]`).length).toBeLessThanOrEqual(1)
    const toggle = within(art).getByRole('button', { name: /Hide details/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(d.textContent).toContain(r.name)
    noBroken(d)
    // Toggle collapses back to "Details".
    await click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(toggle.textContent).toMatch(/^Details/)
    await esc(lastDialog())
    expect(dialogs()).toHaveLength(0)
    await waitFor(() => expect(document.activeElement).toBe(b))
  })

  it('no req- id is duplicated anywhere after opening every 5th row', async () => {
    await renderCompliance()
    await toTable()
    const btns = tableRowButtons()
    for (let i = 0; i < btns.length; i += 5) {
      await click(btns[i])
      const ids = [...document.querySelectorAll('[id^="req-"]')].map((e) => e.id)
      expect(ids.length).toBe(new Set(ids).size)
      await esc(lastDialog())
    }
  })

  it('Expandable "Compliance table" full view lists every row', async () => {
    await renderCompliance()
    await toTable()
    await click(screen.getByRole('button', { name: 'Expand Compliance table' }))
    expect(lastDialog().querySelectorAll('tbody tr')).toHaveLength(tg().length)
  })
})

describe('Compliance cards full view', () => {
  it('mobile: inline view is capped at 9 cards, full view shows them all', async () => {
    setWidth(false)
    await renderCompliance()
    const items = tg()
    expect(items.length).toBeGreaterThan(9)
    expect(document.querySelectorAll('#compliance article[id^="req-"]')).toHaveLength(9)
    await click(screen.getByRole('button', { name: 'Expand Compliance requirements' }))
    const d = lastDialog()
    expect(d.querySelectorAll('article')).toHaveLength(items.length)
    expect(d.textContent).toContain(`${items.length} requirements`)
  })

  it('full view does not duplicate req- ids already on the page', async () => {
    await renderCompliance()
    await click(screen.getByRole('button', { name: 'Expand Compliance requirements' }))
    const ids = [...document.querySelectorAll('[id^="req-"]')].map((e) => e.id)
    expect(ids.length).toBe(new Set(ids).size)
  })

  it('Esc closes the full view and focus returns to the expand button', async () => {
    await renderCompliance()
    const b = screen.getByRole('button', { name: 'Expand Compliance requirements' })
    b.focus()
    await click(b)
    await esc(lastDialog())
    expect(dialogs()).toHaveLength(0)
    await waitFor(() => expect(document.activeElement).toBe(b))
  })
})

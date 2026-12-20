// @vitest-environment jsdom
// E2 "every item opens a detailed report": Expandable corner buttons (full-screen dialog) and DetailDialog openers
// (StatTile, phase rungs, thresholds / Para 6A routes, MCC, local bodies, phase targets, what-changed, three numbers,
// claims, budget lines). Sweeps the whole rendered App, so new openers are covered automatically.
// Sync act only: a dialog whose first tabbable is a FactChip can keep re-rendering (see organisation.test.tsx).
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@/App'
import { useState } from 'react'
import { DetailDialog, GoLink } from '@/components/DetailDialog'
import { PhaseLadder, phaseDetail } from '@/components/PhaseLadder'
import budgetJson from '@/data/budget.json'
import { setAppState } from '@/hooks/useAppState'
import { expandIds, getFact, growthPhases, requirements, requirementsByPhase, requirementsForGrowthPhase, slug, STATE_NAME } from '@/lib/data'

const setWidth = (wide: boolean) => {
  window.matchMedia = (query: string) =>
    ({
      matches: /min-width/.test(query) ? wide : false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList
}
async function renderApp(hash = '') {
  history.replaceState(null, '', `/${hash}`)
  await act(async () => {
    render(<App />)
  })
}
const run = (fn: () => void) => act(() => fn())
const tick = (ms = 0) => act(() => new Promise<void>((r) => setTimeout(r, ms)))
const name = (el: Element) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim()
const dialogs = () => [...document.querySelectorAll<HTMLElement>('[data-slot="dialog-content"]')]
const topDialog = () => dialogs().at(-1) ?? null
const title = (d: HTMLElement) => d.querySelector('[data-slot="dialog-title"]')?.textContent ?? ''

/** ids that occur more than once in the whole document. */
function duplicateIds() {
  const seen = new Map<string, number>()
  for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) ?? 0) + 1)
  return [...seen].filter(([, n]) => n > 1).map(([id, n]) => `${id} x${n}`)
}
function brokenChips(root: ParentNode) {
  return [...root.querySelectorAll('[class*="text-destructive"]')].map((e) => e.textContent ?? '').filter((t) => t.trim().endsWith('?'))
}
/** The Evidence list of a DetailDialog (claims with one chip each). */
function evidence(d: HTMLElement) {
  const sec = [...d.querySelectorAll('section')].find((s) => s.querySelector('h4')?.textContent === 'Evidence')
  return sec ? [...sec.querySelectorAll(':scope > ul > li')] : null
}
/** Number of ids a FactChip covers: "WS1-010" -> 1, "WS1-010 +2" -> 3. */
const chipCount = (chip: Element) => {
  const m = /\+(\d+)$/.exec(chip.textContent?.trim() ?? '')
  return m ? 1 + Number(m[1]) : 1
}
async function open(btn: HTMLElement) {
  const before = dialogs().length
  run(() => {
    btn.focus()
    fireEvent.click(btn)
  })
  await waitFor(() => expect(dialogs().length).toBe(before + 1))
  return topDialog()!
}
/** open() that reports instead of throwing, for sweeps. */
async function tryOpen(btn: HTMLElement, problems: string[]) {
  try {
    return await open(btn)
  } catch {
    problems.push(`${name(btn)}: no dialog opened`)
    run(() => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' }))
    return null
  }
}
/** Esc until the dialog closes (max 2 presses); returns presses used, or 0 if still open. */
async function escPresses(d: HTMLElement) {
  const before = dialogs().length
  for (let i = 1; i <= 2; i++) {
    run(() => fireEvent.keyDown(document.activeElement ?? d, { key: 'Escape' }))
    await tick(20)
    if (dialogs().length < before) return i
  }
  return 0
}
/** close() that reports instead of throwing, for sweeps. */
async function tryClose(d: HTMLElement, label: string, problems: string[]) {
  try {
    await close(d)
  } catch {
    problems.push(`${label}: Esc did not close the dialog (active element: ${document.activeElement?.tagName} ${name(document.activeElement!).slice(0, 40)})`)
    run(() => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' }))
    await tick(50)
  }
}
async function close(d: HTMLElement) {
  const before = dialogs().length
  run(() => fireEvent.keyDown(d, { key: 'Escape' }))
  await waitFor(() => expect(dialogs().length).toBe(before - 1))
}
const expandButtons = (root: ParentNode = document) =>
  [...root.querySelectorAll<HTMLButtonElement>('button[aria-label^="Expand "]')].filter((b) => !b.closest('[data-slot="dialog-content"]') && !b.closest('[role="tree"]'))
/** Openers of a detail dialog: aria-haspopup=dialog buttons, minus FactChips (popovers) and team tiles (sheets). */
const detailOpeners = (root: ParentNode = document) =>
  [...root.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="dialog"]')].filter(
    (b) => !b.closest('[data-slot="dialog-content"], header, nav') && !/^(Source for:|Expand )/.test(name(b)) && !/^Open .* team:/.test(name(b)),
  )

beforeEach(() => {
  setWidth(true)
  setAppState('TG')
})
afterEach(() => {
  history.replaceState(null, '', '/')
  setAppState('TG')
  vi.restoreAllMocks()
})

// =====================================================================
describe('Expandable', () => {
  it('the page starts with no duplicate ids', async () => {
    await renderApp()
    expect(duplicateIds()).toEqual([])
  })

  it('every corner button: "Expand <title>", opens a dialog titled <title> with content; no duplicate ids while open; Esc closes and focus returns', async () => {
    await renderApp()
    const btns = expandButtons()
    expect(btns.length).toBeGreaterThan(10)
    const problems: string[] = []
    for (const b of btns) {
      const t = name(b).replace(/^Expand /, '')
      expect(b.getAttribute('title')).toBe('Full screen')
      const d = await open(b)
      if (title(d) !== t) problems.push(`title "${title(d)}" != "${t}"`)
      if (!(d.textContent ?? '').replace(t, '').trim()) problems.push(`${t}: empty`)
      const dups = duplicateIds()
      if (dups.length) problems.push(`${t}: duplicate ids ${dups.slice(0, 5).join(', ')}${dups.length > 5 ? ` (+${dups.length - 5})` : ''}`)
      const broken = brokenChips(d)
      if (broken.length) problems.push(`${t}: broken chips ${broken.join(', ')}`)
      if (/\b(NaN|undefined|Infinity)\b/.test(d.textContent ?? '')) problems.push(`${t}: NaN/undefined in text`)
      await close(d)
      if (document.activeElement !== b) problems.push(`${t}: focus not returned to the expand button`)
    }
    expect(problems).toEqual([])
  }, 120000)

  it('Organisation hierarchy full view: no duplicate ids (treeitem ids stay unique)', async () => {
    await renderApp()
    const org = document.getElementById('organisation')!
    run(() => fireEvent.mouseDown([...org.querySelectorAll('[role="tab"]')].find((t) => t.textContent === 'Hierarchy')!, { button: 0 }))
    const b = expandButtons(org).find((x) => name(x) === 'Expand Organisation hierarchy')!
    expect(b).toBeTruthy()
    const d = await open(b)
    expect(d.querySelector('[role="tree"]')).not.toBeNull()
    expect(duplicateIds()).toEqual([])
    // the inline tree keeps the #role-… ids for deep links; the full copy does not repeat them
    expect(d.querySelectorAll('[role="treeitem"][id^="role-"]')).toHaveLength(0)
    await close(d)
  })

  it('full mode: budget bar labels are unabbreviated ("Where the money goes")', async () => {
    await renderApp()
    const b = expandButtons().find((x) => name(x) === 'Expand Where the money goes')
    expect(b).toBeTruthy()
    const inlineSpans = [...b!.parentElement!.querySelectorAll('[role="group"] button span')].map((s) => s.textContent ?? '')
    const d = await open(b!)
    const fullSpans = [...d.querySelectorAll('[role="group"] button span')].map((s) => s.textContent ?? '')
    expect(fullSpans.length).toBe(inlineSpans.length)
    const labels = (budgetJson as { lines: { label: string }[] }).lines.map((l) => l.label)
    for (const s of fullSpans) expect(labels.some((l) => s.startsWith(`${l} `)), s).toBe(true)
    // inline uses the first two words, so at least one long label differs
    const long = labels.filter((l) => l.split(' ').length > 2)
    if (long.length && inlineSpans.length) expect(inlineSpans.some((s) => !labels.some((l) => s.startsWith(`${l} `)))).toBe(true)
    await close(d)
  })

  it('full mode: Compliance requirements shows every filtered requirement, not just the first page', async () => {
    await renderApp()
    const b = expandButtons().find((x) => name(x) === 'Expand Compliance requirements')
    if (!b) return // view not mounted in the default tab
    const d = await open(b)
    const n = Number(/^(\d+) requirements/.exec(d.querySelector('[data-slot="dialog-description"]')?.textContent ?? '')?.[1])
    expect(n).toBeGreaterThan(0)
    expect(d.querySelectorAll('article')).toHaveLength(n)
    await close(d)
  })

  it('placement "above" and "inside" both render the corner button inside the wrapper', async () => {
    await renderApp()
    for (const b of expandButtons()) expect(b.parentElement!.className).toContain('group/exp')
  })
})

// =====================================================================
describe('DetailDialog openers', () => {
  it('every opener opens a dialog with a title (= its "Details: <title>" name), resolving fact chips and a consistent Evidence list; Esc returns focus', async () => {
    await renderApp()
    const openers = detailOpeners()
    expect(openers.length).toBeGreaterThan(30)
    const problems: string[] = []
    const eyebrows = new Set<string>()
    for (const b of openers) {
      const n = name(b)
      const d = await tryOpen(b, problems)
      if (!d) continue
      const t = title(d)
      if (!t.trim()) problems.push(`${n}: no title`)
      if (/^Details: /.test(n) && t !== n.replace(/^Details: /, '')) problems.push(`${n}: title "${t}"`)
      const eyebrow = d.querySelector('[data-slot="dialog-header"] p')?.textContent ?? ''
      eyebrows.add(eyebrow.replace(/^Phase \d+$/, 'Phase'))
      const broken = brokenChips(d)
      if (broken.length) problems.push(`${n}: broken chips ${broken.join(', ')}`)
      const ev = evidence(d)
      if (ev) {
        if (!ev.length) problems.push(`${n}: empty Evidence`)
        for (const li of ev) if (!li.querySelector('button[aria-label^="Source for:"]')) problems.push(`${n}: evidence item without a chip`)
      }
      // StatTile: Evidence lists every id of the tile's own chip
      if (eyebrow === 'Detail') {
        const chip = b.parentElement!.querySelector('button[aria-label^="Source for:"]')
        if (chip && ev?.length !== chipCount(chip)) problems.push(`${n}: evidence ${ev?.length} vs chip ${chipCount(chip)}`)
        if (!ev) problems.push(`${n}: StatTile without Evidence`)
      }
      if (/\b(NaN|undefined|Infinity)\b/.test(d.textContent ?? '')) problems.push(`${n}: NaN/undefined`)
      if (duplicateIds().length) problems.push(`${n}: duplicate ids ${duplicateIds().slice(0, 3).join(', ')}`)
      // Lesson / sentiment dialogs autofocus a Tier tooltip badge, so the first Esc only closes the tooltip
      // (pinned separately in the BUG test below); here up to two presses are accepted.
      const presses = await escPresses(d)
      if (!presses) {
        problems.push(`${n}: Esc did not close the dialog`)
        continue
      }
      // focus return after the two-press path is covered by the BUG test
      if (presses === 1 && document.activeElement !== b) problems.push(`${n}: focus not returned`)
    }
    expect(problems).toEqual([])
    // every kind named in the brief is reachable
    for (const k of ['Detail', 'Phase', 'Threshold', 'Model Code of Conduct', 'Local body', 'What changed', 'Three numbers']) expect([...eyebrows], k).toContain(k)
    expect([...eyebrows].some((e) => e === 'Allegation' || e === 'Press report')).toBe(true)
  }, 240000)

  it('kinds with facts behind them always list Evidence (three numbers, MCC, what changed, claims, thresholds, local bodies)', async () => {
    await renderApp()
    const need = new Set(['Three numbers', 'Model Code of Conduct', 'What changed', 'Allegation', 'Press report', 'Threshold', 'Local body', 'Detail'])
    const missing: string[] = []
    for (const b of detailOpeners()) {
      const d = await tryOpen(b, missing)
      if (!d) continue
      const eyebrow = d.querySelector('[data-slot="dialog-header"] p')?.textContent ?? ''
      if (need.has(eyebrow) && !evidence(d)?.length) missing.push(`${eyebrow}: ${title(d)}`)
      if (!(await escPresses(d))) missing.push(`${name(b)}: did not close`)
    }
    expect(missing).toEqual([])
  }, 240000)

  it('BUG: a lesson detail dialog closes with a single Esc and returns focus to its opener', async () => {
    await renderApp()
    const b = [...document.querySelectorAll<HTMLButtonElement>('button[title="Open lesson detail"]')][0]
    expect(b).toBeTruthy()
    const d = await open(b)
    // Observed: autofocus lands on the compact TrustBadge ("Tier A/B/C", a focusable tooltip trigger), the tooltip
    // opens on focus and swallows the first Esc; the dialog needs a second press.
    expect(await escPresses(d)).toBe(1)
    expect(document.activeElement).toBe(b)
  })

  it('Para 6A routes and the common symbol open threshold dialogs with values for both states', async () => {
    await renderApp()
    const routes = document.querySelector('[aria-label="Para 6A routes"]')!
    const openers = detailOpeners(routes)
    expect(openers.length).toBeGreaterThan(0)
    for (const b of openers) {
      const d = await open(b)
      const txt = d.textContent ?? ''
      expect(txt).toContain('Telangana:')
      expect(txt).toContain('Andhra Pradesh:')
      await close(d)
    }
  })

  it('local-body dialogs show seats for both states and the party-symbol rule', async () => {
    await renderApp()
    const openers = detailOpeners(document.getElementById('seats') ?? document).filter((b) => b.closest('li'))
    let seen = 0
    for (const b of openers) {
      const d = await open(b)
      if (d.querySelector('[data-slot="dialog-header"] p')?.textContent === 'Local body') {
        seen++
        expect(d.textContent).toContain('Telangana:')
        expect(d.textContent).toContain('Andhra Pradesh:')
        expect(d.textContent).toMatch(/(Not c|C)ontested on party symbols\./)
      }
      await close(d)
    }
    expect(seen).toBeGreaterThan(0)
  })
})

// =====================================================================
describe('phase dialog', () => {
  it.each(['TG', 'AP'] as const)('phaseDetail (%s): eyebrow, goal, TG and AP seats (selected state first), requirement links', (state) => {
    for (const p of growthPhases) {
      const det = phaseDetail(p, state)
      expect(det.title).toBe(p.name)
      expect(det.eyebrow).toBe(`Phase ${p.order}`)
      const { container, unmount } = render(<DetailDialog open onOpenChange={() => {}} {...det} />)
      const d = document.querySelector<HTMLElement>('[data-slot="dialog-content"]')!
      const seats = [...d.querySelectorAll('section')].find((s) => s.querySelector('h4')?.textContent === 'Seats needed')!
      const lis = [...seats.querySelectorAll('li')].map((li) => li.textContent ?? '')
      const other = state === 'TG' ? 'AP' : 'TG'
      expect(lis[0].startsWith(`${STATE_NAME[state]}:`)).toBe(true)
      expect(lis[1].startsWith(`${STATE_NAME[other]}:`)).toBe(true)
      for (const [i, s] of [state, other].entries()) {
        const n = p.seats_needed?.[s]
        expect(lis[i]).toContain(n != null ? `${n} MLAs` : 'no seat target')
      }
      const reqs = requirementsForGrowthPhase(p.id)
      const links = [...d.querySelectorAll<HTMLAnchorElement>('a[href^="#req-"]')].map((a) => a.getAttribute('href'))
      expect(links).toEqual(reqs.map((r) => `#${slug(r.id)}`))
      if (!reqs.length) expect(d.textContent).toContain('None filed in this phase.')
      expect(brokenChips(d)).toEqual([])
      expect(evidence(d)?.length ?? 0).toBe(expandIds(p.fact_ids).filter((id) => getFact(id)).length)
      expect(expandIds(p.fact_ids).every((id) => getFact(id))).toBe(true)
      expect(d.textContent).not.toMatch(/\b(NaN|undefined)\b/)
      unmount()
      void container
    }
  })

  it('PhaseLadder rung "Details" opens the phase dialog without changing the selected rung', () => {
    const onSelect = vi.fn()
    const p = growthPhases[2]
    const { container } = render(<PhaseLadder phases={growthPhases} state="TG" selected={growthPhases[0].id} onSelect={onSelect} />)
    const btn = [...container.querySelectorAll('button')].find((b) => b.textContent === `Details: ${p.name}`)!
    expect(btn).toBeTruthy()
    run(() => fireEvent.click(btn))
    const d = topDialog()!
    expect(title(d)).toBe(p.name)
    expect(onSelect).not.toHaveBeenCalled()
  })

  // Independent copy of the intended growth -> compliance phase map.
  const MAP: Record<string, string[]> = {
    'phase:register': ['phase:c-formation'],
    'phase:symbol': ['phase:c-annual', 'phase:c-election', 'phase:c-polling', 'phase:c-local'],
    'phase:recognition': ['phase:c-annual', 'phase:c-election', 'phase:c-polling'],
    'phase:opposition': ['phase:c-annual'],
    'phase:power': ['phase:c-annual', 'phase:c-election', 'phase:c-polling'],
  }

  it('regression: every growth-phase dialog links requirement cards (growth ids are mapped to compliance phases)', () => {
    expect(growthPhases.map((p) => p.id).sort()).toEqual(Object.keys(MAP).sort())
    for (const p of growthPhases) {
      expect(requirementsForGrowthPhase(p.id).length, p.id).toBeGreaterThan(0)
      // the dialog itself carries the links (not "None filed in this phase.")
      render(<DetailDialog open onOpenChange={() => {}} {...phaseDetail(p, 'TG')} />)
      const d = dialogs().at(-1)!
      expect(d.querySelectorAll('a[href^="#req-"]').length, p.id).toBe(requirementsForGrowthPhase(p.id).length)
      expect(d.textContent).not.toContain('None filed in this phase.')
      expect(d.textContent).toContain(`Requirements in this phase (${requirementsForGrowthPhase(p.id).length})`)
    }
  })

  it('requirementsForGrowthPhase: no duplicates, only requirements from the mapped compliance phases, and all of them', () => {
    for (const [gid, phases] of Object.entries(MAP)) {
      const got = requirementsForGrowthPhase(gid)
      const ids = got.map((r) => r.id)
      expect(new Set(ids).size, gid).toBe(ids.length)
      for (const r of got) expect(phases, `${gid} ${r.id}`).toContain(r.phase)
      const want = [...new Set(requirements.filter((r) => phases.includes(r.phase)).map((r) => r.id))].sort()
      expect([...ids].sort(), gid).toEqual(want)
      // the union of its compliance phases' strict partitions
      expect([...ids].sort()).toEqual([...new Set(phases.flatMap((ph) => requirementsByPhase(ph).map((r) => r.id)))].sort())
    }
  })

  it('requirementsForGrowthPhase: compliance or unknown ids give an empty list; requirementsByPhase stays a strict partition', () => {
    expect(requirementsForGrowthPhase('phase:c-annual')).toEqual([])
    expect(requirementsForGrowthPhase('phase:nope')).toEqual([])
    expect(requirementsForGrowthPhase('')).toEqual([])
    for (const p of growthPhases) expect(requirementsByPhase(p.id)).toEqual([])
    const all = ['phase:c-formation', 'phase:c-annual', 'phase:c-election', 'phase:c-polling', 'phase:c-local'].flatMap((ph) => requirementsByPhase(ph).map((r) => r.id))
    expect(new Set(all).size).toBe(all.length)
    expect(all.length).toBe(new Set(requirements.map((r) => r.id)).size)
  })

  it('GoLink closes the dialog, sets the hash, scrolls to and focuses the target card', async () => {
    await renderApp()
    const card = document.querySelector<HTMLElement>('article[id^="req-"]')!
    expect(card).toBeTruthy()
    const href = `#${card.id}`
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    function Host() {
      const [o, setO] = useState(true)
      return <DetailDialog open={o} onOpenChange={setO} title="Jump test" sections={[{ heading: 'Go', body: (close) => <GoLink href={href} close={close}>to card</GoLink> }]} />
    }
    run(() => {
      render(<Host />)
    })
    const d = dialogs().find((x) => title(x) === 'Jump test')!
    run(() => fireEvent.click(d.querySelector<HTMLAnchorElement>(`a[href="${href}"]`)!))
    await waitFor(() => expect(dialogs().find((x) => title(x) === 'Jump test')).toBeUndefined())
    await tick(150)
    expect(location.hash).toBe(href)
    expect(scroll.mock.contexts).toContain(card)
    await waitFor(() => expect(document.activeElement).toBe(card))
  })

  it('Seats "Recommended target per phase" items open the same phase dialog for the selected state', async () => {
    setAppState('AP')
    await renderApp()
    const seats = document.getElementById('seats') ?? document.body
    const opener = detailOpeners(seats).find((b) => name(b) === `Details: ${growthPhases[0].name}`)
    expect(opener).toBeTruthy()
    const d = await open(opener!)
    expect(d.querySelector('[data-slot="dialog-header"] p')?.textContent).toBe(`Phase ${growthPhases[0].order}`)
    const first = [...d.querySelectorAll('section li')][0]?.textContent ?? ''
    expect(first.startsWith('Andhra Pradesh:')).toBe(true)
    await close(d)
  })
})

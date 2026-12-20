// @vitest-environment jsdom
// Organisation rework (design-teams-spec.md): Teams view, team sheet, AIShareMeter, Hierarchy outline, RolePanel.
// Expected figures are recomputed here straight from src/data/*.json (per TG / AP state), not through the
// lib/data summarisers. Selector queries are used instead of *ByRole on the whole section: role queries over
// this DOM are slow enough to hit the 30s test timeout.
import { act, fireEvent, render, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AIShareMeter } from '@/components/AIShareMeter'
import { RolePanel } from '@/components/RolePanel'
import rolesJson from '@/data/roles.json'
import teamsJson from '@/data/teams.json'
import { setAppState } from '@/hooks/useAppState'
import { formatINRRange, formatMoney, getFact, parseCount, slug, type Role } from '@/lib/data'
import Organisation from '@/sections/Organisation'

// ---------- independent expectations ----------
type Stage = 'lean' | 'launch' | 'election'
type State = 'TG' | 'AP'
type Kind = 'paid' | 'volunteer' | 'office-bearer' | 'outsourced'
type RawTeam = { id: string; label: string; fact_ids: string[]; role_ids: string[] }
const ROLES = rolesJson as unknown as Role[]
const TEAMS_RAW = teamsJson as unknown as RawTeam[]
const STAGES: [Stage, string][] = [['lean', 'Lean'], ['launch', 'Launch'], ['election', 'Election']]
const STATES: [State, string][] = [['TG', 'Telangana'], ['AP', 'Andhra Pradesh']]
const STATE_NAME: Record<State, string> = { TG: 'Telangana', AP: 'Andhra Pradesh' }
const KIND_LABEL: Record<Kind, string> = { paid: 'Paid', volunteer: 'Volunteer (unpaid)', 'office-bearer': 'Party office-bearer (unpaid)', outsourced: 'Outsourced' }
const ORDER = ['front-end', 'back-end', 'technical', 'marketing', 'sales-growth', 'analysis', 'legal', 'finance']
const TEAMS = ORDER.map((s) => TEAMS_RAW.find((t) => t.id === `team:${s}`)!)
const short = (label: string) => label.split(' - ')[0]
const byId = new Map(ROLES.map((r) => [r.id, r]))
const kind = (r: Role) => ((r as { cost_kind?: Kind }).cost_kind ?? 'paid') as Kind
const isPaid = (r: Role) => kind(r) === 'paid' || kind(r) === 'outsourced'

/** Leading "a" or "a-b" of a headcount string; trailing text such as " (part-time ...)" is ignored. */
function parseHc(v: string | null | undefined): [number, number] | null {
  const m = /^\s*(\d+)\s*(?:-\s*(\d+))?/.exec(v ?? '')
  return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null
}
/** Raw headcount for a stage in a state: per-state table wins, else the fixed table. */
function rawHc(r: Role, stage: Stage, state: State): string | null {
  const bs = (r as { headcount_by_state?: Record<State, Record<Stage, string>> | null }).headcount_by_state
  if (bs && bs[state]) return bs[state][stage] || null
  const h = r.headcount
  return h && !('raw' in h) ? h[stage] || null : null
}
const hcOf = (r: Role, stage: Stage, state: State) => parseHc(rawHc(r, stage, state))
const g = (n: number) => n.toLocaleString('en-IN')
const fmt = ([a, b]: [number, number]) => (a === b ? g(a) : `${g(a)}\u2013${g(b)}`)
const add = (a: [number, number] | null, b: [number, number]): [number, number] => (a ? [a[0] + b[0], a[1] + b[1]] : b)
const depth = (r: Role) => {
  let d = 1
  for (let x = r; x.reports_to; x = byId.get(x.reports_to)!) d++
  return d
}
const ancestors = (id: string) => {
  const out: string[] = []
  for (let x = byId.get(id)!; x.reports_to; x = byId.get(x.reports_to)!) out.push(x.reports_to)
  return out
}
const childCount = (id: string) => ROLES.filter((r) => r.reports_to === id).length
const teamRoles = (teamId: string) =>
  ROLES.filter((r) => r.team === teamId).sort((a, b) => depth(a) - depth(b) || a.name.localeCompare(b.name))

function expected(list: Role[], stage: Stage, state: State) {
  let hc: [number, number] | null = null
  let pay: [number, number] | null = null
  let costed = 0
  let paid = 0
  let withHc = 0
  const groups = new Set<string>()
  const byKind: Record<Kind, [number, number] | null> = { paid: null, volunteer: null, 'office-bearer': null, outsourced: null }
  for (const r of list) {
    const h = hcOf(r, stage, state)
    if (h) {
      hc = add(hc, h)
      byKind[kind(r)] = add(byKind[kind(r)], h)
      withHc++
    }
    if (!isPaid(r)) continue
    paid++
    const c = r.monthly_cost_inr && !('raw' in r.monthly_cost_inr) ? r.monthly_cost_inr[stage] : null
    if (c) {
      // one team figure copied onto several roles (shared_cost_group) is counted once per sum
      const grp = (r as { shared_cost_group?: string | null }).shared_cost_group
      if (!grp || !groups.has(grp)) pay = add(pay, [c.min, c.max])
      if (grp) groups.add(grp)
      costed++
    }
  }
  return { hc, pay, costed, paid, withHc, n: list.length, byKind }
}
type Exp = ReturnType<typeof expected>
const hcText = (e: Exp) => (e.hc ? fmt(e.hc) : 'Headcount not set')
/** Payroll cell / line: "No paid roles", "Not sourced", or amount + "paid roles only" (+ "; n of m paid roles costed"). */
function expectPayroll(text: string, e: Exp) {
  if (e.paid === 0) {
    expect(text).toContain('No paid roles')
    return
  }
  if (!e.pay || e.pay[1] <= 0) {
    expect(text).toContain('Not sourced')
    return
  }
  expect(text).toContain(formatINRRange(e.pay[0], e.pay[1]))
  expect(text).toContain('paid roles only')
  if (e.costed < e.paid) expect(text).toContain(`${e.costed} of ${e.paid} paid roles costed`)
  else expect(text).not.toMatch(/roles costed/)
  expect(text).not.toContain('Not sourced')
}
const pct = (n: number) => String(Number(n.toFixed(1)))
const aiRange = (r: Role) => `${pct(r.ai!.share_min)}-${pct(r.ai!.share_max)}%`

// ---------- harness ----------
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

async function renderOrg(hash = '') {
  history.replaceState(null, '', `/${hash}`)
  await act(async () => {
    render(<Organisation />)
  })
  return sec()
}
const sec = () => document.getElementById('organisation')!
/** First element under scope matching selector whose aria-label or trimmed text equals name. */
function byName<T extends HTMLElement = HTMLElement>(scope: ParentNode, selector: string, name: string | RegExp): T {
  const hits = [...scope.querySelectorAll<T>(selector)].filter((e) => {
    const n = (e.getAttribute('aria-label') ?? e.textContent ?? '').trim()
    return typeof name === 'string' ? n === name : name.test(n)
  })
  if (!hits.length) throw new Error(`no ${selector} named ${String(name)}`)
  return hits[0]
}
// Sync act only: while a team sheet is open, the sheet's autofocused FactChip and its popover re-render
// in a loop (see the BUG test below), so `await act(async ...)` would never settle.
const run = (fn: () => void) => act(() => fn())
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms))
const tab = (name: 'Teams' | 'Hierarchy') => byName(sec(), '[role="tab"]', name)
async function showView(name: 'Teams' | 'Hierarchy') {
  run(() => fireEvent.mouseDown(tab(name), { button: 0 }))
  await waitFor(() => expect(tab(name).getAttribute('aria-selected')).toBe('true'))
}
const setStage = (label: string) => run(() => fireEvent.click(byName(sec().querySelector('[role="radiogroup"]')!, '[role="radio"]', label)))
const setState = (s: State) => run(() => setAppState(s))
const search = (q: string) => run(() => fireEvent.change(sec().querySelector('input[aria-label="Search roles"]')!, { target: { value: q } }))
const tile = (teamId: string) => sec().querySelector<HTMLElement>(`[data-team-tile="${teamId}"]`)!
const tileButton = (teamId: string) => tile(teamId).querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!
const sheetEl = () => document.querySelector<HTMLElement>('[data-slot="sheet-content"]')
async function sheet() {
  await waitFor(() => expect(sheetEl()).not.toBeNull())
  return sheetEl()!
}
const noSheet = () => waitFor(() => expect(sheetEl()).toBeNull())
async function openTeam(teamId: string) {
  run(() => fireEvent.click(tileButton(teamId)))
  return sheet()
}
async function closeSheet(dlg: HTMLElement) {
  run(() => fireEvent.keyDown(dlg, { key: 'Escape' }))
  await noSheet()
}
/** The role-row button in a team sheet with this exact role name. */
function roleRow(dlg: HTMLElement, name: string) {
  const hits = [...dlg.querySelectorAll<HTMLElement>('li > button > span:first-child')].filter((s) => s.textContent === name)
  expect(hits, name).toHaveLength(1)
  return hits[0].parentElement as HTMLButtonElement
}
const openRole = (dlg: HTMLElement, name: string) => run(() => fireEvent.click(roleRow(dlg, name)))
const back = (dlg: HTMLElement, team: RawTeam) => run(() => fireEvent.click(byName(dlg, 'button', `Back to ${short(team.label)}`)))
const h3 = (scope: Element) => scope.querySelector('h3')?.textContent
const items = () => [...document.querySelectorAll<HTMLElement>('[role="treeitem"]')]
const itemIds = () => items().map((e) => e.dataset.roleId!)
const item = (id: string) => document.getElementById(slug(id))!
const key = (el: Element, k: string) => run(() => fireEvent.keyDown(el, { key: k }))
const clickButton = (scope: HTMLElement, name: string | RegExp) => run(() => fireEvent.click(byName(scope, 'button', name)))
const panel = () => sec().querySelector<HTMLElement>('aside[aria-label="Role details"]')!
/** No chip rendered with the "unknown id" fallback (text-destructive badge ending in "?"). */
function expectNoBrokenChips(root: ParentNode) {
  const broken = [...root.querySelectorAll('[class*="text-destructive"]')].map((e) => e.textContent ?? '').filter((t) => t.trim().endsWith('?'))
  expect(broken).toEqual([])
}
/** No NaN / undefined / Infinity / null in text or in any attribute. */
function expectClean(root: Element) {
  const bad = /\b(NaN|undefined|Infinity|null)\b/
  expect(root.textContent ?? '').not.toMatch(bad)
  const attrs: string[] = []
  for (const el of [root, ...root.querySelectorAll('*')]) {
    for (const a of el.attributes) if (bad.test(a.value)) attrs.push(`${el.tagName}[${a.name}=${a.value}]`)
  }
  expect(attrs).toEqual([])
}
/** The live region of the summary (feature) tile. */
const summaryLive = () => within(sec()).getByText('Roles in the plan').parentElement!.querySelector<HTMLElement>('[aria-live="polite"]')!
const summaryText = () => summaryLive().textContent ?? ''

beforeEach(() => {
  setWidth(true)
  setAppState('TG')
})
afterEach(() => {
  history.replaceState(null, '', '/')
  setAppState('TG')
})

// =====================================================================
describe('data assumptions the section relies on', () => {
  it('66 roles, 8 teams, team.role_ids agree with role.team', () => {
    expect(ROLES).toHaveLength(66)
    expect(TEAMS.every(Boolean)).toBe(true)
    for (const t of TEAMS) expect([...t.role_ids].sort()).toEqual(teamRoles(t.id).map((r) => r.id).sort())
    expect(TEAMS.reduce((s, t) => s + teamRoles(t.id).length, 0)).toBe(66)
  })

  it('parseCount: "10-20", "300-1000 (...)", single, zero, large, spaces, junk', () => {
    expect(parseCount('10-20')).toEqual({ min: 10, max: 20 })
    expect(parseCount('300-1000 (part-time, ~1-3 per assembly seat plus supervisors)')).toEqual({ min: 300, max: 1000 })
    expect(parseCount('3')).toEqual({ min: 3, max: 3 })
    expect(parseCount('0')).toEqual({ min: 0, max: 0 })
    expect(parseCount('11885')).toEqual({ min: 11885, max: 11885 })
    expect(parseCount(' 2 - 5 ')).toEqual({ min: 2, max: 5 })
    expect(parseCount('')).toBeNull()
    expect(parseCount(undefined)).toBeNull()
    expect(parseCount('n/a')).toBeNull()
    expect(parseCount('~5')).toBeNull()
    for (const r of ROLES) {
      for (const [s] of STAGES) {
        for (const [st] of STATES) {
          const p = parseCount(rawHc(r, s, st) ?? undefined)
          expect(p ? [p.min, p.max] : null).toEqual(hcOf(r, s, st))
        }
      }
    }
  })

  it('cost kinds are known values', () => {
    for (const r of ROLES) expect(Object.keys(KIND_LABEL)).toContain(kind(r))
  })

  it('the data has at least one role whose headcount differs between TG and AP', () => {
    expect(ROLES.some((r) => STAGES.some(([s]) => rawHc(r, s, 'TG') !== rawHc(r, s, 'AP')))).toBe(true)
  })
})

// =====================================================================
describe('Teams view (default)', () => {
  it('opens on Teams with Launch selected; Hierarchy tree is not mounted', async () => {
    await renderOrg()
    expect(tab('Teams').getAttribute('aria-selected')).toBe('true')
    expect(tab('Hierarchy').getAttribute('aria-selected')).toBe('false')
    const group = sec().querySelector('[role="radiogroup"]')!
    expect(group.getAttribute('aria-labelledby')).toBe('stage-label')
    expect(document.getElementById('stage-label')?.textContent).toBe('Staffing stage')
    const radios = [...group.querySelectorAll('[role="radio"]')]
    expect(radios.map((r) => r.textContent)).toEqual(['Lean', 'Launch', 'Election'])
    expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false'])
    expect(sec().querySelector('[role="tree"]')).toBeNull()
    expect([...sec().querySelectorAll<HTMLElement>('[role="tabpanel"]')].filter((p) => !p.hidden && p.childElementCount > 0)).toHaveLength(1)
  })

  it('AC4: eight team tiles in display order; role counts match the data and sum to 66', async () => {
    await renderOrg()
    const ids = [...sec().querySelectorAll<HTMLElement>('[data-team-tile]')].map((e) => e.dataset.teamTile)
    expect(ids).toEqual(TEAMS.map((t) => t.id))
    let sum = 0
    for (const t of TEAMS) {
      const n = teamRoles(t.id).length
      expect(tileButton(t.id).getAttribute('aria-label')).toBe(`Open ${short(t.label)} team: ${n} roles`)
      expect(tile(t.id).textContent).toContain(`${n} roles`)
      expect(h3(tile(t.id))).toBe(short(t.label))
      sum += n
    }
    expect(sum).toBe(66)
  })

  it.each(STATES)('summary tile (%s): 66 roles, "in 8 teams", state + stage total and split by cost kind', async (st, name) => {
    setAppState(st)
    await renderOrg()
    expect(sec().textContent).toContain('Roles in the plan')
    expect(sec().textContent).toContain('in 8 teams')
    for (const [s, label] of STAGES) {
      setStage(label)
      const e = expected(ROLES, s, st)
      const live = summaryText()
      expect(live).toContain(`${name}, ${label.toLowerCase()} stage`)
      expect(live).toContain(e.hc ? `${fmt(e.hc)} people` : 'Headcount not set')
      const dl = summaryLive().querySelector('dl')!
      const rows = [...dl.querySelectorAll(':scope > div')].map((d) => [d.querySelector('dt')!.textContent, d.querySelector('dd')!.textContent])
      const want = (['paid', 'outsourced', 'volunteer', 'office-bearer'] as Kind[]).filter((k) => e.byKind[k]).map((k) => [KIND_LABEL[k], fmt(e.byKind[k]!)])
      expect(rows).toEqual(want)
      const sum = Object.values(e.byKind).filter(Boolean).reduce((a, b) => add(a, b!), null as [number, number] | null)
      expect(sum && fmt(sum)).toBe(e.hc && fmt(e.hc))
    }
  })

  it('every team tile: headcount, triplet, payroll, team-average meter, top automatable, FactChip', async () => {
    await renderOrg()
    for (const t of TEAMS) {
      const el = tile(t.id)
      const list = teamRoles(t.id)
      const e = expected(list, 'launch', 'TG')
      const txt = el.textContent ?? ''
      expect(txt).toContain(hcText(e))
      if (e.hc) expect(txt).toContain('people, Launch')
      const trip = STAGES.map(([s, l]) => {
        const x = expected(list, s, 'TG')
        return `${l} ${x.hc ? fmt(x.hc) : 'not set'}`
      }).join(' / ')
      expect(txt).toContain(trip)
      expectPayroll(txt, e)
      const withAi = list.filter((r) => r.ai)
      const meters = [...el.querySelectorAll('[role="meter"]')]
      if (withAi.length) {
        const lo = withAi.reduce((s, r) => s + r.ai!.share_min, 0) / withAi.length
        const hi = withAi.reduce((s, r) => s + r.ai!.share_max, 0) / withAi.length
        expect(meters).toHaveLength(1)
        expect(meters[0].getAttribute('aria-valuetext')).toBe(`${pct(lo)} to ${pct(hi)} percent, estimate`)
        expect(txt).toContain(`Team average (${withAi.length} roles)`)
        expect(txt).toContain('estimate')
      } else expect(meters).toHaveLength(0)
      const count = new Map<string, number>()
      for (const r of list) for (const a of r.ai?.automate ?? []) count.set(a, (count.get(a) ?? 0) + 1)
      const top = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([a]) => a)
      if (top.length) expect([...el.querySelectorAll('ul li')].map((li) => li.textContent)).toEqual(top)
      expect(el.querySelectorAll('button[aria-label^="Source for:"]').length).toBeGreaterThanOrEqual(1)
      expectNoBrokenChips(el)
    }
  })

  it('AI extremes tile: most and least exposed by midpoint, range, compact meter, FactChip, one Estimate badge', async () => {
    await renderOrg()
    const withAi = ROLES.filter((r) => r.ai)
    const mid = (r: Role) => (r.ai!.share_min + r.ai!.share_max) / 2
    const hi = Math.max(...withAi.map(mid))
    const lo = Math.min(...withAi.map(mid))
    for (const [label, want] of [['Most AI-exposed', hi], ['Least AI-exposed', lo]] as const) {
      const li = within(sec()).getByText(label).closest('li')!
      const name = li.querySelector('.font-extrabold')!.textContent
      const r = ROLES.find((x) => x.name === name)!
      expect(r.ai && mid(r)).toBe(want)
      expect(li.textContent).toContain(aiRange(r))
      expect(li.querySelectorAll('[role="meter"]')).toHaveLength(1)
      expect(li.querySelector('button[aria-label^="Source for:"]')).not.toBeNull()
    }
    const tileEl = within(sec()).getByText('AI exposure extremes').parentElement!.parentElement!
    expect(within(tileEl).getAllByText('estimate')).toHaveLength(1)
  })

  it.each(STATES)('AC5 (%s): staffing table lists 8 teams x lean/launch/election + payroll + totals', async (st, name) => {
    setAppState(st)
    await renderOrg()
    expect(sec().textContent).toContain(`Staffing by stage, ${name}`)
    const table = sec().querySelector('table')!
    const head = [...table.querySelectorAll('thead th')].map((th) => th.textContent)
    expect(head).toEqual(['Team', 'Lean', 'Launch', 'Election', 'Payroll / month (Launch)'])
    const rows = [...table.querySelectorAll('tbody tr')]
    expect(rows).toHaveLength(8)
    rows.forEach((tr, i) => {
      const t = TEAMS[i]
      const list = teamRoles(t.id)
      expect(tr.querySelector('th')!.textContent).toContain(short(t.label))
      expect(tr.querySelector('th button[aria-label^="Source for:"]')).not.toBeNull()
      const tds = [...tr.querySelectorAll('td')].map((td) => td.textContent ?? '')
      expect(tds.slice(0, 3)).toEqual(STAGES.map(([s]) => hcText(expected(list, s, st))))
      expectPayroll(tds[3], expected(list, 'launch', st))
    })
    const foot = [...table.querySelectorAll('tfoot td')].map((td) => td.textContent ?? '')
    expect(table.querySelector('tfoot th')!.textContent).toBe('Total')
    expect(foot.slice(0, 3)).toEqual(STAGES.map(([s]) => hcText(expected(ROLES, s, st))))
    expectPayroll(foot[3], expected(ROLES, 'launch', st))
    for (const [s] of STAGES) {
      const sum = TEAMS.map((t) => expected(teamRoles(t.id), s, st).hc).filter(Boolean).reduce((a, b) => add(a, b!), null as [number, number] | null)
      expect(sum ? fmt(sum) : 'Headcount not set').toBe(hcText(expected(ROLES, s, st)))
    }
    const all = expected(ROLES, 'launch', st)
    if (all.withHc < all.n) expect(sec().textContent).toContain(`Totals exclude ${all.n - all.withHc} roles with no headcount set for Launch.`)
  })

  it('staffing table and stacked cards are both rendered with equal rows and totals', async () => {
    await renderOrg()
    const table = sec().querySelector('table')!
    const cards = [...sec().querySelectorAll<HTMLElement>('ul[class~="sm:hidden"] > li')]
    expect(cards).toHaveLength(9)
    const tableRows = [...table.querySelectorAll('tbody tr, tfoot tr')]
    tableRows.forEach((tr, i) => {
      const t = [...tr.querySelectorAll('td')].map((td) => td.textContent)
      const c = [...cards[i].querySelectorAll('dd')].map((dd) => dd.textContent)
      expect(c).toEqual(t.slice(0, 3))
      expect(cards[i].textContent).toContain(t[3]!)
    })
    expect(cards[8].textContent).toContain('Total')
  })

  it('AC5: the stage radio group changes every headcount and payroll figure (all three stages)', async () => {
    await renderOrg()
    for (const [s, label] of [STAGES[0], STAGES[2], STAGES[1]]) {
      setStage(label)
      expect(byName(sec(), '[role="radio"]', label).getAttribute('aria-checked')).toBe('true')
      const table = sec().querySelector('table')!
      const headCells = [...table.querySelectorAll('thead th')].slice(1, 4)
      headCells.forEach((th, i) => expect(th.className.includes('bg-accent')).toBe(STAGES[i][0] === s))
      expect(table.querySelector('thead th:last-child')!.textContent).toBe(`Payroll / month (${label})`)
      ;[...table.querySelectorAll('tbody tr')].forEach((tr, i) => expectPayroll(tr.querySelectorAll('td')[3].textContent ?? '', expected(teamRoles(TEAMS[i].id), s, 'TG')))
      expectPayroll(table.querySelectorAll('tfoot td')[3].textContent ?? '', expected(ROLES, s, 'TG'))
      const all = expected(ROLES, s, 'TG')
      expect(summaryText()).toContain(all.hc ? `${fmt(all.hc)} people` : 'Headcount not set')
      for (const t of TEAMS) {
        const e = expected(teamRoles(t.id), s, 'TG')
        const txt = tile(t.id).textContent ?? ''
        expect(txt).toContain(hcText(e))
        if (e.hc) expect(txt).toContain(`people, ${label}`)
        expectPayroll(txt, e)
      }
      expectClean(sec())
    }
  })

  it('figures actually differ between stages (guards against an ignored stage prop)', async () => {
    await renderOrg()
    const snap = () => sec().querySelector('table tfoot')!.textContent + [...sec().querySelectorAll('[data-team-tile]')].map((e) => e.textContent).join('|')
    setStage('Lean')
    const lean = snap()
    setStage('Election')
    expect(snap()).not.toBe(lean)
  })

  it('toggling the global state TG <-> AP changes the figures and they match each state', async () => {
    await renderOrg()
    const snap = () => summaryText() + sec().querySelector('table')!.textContent
    const tg = snap()
    setState('AP')
    expect(snap()).not.toBe(tg)
    for (const [st, name] of STATES) {
      setState(st)
      const e = expected(ROLES, 'launch', st)
      expect(summaryText()).toContain(`${name}, launch stage`)
      expect(summaryText()).toContain(e.hc ? `${fmt(e.hc)} people` : 'Headcount not set')
      const foot = [...sec().querySelectorAll('table tfoot td')].map((td) => td.textContent ?? '')
      expect(foot.slice(0, 3)).toEqual(STAGES.map(([s]) => hcText(expected(ROLES, s, st))))
      for (const t of TEAMS) expect(tile(t.id).textContent).toContain(hcText(expected(teamRoles(t.id), 'launch', st)))
      expectClean(sec())
    }
    setState('TG')
    expect(snap()).toBe(tg)
  })

  it('AC6: payroll is "Not sourced" / "No paid roles" / "n of m paid roles costed"; never "0", "Rs 0" or NaN', async () => {
    await renderOrg()
    const e = TEAMS.map((t) => expected(teamRoles(t.id), 'launch', 'TG'))
    expect(e.filter((x) => x.paid === 0 || !x.pay || x.costed < x.paid).length).toBeGreaterThan(0)
    for (const [st] of STATES) {
      setState(st)
      for (const [, label] of STAGES) {
        setStage(label)
        for (const td of sec().querySelectorAll('table td:last-child')) {
          const t = (td.textContent ?? '').trim()
          expect(t).not.toBe('0')
          expect(t).not.toBe('-')
          expect(t).not.toBe('')
          expect(t).not.toMatch(/^Rs 0(?![.\d])/)
        }
        expect(sec().textContent).not.toMatch(/Rs 0(?![.\d])/)
        expect(sec().textContent).not.toMatch(/NaN/)
      }
    }
  })

  it('no NaN / undefined / Infinity / null anywhere in the Teams view, 3 stages x 2 states', async () => {
    await renderOrg()
    for (const [st] of STATES) {
      setState(st)
      for (const [, label] of STAGES) {
        setStage(label)
        expectClean(sec())
      }
    }
  })

  it('AC3: bento spans give no single-tile row at lg; spans follow the spec table', async () => {
    await renderOrg()
    const grid = sec().querySelector('[class*="grid-cols-12"]')!
    const cells = [...grid.children] as HTMLElement[]
    expect(cells).toHaveLength(11)
    const span = (el: HTMLElement, bp: '' | 'md:' | 'lg:') => {
      const order = bp === 'lg:' ? ['', 'sm:', 'md:', 'lg:'] : bp === 'md:' ? ['', 'sm:', 'md:'] : ['']
      let n = 12
      for (const p of order) {
        const m = new RegExp(`(?:^|\\s)${p.replace(':', '\\:')}col-span-(\\d+)(?:\\s|$)`).exec(el.className)
        if (m) n = Number(m[1])
      }
      return n
    }
    const rowsOf = (bp: '' | 'md:' | 'lg:') => {
      const rows: number[][] = [[]]
      let used = 0
      for (const c of cells) {
        const s = span(c, bp)
        if (used + s > 12) {
          rows.push([])
          used = 0
        }
        rows[rows.length - 1].push(s)
        used += s
      }
      return rows
    }
    expect(cells.map((c) => span(c, ''))).toEqual(Array(11).fill(12))
    expect(cells.map((c) => span(c, 'md:'))).toEqual([4, 8, 12, 6, 6, 6, 6, 6, 6, 6, 6])
    expect(cells.map((c) => span(c, 'lg:'))).toEqual([3, 6, 3, 3, 3, 3, 3, 3, 3, 3, 3])
    expect(rowsOf('lg:').every((r) => r.length > 1)).toBe(true)
    expect(rowsOf('lg:').every((r) => r.reduce((a, b) => a + b, 0) === 12)).toBe(true)
    // Spec section 2 sets tile C to 12 at 768, which makes C a one-tile row at md, while AC3 forbids that.
    // Pinned here as documented behaviour; the spec contradicts itself.
    expect(rowsOf('md:').filter((r) => r.length === 1)).toEqual([[12]])
  })
})

// =====================================================================
describe('team sheet and role drill-down', () => {
  it('BUG: opening a team sheet settles; autofocus does not ping-pong with a FactChip popover', async () => {
    await renderOrg()
    const dlg = await openTeam(TEAMS[0].id)
    await tick(400)
    // Observed: the first tabbable is the "Evidence" FactChip; focusing it opens its hover popover, the dialog's
    // focus trap pulls focus back, the popover closes, and so on (hundreds of commits per second, focus on <body>).
    expect(document.querySelectorAll('[data-slot="popover-content"]')).toHaveLength(0)
    expect(dlg.contains(document.activeElement)).toBe(true)
    await closeSheet(dlg)
  })

  it('tile -> sheet lists that team\'s roles in reporting-depth then name order, with team staffing line', async () => {
    await renderOrg()
    for (const t of [TEAMS[0], TEAMS[3], TEAMS[7]]) {
      const dlg = await openTeam(t.id)
      expect(dlg.querySelector('h2')?.textContent).toBe(t.label)
      const names = [...dlg.querySelectorAll('li > button > span:first-child')].map((s) => s.textContent)
      expect(names).toEqual(teamRoles(t.id).map((r) => r.name))
      expect(dlg.querySelector('button[aria-label^="Source for:"]')).not.toBeNull()
      const e = expected(teamRoles(t.id), 'launch', 'TG')
      expect(dlg.textContent).toContain('Telangana, launch stage: ')
      expect(dlg.textContent).toContain(e.hc ? `${fmt(e.hc)} people` : 'Headcount not set')
      expectPayroll(dlg.textContent ?? '', e)
      if (e.withHc < e.n) expect(dlg.textContent).toContain(`Headcount excludes ${e.n - e.withHc} of ${e.n} roles with no number set.`)
      for (const r of teamRoles(t.id)) {
        const h = hcOf(r, 'launch', 'TG')
        expect(roleRow(dlg, r.name).textContent).toContain(h ? `${fmt(h)} people` : 'Headcount not set')
      }
      expectClean(dlg)
      await closeSheet(dlg)
    }
  })

  it('AC7: role row -> RoleDetail (responsibilities, stage row, AI meter, chips) -> "Back to <team>" -> Esc returns focus to the tile', async () => {
    await renderOrg()
    setStage('Election')
    const t = TEAMS.find((x) => x.id === 'team:marketing')!
    const role = teamRoles(t.id).find((r) => r.ai && hcOf(r, 'election', 'TG'))!
    const dlg = await openTeam(t.id)
    openRole(dlg, role.name)
    expect(h3(dlg)).toBe(role.name)
    for (const x of role.responsibilities) expect(dlg.textContent).toContain(x)
    const current = dlg.querySelector('tr[aria-current="true"]')!
    expect(current.querySelector('th')!.textContent).toBe('Election')
    expect(current.textContent).toContain(fmt(hcOf(role, 'election', 'TG')!))
    const meters = [...dlg.querySelectorAll('[role="meter"]')]
    expect(meters.map((m) => m.getAttribute('aria-valuetext'))).toContain(`${pct(role.ai!.share_min)} to ${pct(role.ai!.share_max)} percent, estimate`)
    expect(dlg.textContent).toContain(aiRange(role))
    expect(within(dlg).getAllByText('estimate').length).toBeGreaterThan(0)
    expectNoBrokenChips(dlg)
    expect(dlg.querySelectorAll('button[aria-label^="Source for:"]').length).toBeGreaterThan(0)
    expectClean(dlg)
    back(dlg, t)
    expect(dlg.querySelector('h2')?.textContent).toBe(t.label)
    openRole(dlg, role.name)
    await closeSheet(dlg)
    await waitFor(() => expect(document.activeElement).toBe(tileButton(t.id)))
  })

  it('reopening a team after viewing a role shows the role list, not the stale role', async () => {
    await renderOrg()
    const t = TEAMS[1]
    let dlg = await openTeam(t.id)
    openRole(dlg, teamRoles(t.id)[0].name)
    await closeSheet(dlg)
    dlg = await openTeam(t.id)
    expect(dlg.querySelector('h2')?.textContent).toBe(t.label)
    expect([...dlg.querySelectorAll('button')].some((b) => /^Back to/.test(b.textContent?.trim() ?? ''))).toBe(false)
    await closeSheet(dlg)
  })

  it('every role in every team sheet opens a RoleDetail with no NaN and no broken chips', async () => {
    await renderOrg()
    for (const t of TEAMS) {
      const dlg = await openTeam(t.id)
      for (const r of teamRoles(t.id)) {
        openRole(dlg, r.name)
        expect(h3(dlg)).toBe(r.name)
        expectNoBrokenChips(dlg)
        expectClean(dlg)
        back(dlg, t)
      }
      await closeSheet(dlg)
    }
  })

  it('search filters sheet rows and shows "n match" on every tile', async () => {
    await renderOrg()
    const q = 'manager'
    search(q)
    for (const t of TEAMS) {
      const n = teamRoles(t.id).filter((r) => r.name.toLowerCase().includes(q)).length
      expect(tile(t.id).textContent).toContain(`${n} match`)
    }
    const t = TEAMS.find((x) => teamRoles(x.id).some((r) => r.name.toLowerCase().includes(q)))!
    const dlg = await openTeam(t.id)
    const names = [...dlg.querySelectorAll('li > button > span:first-child')].map((s) => s.textContent)
    expect(names).toEqual(teamRoles(t.id).filter((r) => r.name.toLowerCase().includes(q)).map((r) => r.name))
    await closeSheet(dlg)
  })

  it('search is case-insensitive and trims; whitespace-only shows no "match" counts', async () => {
    await renderOrg()
    search('   ')
    expect(sec().textContent).not.toMatch(/\d+ match/)
    search('  MANAGER ')
    expect(sec().textContent).toMatch(/\d+ match/)
  })

  it('search with no hits: tiles read "0 match"; the sheet says no roles match', async () => {
    await renderOrg()
    search('zzqx-no-such-role')
    for (const t of TEAMS) expect(tile(t.id).textContent).toContain('0 match')
    const dlg = await openTeam(TEAMS[0].id)
    expect(dlg.textContent).toContain('No roles in this team match "zzqx-no-such-role".')
    expect(dlg.querySelectorAll('[role="meter"]')).toHaveLength(0)
    await closeSheet(dlg)
  })

  it('sheet opens on the right at md+ and at the bottom below md', async () => {
    await renderOrg()
    let dlg = await openTeam(TEAMS[2].id)
    expect(dlg.getAttribute('data-side')).toBe('right')
    await closeSheet(dlg)
    setWidth(false)
    await renderOrg()
    dlg = await openTeam(TEAMS[2].id)
    expect(dlg.getAttribute('data-side')).toBe('bottom')
    await closeSheet(dlg)
  })

  it('the open sheet follows a global state toggle', async () => {
    await renderOrg()
    const t = TEAMS.find((x) => teamRoles(x.id).some((r) => STAGES.some(([s]) => rawHc(r, s, 'TG') !== rawHc(r, s, 'AP'))))!
    const dlg = await openTeam(t.id)
    setState('AP')
    expect(dlg.textContent).toContain('Andhra Pradesh, launch stage: ')
    const e = expected(teamRoles(t.id), 'launch', 'AP')
    expect(dlg.textContent).toContain(e.hc ? `${fmt(e.hc)} people` : 'Headcount not set')
    await closeSheet(dlg)
  })
})

// =====================================================================
describe('AIShareMeter', () => {
  const band = (m: HTMLElement) => m.firstElementChild as HTMLElement
  const midTick = (m: HTMLElement) => m.children[1] as HTMLElement
  const meter = (c: HTMLElement) => c.querySelector<HTMLElement>('[role="meter"]')!

  it('role=meter with 0..100 bounds, midpoint value and "x to y percent, estimate" text', () => {
    const { container } = render(<AIShareMeter min={12} max={30} />)
    const m = meter(container)
    expect(m.getAttribute('aria-valuemin')).toBe('0')
    expect(m.getAttribute('aria-valuemax')).toBe('100')
    expect(m.getAttribute('aria-valuenow')).toBe('21')
    expect(m.getAttribute('aria-valuetext')).toBe('12 to 30 percent, estimate')
    expect(band(m).style.left).toBe('12%')
    expect(band(m).style.width).toBe('18%')
    expect(midTick(m).style.left).toBe('21%')
  })

  it('default variant: printed range, Estimate badge, one meter', () => {
    const { container } = render(<AIShareMeter min={5} max={12} />)
    expect(container.textContent).toContain('5-12%')
    expect(within(container).getByText('estimate')).toBeTruthy()
    expect(container.querySelectorAll('[role="meter"]')).toHaveLength(1)
  })

  it('compact variant: one meter, printed range, no badge', () => {
    const { container } = render(<AIShareMeter variant="compact" min={40} max={60} />)
    expect(container.querySelectorAll('[role="meter"]')).toHaveLength(1)
    expect(container.textContent).toContain('40-60%')
    expect(within(container).queryByText('estimate')).toBeNull()
  })

  it('decimals print to one place and never as long floats', () => {
    const { container } = render(<AIShareMeter variant="compact" min={12.345} max={33.3333333} />)
    expect(meter(container).getAttribute('aria-valuetext')).toBe('12.3 to 33.3 percent, estimate')
    expect(container.textContent).toContain('12.3-33.3%')
  })

  // bin = min(5, floor(mid/20)+1); bins 1-2 get a primary outline
  const cases: [number, number, number][] = [
    [0, 0, 1], [0, 39.8, 1], [19, 21, 2], [10, 29.98, 1], [20, 20, 2], [39, 41, 3], [39.9, 39.9, 2],
    [60, 60, 4], [79.9, 79.9, 4], [80, 80, 5], [90, 100, 5], [100, 100, 5],
  ]
  it.each(cases)('min %s max %s -> bin %s, outline only for bins 1-2', (min, max, want) => {
    const { container } = render(<AIShareMeter variant="compact" min={min} max={max} />)
    const m = meter(container)
    expect(band(m).style.backgroundColor).toBe(`var(--ai-${want})`)
    expect(band(m).className.includes('outline-primary')).toBe(want <= 2)
    expect(Number(m.getAttribute('aria-valuenow'))).toBeCloseTo((min + max) / 2, 6)
  })

  it('zero-width band still paints 1%', () => {
    const { container } = render(<AIShareMeter variant="compact" min={50} max={50} />)
    expect(band(meter(container)).style.width).toBe('1%')
  })

  it('out-of-range input is clamped in geometry and never yields NaN', () => {
    const { container } = render(<AIShareMeter min={-10} max={150} />)
    const m = meter(container)
    expect(band(m).style.left).toBe('0%')
    expect(band(m).style.width).toBe('100%')
    expect(m.getAttribute('aria-valuenow')).toBe('50')
    expectClean(container)
  })

  it('min greater than max does not produce a negative width', () => {
    const { container } = render(<AIShareMeter variant="compact" min={60} max={20} />)
    expect(parseFloat(band(meter(container)).style.width)).toBeGreaterThanOrEqual(1)
  })

  it('every role meter in the data agrees with its midpoint bin', () => {
    for (const r of ROLES.filter((x) => x.ai)) {
      const { container, unmount } = render(<AIShareMeter variant="compact" min={r.ai!.share_min} max={r.ai!.share_max} />)
      const mid = (r.ai!.share_min + r.ai!.share_max) / 2
      expect(band(meter(container)).style.backgroundColor).toBe(`var(--ai-${Math.min(5, Math.floor(mid / 20) + 1)})`)
      unmount()
    }
  })
})

// =====================================================================
describe('Hierarchy view', () => {
  it('tabs switch views; treeitems carry aria-level = reporting depth and aria-expanded only on parents', async () => {
    await renderOrg()
    await showView('Hierarchy')
    const tree = sec().querySelector('[role="tree"]')!
    expect(tree.getAttribute('aria-label')).toBeTruthy()
    for (const el of items()) {
      const r = byId.get(el.dataset.roleId!)!
      expect(Number(el.getAttribute('aria-level'))).toBe(depth(r))
      expect(el.id).toBe(slug(r.id))
      if (childCount(r.id)) expect(['true', 'false']).toContain(el.getAttribute('aria-expanded'))
      else expect(el.hasAttribute('aria-expanded')).toBe(false)
    }
    expect(items().filter((e) => e.tabIndex === 0)).toHaveLength(1)
    await showView('Teams')
    expect(sec().querySelector('[role="tree"]')).toBeNull()
  })

  it('view tabs follow arrow keys', async () => {
    await renderOrg()
    run(() => {
      tab('Teams').focus()
      fireEvent.keyDown(tab('Teams'), { key: 'ArrowRight' })
    })
    await waitFor(() => expect(tab('Hierarchy').getAttribute('aria-selected')).toBe('true'))
  })

  it('default expansion at md+: levels 1-2 open, so levels 1-3 visible, deeper nodes collapsed', async () => {
    await renderOrg()
    await showView('Hierarchy')
    expect(itemIds().sort()).toEqual(ROLES.filter((r) => depth(r) <= 3).map((r) => r.id).sort())
    for (const el of items()) {
      const r = byId.get(el.dataset.roleId!)!
      if (childCount(r.id)) expect(el.getAttribute('aria-expanded')).toBe(depth(r) <= 2 ? 'true' : 'false')
    }
  })

  it('default expansion below md: only level 1 open', async () => {
    setWidth(false)
    await renderOrg()
    await showView('Hierarchy')
    expect(itemIds().sort()).toEqual(ROLES.filter((r) => depth(r) <= 2).map((r) => r.id).sort())
  })

  it('Expand all shows all 66; Collapse all returns to level 1 open; counter follows', async () => {
    await renderOrg()
    await showView('Hierarchy')
    clickButton(sec(), 'Expand all')
    expect(items()).toHaveLength(66)
    expect(items().every((e) => e.getAttribute('aria-expanded') !== 'false')).toBe(true)
    expect(sec().textContent).toContain('66 of 66 roles shown')
    clickButton(sec(), 'Collapse all')
    expect(itemIds().sort()).toEqual(ROLES.filter((r) => depth(r) <= 2).map((r) => r.id).sort())
  })

  it('chevron buttons toggle one node and are not tab stops', async () => {
    await renderOrg()
    await showView('Hierarchy')
    const r = ROLES.find((x) => depth(x) === 3 && childCount(x.id))!
    const chev = byName(sec(), 'button', `Expand ${r.name}`)
    expect(chev.tabIndex).toBe(-1)
    run(() => fireEvent.click(chev))
    expect(item(r.id).getAttribute('aria-expanded')).toBe('true')
    for (const c of ROLES.filter((x) => x.reports_to === r.id)) expect(item(c.id)).toBeTruthy()
    clickButton(sec(), `Collapse ${r.name}`)
    expect(item(r.id).getAttribute('aria-expanded')).toBe('false')
  })

  it('keyboard: ArrowDown/Up, Home/End move focus in visible order and stop at the edges', async () => {
    await renderOrg()
    await showView('Hierarchy')
    const list = items()
    run(() => list[0].focus())
    key(list[0], 'ArrowDown')
    expect(document.activeElement).toBe(list[1])
    expect(list[1].tabIndex).toBe(0)
    expect(list[0].tabIndex).toBe(-1)
    key(list[1], 'ArrowUp')
    expect(document.activeElement).toBe(list[0])
    key(list[0], 'ArrowUp')
    expect(document.activeElement).toBe(list[0])
    key(list[0], 'End')
    expect(document.activeElement).toBe(items().at(-1))
    key(document.activeElement!, 'ArrowDown')
    expect(document.activeElement).toBe(items().at(-1))
    key(document.activeElement!, 'Home')
    expect(document.activeElement).toBe(items()[0])
  })

  it('keyboard: ArrowRight expands then enters; ArrowLeft goes to parent then collapses', async () => {
    await renderOrg()
    await showView('Hierarchy')
    const r = ROLES.find((x) => depth(x) === 3 && childCount(x.id))!
    run(() => item(r.id).focus())
    key(item(r.id), 'ArrowRight')
    expect(item(r.id).getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(item(r.id))
    key(item(r.id), 'ArrowRight')
    const firstChild = ROLES.find((x) => x.reports_to === r.id)!
    expect(document.activeElement).toBe(item(firstChild.id))
    key(item(firstChild.id), 'ArrowLeft')
    expect(document.activeElement).toBe(item(r.id))
    key(item(r.id), 'ArrowLeft')
    expect(item(r.id).getAttribute('aria-expanded')).toBe('false')
    key(item(r.id), 'ArrowLeft')
    expect(document.activeElement).toBe(item(r.reports_to!))
    const leaf = items().find((e) => !e.hasAttribute('aria-expanded'))!
    run(() => leaf.focus())
    key(leaf, 'ArrowRight')
    expect(document.activeElement).toBe(leaf)
    const root = items()[0]
    run(() => root.focus())
    clickButton(sec(), `Collapse ${byId.get(root.dataset.roleId!)!.name}`)
    key(root, 'ArrowLeft')
    expect(document.activeElement).toBe(root)
    expect(items()).toHaveLength(1)
  })

  it('keyboard: Enter and Space pin the RolePanel; Esc unpins', async () => {
    await renderOrg()
    await showView('Hierarchy')
    expect(panel().textContent).toContain('Select a role in the outline')
    const [a, b] = items().slice(1, 3)
    run(() => a.focus())
    key(a, 'Enter')
    expect(a.getAttribute('aria-selected')).toBe('true')
    expect(h3(panel())).toBe(byId.get(a.dataset.roleId!)!.name)
    key(b, ' ')
    expect(b.getAttribute('aria-selected')).toBe('true')
    expect(a.getAttribute('aria-selected')).toBe('false')
    expect(h3(panel())).toBe(byId.get(b.dataset.roleId!)!.name)
    expect([...panel().querySelectorAll('a')].some((x) => x.textContent?.includes('Show in hierarchy'))).toBe(false)
    key(b, 'Escape')
    expect(b.getAttribute('aria-selected')).toBe('false')
    expect(panel().textContent).toContain('Select a role in the outline')
  })

  it('below lg, pinning opens the RolePanel in a bottom sheet', async () => {
    setWidth(false)
    await renderOrg()
    await showView('Hierarchy')
    const a = items()[1]
    run(() => fireEvent.click(a))
    const dlg = await sheet()
    expect(dlg.getAttribute('data-side')).toBe('bottom')
    expect(h3(dlg)).toBe(byId.get(a.dataset.roleId!)!.name)
  })

  it('team chips: eight, aria-pressed, filter to team + dimmed expanded ancestors, toggle off restores', async () => {
    await renderOrg()
    await showView('Hierarchy')
    const chipGroup = sec().querySelector<HTMLElement>('[aria-label="Filter by team"]')!
    const chips = [...chipGroup.querySelectorAll('button')]
    expect(chips).toHaveLength(8)
    expect(chips.map((c) => c.textContent).sort()).toEqual(TEAMS.map((t) => short(t.label)).sort())
    expect(chips.every((c) => c.getAttribute('aria-pressed') === 'false')).toBe(true)
    const before = itemIds().sort()
    for (const t of TEAMS) {
      const chip = byName(chipGroup, 'button', short(t.label))
      run(() => fireEvent.click(chip))
      expect(chip.getAttribute('aria-pressed')).toBe('true')
      const members = ROLES.filter((r) => r.team === t.id).map((r) => r.id)
      const want = new Set([...members, ...members.flatMap(ancestors)])
      expect(itemIds().sort()).toEqual([...want].sort())
      for (const el of items()) {
        const isMember = members.includes(el.dataset.roleId!)
        expect(el.parentElement!.className.includes('opacity-55')).toBe(!isMember)
        if (!isMember) expect(el.getAttribute('aria-expanded')).toBe('true')
      }
      run(() => fireEvent.click(chip))
      expect(chip.getAttribute('aria-pressed')).toBe('false')
    }
    expect(itemIds().sort()).toEqual(before)
  })

  it('search keeps ancestors of matches visible and expanded (even when they were collapsed)', async () => {
    await renderOrg()
    await showView('Hierarchy')
    const deep = [...ROLES].sort((a, b) => depth(b) - depth(a))[0]
    expect(item(deep.id)).toBeNull()
    const q = deep.name.toLowerCase()
    search(deep.name.toUpperCase())
    const hits = ROLES.filter((r) => r.name.toLowerCase().includes(q) || short(r.team_label ?? '').toLowerCase().includes(q)).map((r) => r.id)
    const want = new Set([...hits, ...hits.flatMap(ancestors)])
    expect(itemIds().sort()).toEqual([...want].sort())
    for (const a of ancestors(deep.id)) {
      expect(item(a).getAttribute('aria-expanded')).toBe('true')
      if (!hits.includes(a)) expect(item(a).parentElement!.className).toContain('opacity-55')
    }
    expect(item(deep.id).parentElement!.className).not.toContain('opacity-55')
    expect(sec().textContent).toContain(`${want.size} of 66 roles shown`)
  })

  it('search with a team chip is AND; no hits shows "No role matches."', async () => {
    await renderOrg()
    await showView('Hierarchy')
    const legal = TEAMS.find((t) => t.id === 'team:legal')!
    run(() => fireEvent.click(byName(sec().querySelector('[aria-label="Filter by team"]')!, 'button', short(legal.label))))
    const other = ROLES.find((r) => r.team !== 'team:legal' && depth(r) > 2)!
    search(other.name)
    const q = other.name.toLowerCase()
    const legalHit = ROLES.some((r) => r.team === 'team:legal' && (r.name.toLowerCase().includes(q) || short(r.team_label!).toLowerCase().includes(q)))
    if (!legalHit) expect(item(other.id)).toBeNull()
    search('zzqx-no-such-role')
    expect(sec().querySelector('[role="tree"]')).toBeNull()
    expect(sec().textContent).toContain('No role matches.')
  })

  it('no NaN / undefined / Infinity / null in the fully expanded tree; node headcounts follow stage and state', async () => {
    await renderOrg()
    await showView('Hierarchy')
    clickButton(sec(), 'Expand all')
    for (const [st] of STATES) {
      setState(st)
      for (const [s, label] of STAGES) {
        setStage(label)
        expectClean(sec())
        for (const r of ROLES) {
          const h = hcOf(r, s, st)
          expect(item(r.id).textContent, `${r.id} ${st} ${s}`).toContain(h ? `${fmt(h)} staff` : 'Headcount not set')
        }
      }
    }
  })
})

// =====================================================================
describe('deep links and "Show in hierarchy"', () => {
  const deepest = () => [...ROLES].sort((a, b) => depth(b) - depth(a))[0]

  it('AC8: #role-<slug> on load opens Hierarchy, expands ancestors, pins and focuses the role', async () => {
    const r = deepest()
    await renderOrg(`#${slug(r.id)}`)
    expect(tab('Hierarchy').getAttribute('aria-selected')).toBe('true')
    for (const a of ancestors(r.id)) expect(item(a).getAttribute('aria-expanded')).toBe('true')
    expect(item(r.id).getAttribute('aria-selected')).toBe('true')
    await waitFor(() => expect(document.activeElement).toBe(item(r.id)))
    expect(h3(panel())).toBe(r.name)
  })

  it('AC8 on mobile: ancestors beyond level 1 are still expanded for the deep-linked role', async () => {
    setWidth(false)
    const r = deepest()
    await renderOrg(`#${slug(r.id)}`)
    await waitFor(() => expect(item(r.id)).toBeTruthy())
  })

  it('hashchange to #role-<slug> while on Teams switches view and pins', async () => {
    await renderOrg()
    const r = deepest()
    await act(async () => {
      location.hash = `#${slug(r.id)}`
    })
    await waitFor(() => expect(tab('Hierarchy').getAttribute('aria-selected')).toBe('true'))
    await waitFor(() => expect(item(r.id)?.getAttribute('aria-selected')).toBe('true'))
  })

  it('an unknown #role-x keeps Teams as the default view', async () => {
    await renderOrg('#role-does-not-exist')
    expect(tab('Teams').getAttribute('aria-selected')).toBe('true')
  })

  it('a non-role hash keeps Teams as the default view', async () => {
    await renderOrg('#compliance')
    expect(tab('Teams').getAttribute('aria-selected')).toBe('true')
  })

  it('a percent-encoded #role hash still resolves', async () => {
    const r = deepest()
    await renderOrg(`#${slug(r.id).replace(/-/g, '%2D')}`)
    expect(tab('Hierarchy').getAttribute('aria-selected')).toBe('true')
    expect(item(r.id).getAttribute('aria-selected')).toBe('true')
  })

  it('BUG: a malformed percent-escape in the hash does not crash the Hierarchy view', async () => {
    await renderOrg('#%E0%A4%A')
    expect(tab('Teams').getAttribute('aria-selected')).toBe('true')
    // OrgTree's deep-link effect calls decodeURIComponent without try/catch (Organisation's roleFromHash has one).
    await showView('Hierarchy')
    expect(sec().querySelector('[role="tree"]')).not.toBeNull()
  })

  async function showInHierarchyFromTeams(r: Role) {
    const dlg = await openTeam(r.team!)
    openRole(dlg, r.name)
    const link = byName<HTMLAnchorElement>(dlg, 'a', 'Show in hierarchy')
    expect(link.getAttribute('href')).toBe(`#${slug(r.id)}`)
    run(() => fireEvent.click(link))
  }

  it('"Show in hierarchy" from the Teams sheet switches view, sets the hash, expands, pins and focuses', async () => {
    await renderOrg()
    const r = deepest()
    await showInHierarchyFromTeams(r)
    await waitFor(() => expect(tab('Hierarchy').getAttribute('aria-selected')).toBe('true'))
    expect(location.hash).toBe(`#${slug(r.id)}`)
    await noSheet()
    await waitFor(() => expect(item(r.id)?.getAttribute('aria-selected')).toBe('true'))
    await waitFor(() => expect(document.activeElement).toBe(item(r.id)))
  })

  it('"Show in hierarchy" works when the hash already equals the target (no hashchange fires)', async () => {
    const r = deepest()
    await renderOrg(`#${slug(r.id)}`)
    key(item(r.id), 'Escape')
    expect(item(r.id).getAttribute('aria-selected')).toBe('false')
    clickButton(sec(), 'Collapse all')
    expect(item(r.id)).toBeNull()
    await showView('Teams')
    expect(location.hash).toBe(`#${slug(r.id)}`)
    await showInHierarchyFromTeams(r)
    await waitFor(() => expect(tab('Hierarchy').getAttribute('aria-selected')).toBe('true'))
    await waitFor(() => expect(item(r.id)?.getAttribute('aria-selected')).toBe('true'))
    for (const a of ancestors(r.id)) expect(item(a).getAttribute('aria-expanded')).toBe('true')
  })
})

// =====================================================================
describe('RolePanel', () => {
  const panelFor = (r: Role, stage: Stage = 'launch') => render(<RolePanel role={r} desktop stage={stage} onClose={() => {}} />).container

  it('empty state when no role is pinned', () => {
    const c = render(<RolePanel role={null} desktop onClose={() => {}} />).container
    expect(c.textContent).toContain('Select a role in the outline')
  })

  it.each(STATES)('every role (%s): team badge, reports-to path, responsibilities, FactChips resolve, no NaN', (st) => {
    setAppState(st)
    for (const r of ROLES) {
      const c = panelFor(r)
      expect(c.textContent).toContain(short(r.team_label ?? ''))
      expect(c.textContent).toContain(`Headcount and monthly cost (${STATE_NAME[st]})`)
      const path = [...ancestors(r.id)].reverse().map((id) => byId.get(id)!.name)
      if (path.length) expect(c.textContent).toContain(`Reports to: ${path.join(' > ')}`)
      else expect(c.textContent).not.toContain('Reports to:')
      for (const x of r.responsibilities) expect(c.textContent).toContain(x)
      for (const id of [...r.fact_ids, ...(r.ai?.fact_ids ?? [])]) expect(getFact(id), `${r.id} -> ${id}`).toBeTruthy()
      if (r.fact_ids.length) expect(c.textContent).toContain('Sources:')
      if (r.ai?.fact_ids.length) expect(c.textContent).toContain('Evidence:')
      expectNoBrokenChips(c)
      expectClean(c)
      c.remove()
    }
  })

  it.each(STATES)('stage table (%s): headcount per stage/state and cost-kind labels for empty costs', (st) => {
    setAppState(st)
    for (const r of ROLES) {
      if (r.headcount && 'raw' in r.headcount && !(r as { headcount_by_state?: unknown }).headcount_by_state) continue
      if (r.monthly_cost_inr && 'raw' in r.monthly_cost_inr) continue
      const c = panelFor(r)
      const rows = [...c.querySelectorAll('tbody tr')]
      expect(rows, r.id).toHaveLength(3)
      rows.forEach((tr, i) => {
        const s = STAGES[i][0]
        const [hcTd, costTd] = [...tr.querySelectorAll('td')].map((td) => td.textContent)
        const h = hcOf(r, s, st)
        expect(hcTd, `${r.id} ${s}`).toBe(h ? fmt(h) : 'Not sourced')
        const m = r.monthly_cost_inr && !('raw' in r.monthly_cost_inr) ? r.monthly_cost_inr[s] : null
        const k = kind(r)
        const want = m ? (k === 'outsourced' ? `Outsourced: ${formatMoney(m)}` : formatMoney(m)) : k === 'paid' ? 'Not sourced' : KIND_LABEL[k]
        expect(costTd, `${r.id} ${s}`).toBe(want)
        expect(costTd).not.toBe('n/a')
      })
      c.remove()
    }
  })

  it('unpaid roles never read "Not sourced" for cost; paid roles with null cost always do', () => {
    const vol = ROLES.find((r) => kind(r) === 'volunteer')
    const ob = ROLES.find((r) => kind(r) === 'office-bearer')
    for (const r of [vol, ob].filter(Boolean) as Role[]) {
      const c = panelFor(r)
      for (const tr of c.querySelectorAll('tbody tr')) expect(tr.querySelectorAll('td')[1].textContent).toBe(KIND_LABEL[kind(r)])
      c.remove()
    }
    const paidNull = ROLES.find((r) => kind(r) === 'paid' && !r.monthly_cost_inr)
    if (paidNull) {
      const c = panelFor(paidNull)
      for (const tr of c.querySelectorAll('tbody tr')) expect(tr.querySelectorAll('td')[1].textContent).toBe('Not sourced')
    }
  })

  it('stage row is marked aria-current for each stage', () => {
    const r = ROLES.find((x) => hcOf(x, 'launch', 'TG'))!
    for (const [s, label] of STAGES) {
      const c = panelFor(r, s)
      const cur = c.querySelectorAll('tr[aria-current="true"]')
      expect(cur).toHaveLength(1)
      expect(cur[0].querySelector('th')!.textContent).toBe(label)
      c.remove()
    }
  })

  it('a rule-based headcount shows the rule text with a human unit name (no raw unit codes)', () => {
    const r = ROLES.find((x) => (x as { headcount_rule?: unknown }).headcount_rule)
    if (!r) return
    const c = panelFor(r)
    const p = [...c.querySelectorAll('p')].find((x) => x.textContent?.startsWith('Rule ('))
    expect(p, r.id).toBeTruthy()
    expect(p!.textContent).toContain('Telangana, launch')
    expect(p!.textContent).not.toMatch(/\b(ac|pc|gram_panchayat)\b/)
    expectClean(c)
  })

  it('role without an AI estimate says so and renders no meter', () => {
    const r = ROLES.find((x) => !x.ai)
    if (!r) return
    const c = panelFor(r)
    expect(c.textContent).toContain('No estimate yet')
    expect(c.querySelector('[role="meter"]')).toBeNull()
  })

  it.each(['role:strategist', 'role:video-editor', 'role:graphic-designer'])('%s shows its ai.note (low-confidence caveat) and basis', (id) => {
    const r = byId.get(id)!
    const note = (r.ai as unknown as { note?: string }).note
    expect(note).toBeTruthy()
    const c = panelFor(r)
    expect(c.textContent).toContain(note!)
    expect(c.textContent).toContain(r.ai!.basis)
  })

  it('"Show in hierarchy" link without the Organisation context still points at #role-<slug>', () => {
    const r = ROLES[5]
    const c = panelFor(r)
    expect(byName(c, 'a', 'Show in hierarchy').getAttribute('href')).toBe(`#${slug(r.id)}`)
  })
})

// =====================================================================
describe('shared_cost_group: one team figure counted once in payroll', () => {
  const grpOf = (r: Role) => (r as { shared_cost_group?: string | null }).shared_cost_group ?? null
  const shared = ROLES.filter((r) => grpOf(r))
  const groups = [...new Set(shared.map(grpOf))] as string[]
  const members = (gid: string) => ROLES.filter((r) => grpOf(r) === gid)
  const naivePay = (list: Role[], s: Stage) =>
    list.filter(isPaid).reduce<[number, number] | null>((a, r) => {
      const c = r.monthly_cost_inr && !('raw' in r.monthly_cost_inr) ? r.monthly_cost_inr[s] : null
      return c ? add(a, [c.min, c.max]) : a
    }, null)

  it('data: the four groups are content-writer/graphic-designer/video-editor, data-analyst/war-room-lead, district-handler/social-media-manager, web-dev/ux-designer', () => {
    const sets = groups.map((gid) => members(gid).map((r) => r.id.replace('role:', '')).sort().join('/')).sort()
    expect(sets).toEqual([
      'content-writer/graphic-designer/video-editor',
      'data-analyst/war-room-lead',
      'district-handler/social-media-manager',
      'ux-designer/web-dev',
    ])
  })

  it('data: members of a group carry the same cost per stage, sit in one team, and are paid', () => {
    for (const gid of groups) {
      const ms = members(gid)
      expect(new Set(ms.map((r) => r.team)).size, gid).toBe(1)
      for (const r of ms) expect(isPaid(r), r.id).toBe(true)
      for (const [s] of STAGES) {
        const costs = ms.map((r) => JSON.stringify(r.monthly_cost_inr && !('raw' in r.monthly_cost_inr) ? [r.monthly_cost_inr[s]?.min, r.monthly_cost_inr[s]?.max] : null))
        expect(new Set(costs).size, `${gid} ${s}`).toBe(1)
      }
    }
  })

  it('team payroll differs from the naive sum exactly by the duplicated copies, for each affected team and stage', () => {
    for (const t of TEAMS) {
      const list = teamRoles(t.id)
      for (const [s] of STAGES) {
        const e = expected(list, s, 'TG')
        const naive = naivePay(list, s)
        let dupMin = 0
        let dupMax = 0
        for (const gid of groups) {
          const ms = list.filter((r) => grpOf(r) === gid)
          const c = ms[0]?.monthly_cost_inr && !('raw' in ms[0].monthly_cost_inr!) ? (ms[0].monthly_cost_inr as Record<Stage, { min: number; max: number } | null>)[s] : null
          if (ms.length > 1 && c) {
            dupMin += c.min * (ms.length - 1)
            dupMax += c.max * (ms.length - 1)
          }
        }
        if (!naive) expect(e.pay).toBeNull()
        else {
          expect(e.pay![0]).toBeCloseTo(naive[0] - dupMin, 2)
          expect(e.pay![1]).toBeCloseTo(naive[1] - dupMax, 2)
        }
      }
    }
  })

  it('rendered payroll uses the deduplicated sum (team rows + total) and not the naive one', async () => {
    await renderOrg()
    const table = sec().querySelector('table')!
    const affected = TEAMS.filter((t) => teamRoles(t.id).some((r) => grpOf(r)))
    expect(affected.map((t) => t.id).sort()).toEqual(['team:analysis', 'team:marketing', 'team:technical'])
    ;[...table.querySelectorAll('tbody tr')].forEach((tr, i) => {
      const list = teamRoles(TEAMS[i].id)
      const cell = tr.querySelectorAll('td')[3].textContent ?? ''
      expectPayroll(cell, expected(list, 'launch', 'TG'))
      const naive = naivePay(list, 'launch')
      const e = expected(list, 'launch', 'TG')
      if (naive && e.pay && (naive[0] !== e.pay[0] || naive[1] !== e.pay[1])) {
        const naiveText = formatINRRange(naive[0], naive[1])
        if (naiveText !== formatINRRange(e.pay[0], e.pay[1])) expect(cell).not.toContain(naiveText)
      }
    })
    expectPayroll(table.querySelectorAll('tfoot td')[3].textContent ?? '', expected(ROLES, 'launch', 'TG'))
  })

  it('"n of m paid roles costed" still counts every shared role, and headcount still adds every role', async () => {
    await renderOrg()
    for (const t of TEAMS.filter((x) => teamRoles(x.id).some((r) => grpOf(r)))) {
      const list = teamRoles(t.id)
      const paid = list.filter(isPaid)
      const costed = paid.filter((r) => r.monthly_cost_inr && !('raw' in r.monthly_cost_inr) && r.monthly_cost_inr.launch)
      const txt = tile(t.id).textContent ?? ''
      if (costed.length < paid.length) expect(txt).toContain(`${costed.length} of ${paid.length} paid roles costed`)
      else expect(txt).not.toMatch(/roles costed/)
      const hc = list.map((r) => hcOf(r, 'launch', 'TG')).filter(Boolean).reduce((a, b) => add(a, b!), null as [number, number] | null)
      expect(txt).toContain(hc ? fmt(hc) : 'Headcount not set')
    }
  })

  it('RoleDetail of each shared role says "shared team figure (with <the others>)"; others do not', () => {
    for (const r of ROLES) {
      const c = render(<RolePanel role={r} desktop stage="launch" onClose={() => {}} />).container
      const gid = grpOf(r)
      if (gid) {
        const others = members(gid).filter((x) => x.id !== r.id).map((x) => x.name)
        expect(c.textContent, r.id).toContain(`Cost is a shared team figure (with ${others.join(', ')}); team totals count it once.`)
        // the role's own cost row is still its full figure, not a split share
        const m = (r.monthly_cost_inr as Record<Stage, { min: number; max: number }>).launch
        expect(c.querySelector('tr[aria-current="true"]')!.querySelectorAll('td')[1].textContent).toBe(formatMoney(m))
      } else expect(c.textContent, r.id).not.toContain('shared team figure')
      c.remove()
    }
  })
})

import { describe, expect, it } from 'vitest'
import { requirements } from '@/lib/data'
import type { Money, Requirement, StateCode } from '@/data/types'
import {
  AUTHORITY_GROUPS, UNCATEGORISED, YEAR_PHASES, authorityGroup, categoryOf, dedupe, filterRequirements, heaviestPenalties, rollupCosts,
  sortRequirements, totals, type AppliesTo, type Filters, type YearKey,
} from '@/lib/compliance'
import { ids, req } from './fixtures'

const idSet = (xs: Requirement[]) => new Set(ids(xs))
const intersect = (...sets: Set<string>[]) => [...sets[0]].filter((x) => sets.every((s) => s.has(x))).sort()

// Independent sum (does not call totals()).
function manualSum(items: Requirement[]) {
  const s = (pick: (r: Requirement) => Money) =>
    items.reduce((a, r) => { const m = pick(r); return m ? { min: a.min + m.min, max: a.max + m.max } : a }, { min: 0, max: 0 })
  const fee = s((r) => r.fee_inr)
  const pro = s((r) => r.pro_cost_inr)
  return {
    count: items.length,
    fee,
    pro,
    total: { min: fee.min + pro.min, max: fee.max + pro.max },
    unpriced: items.filter((r) => !r.fee_inr && !r.pro_cost_inr).length,
  }
}

// ---------------- dedupe ----------------
describe('dedupe', () => {
  it('empty in, empty out', () => expect(dedupe([])).toEqual([]))
  it('first occurrence wins and order is kept', () => {
    const a1 = req('a', { name: 'first' })
    const a2 = req('a', { name: 'second' })
    const out = dedupe([req('b'), a1, req('c'), a2, req('b')])
    expect(ids(out)).toEqual(['b', 'a', 'c'])
    expect(out[1]).toBe(a1)
  })
  it('real export has no duplicate after dedupe', () => {
    const d = dedupe(requirements)
    expect(new Set(ids(d)).size).toBe(d.length)
  })
})

// ---------------- AC: filters combine ----------------
describe('filterRequirements', () => {
  const items = [
    req('r1', { category: 'Finance', applies_to: 'party', states: ['TG'], name: 'Annual audit', authority: 'Income Tax Dept' }),
    req('r2', { category: 'Finance', applies_to: 'candidate', states: ['TG', 'AP'], name: 'Expense register' }),
    req('r3', { category: 'Media', applies_to: 'party', states: ['AP'], name: 'Ad pre-cert', form: 'MCMC-1' }),
    req('r4', { category: '', applies_to: 'office', states: [], name: 'Shop licence', due: 'Within 30 days' }),
    req('r5', { category: '  ', applies_to: 'party', states: ['TG'], name: 'Trust deed', legal_basis: ['Indian Trusts Act 1882'] }),
    req('r1', { name: 'duplicate r1 should vanish' }),
  ]

  it('no filters returns everything once (deduped)', () => {
    expect(ids(filterRequirements(items))).toEqual(['r1', 'r2', 'r3', 'r4', 'r5'])
    expect(ids(filterRequirements(items, {}))).toEqual(['r1', 'r2', 'r3', 'r4', 'r5'])
  })

  it('empty input', () => expect(filterRequirements([], { query: 'x', state: 'TG' })).toEqual([]))

  it('null filter values mean "all"', () => {
    const f: Filters = { category: null, appliesTo: null, state: null, phases: null, authorityGroup: null, penaltyOnly: false, query: '' }
    expect(filterRequirements(items, f)).toHaveLength(5)
    expect(filterRequirements(items, { phases: [] })).toHaveLength(5)
  })

  it('category is exact; empty/blank category maps to Uncategorised', () => {
    expect(ids(filterRequirements(items, { category: 'Finance' }))).toEqual(['r1', 'r2'])
    expect(ids(filterRequirements(items, { category: 'finance' }))).toEqual([])
    expect(ids(filterRequirements(items, { category: UNCATEGORISED }))).toEqual(['r4', 'r5'])
    expect(categoryOf(items[3])).toBe(UNCATEGORISED)
  })

  it('applies_to', () => {
    expect(ids(filterRequirements(items, { appliesTo: 'party' }))).toEqual(['r1', 'r3', 'r5'])
    expect(ids(filterRequirements(items, { appliesTo: 'office' }))).toEqual(['r4'])
  })

  it('state: items with no states apply to every state', () => {
    expect(ids(filterRequirements(items, { state: 'TG' }))).toEqual(['r1', 'r2', 'r4', 'r5'])
    expect(ids(filterRequirements(items, { state: 'AP' }))).toEqual(['r2', 'r3', 'r4'])
  })

  it('search is case-insensitive, trimmed, and covers name/form/authority/due/legal_basis', () => {
    expect(ids(filterRequirements(items, { query: '  AUDIT ' }))).toEqual(['r1'])
    expect(ids(filterRequirements(items, { query: 'mcmc-1' }))).toEqual(['r3'])
    expect(ids(filterRequirements(items, { query: 'income tax' }))).toEqual(['r1'])
    expect(ids(filterRequirements(items, { query: '30 days' }))).toEqual(['r4'])
    expect(ids(filterRequirements(items, { query: 'trusts act' }))).toEqual(['r5'])
    expect(ids(filterRequirements(items, { query: 'zzz-no-match' }))).toEqual([])
  })

  it('whitespace-only query is no filter', () => {
    expect(filterRequirements(items, { query: '   ' })).toHaveLength(5)
  })

  it('category AND applies_to AND state AND search all combine', () => {
    // 2x2x2x2 grid: only the item matching every dimension survives.
    const grid: Requirement[] = []
    for (const cat of ['Finance', 'Media'])
      for (const at of ['party', 'candidate'] as AppliesTo[])
        for (const st of [['TG'], ['AP']] as StateCode[][])
          for (const nm of ['needle form', 'other form'])
            grid.push(req(`${cat}-${at}-${st[0]}-${nm}`, { category: cat, applies_to: at, states: st, name: nm }))
    const out = filterRequirements(grid, { category: 'Finance', appliesTo: 'party', state: 'TG', query: 'needle' })
    expect(ids(out)).toEqual(['Finance-party-TG-needle form'])
    // Dropping any one filter widens the result to exactly 2.
    expect(filterRequirements(grid, { appliesTo: 'party', state: 'TG', query: 'needle' })).toHaveLength(2)
    expect(filterRequirements(grid, { category: 'Finance', state: 'TG', query: 'needle' })).toHaveLength(2)
    expect(filterRequirements(grid, { category: 'Finance', appliesTo: 'party', query: 'needle' })).toHaveLength(2)
    expect(filterRequirements(grid, { category: 'Finance', appliesTo: 'party', state: 'TG' })).toHaveLength(2)
  })

  it('phases, authorityGroup and penaltyOnly also AND in', () => {
    const xs = [
      req('p1', { phase: 'phase:c-election', authority: 'Returning Officer', penalty: { text: 'Disqualified', severity: 'disqualification' } }),
      req('p2', { phase: 'phase:c-election', authority: 'Returning Officer', penalty: null }),
      req('p3', { phase: 'phase:c-annual', authority: 'Returning Officer', penalty: { text: 'Fine', severity: 'fine' } }),
      req('p4', { phase: 'phase:c-election', authority: 'ECI', penalty: { text: 'Fine', severity: 'fine' } }),
      req('p5', { phase: 'phase:c-election', authority: 'Returning Officer', penalty: { text: '   ', severity: 'fine' } }),
    ]
    expect(ids(filterRequirements(xs, { phases: ['phase:c-election'], authorityGroup: 'DEO / RO', penaltyOnly: true }))).toEqual(['p1'])
  })

  it('real data: combined filter equals the intersection of single filters', () => {
    const all = dedupe(requirements)
    const cats = [...new Set(all.map(categoryOf))]
    const words = [...new Set(all.flatMap((r) => r.name.toLowerCase().split(/\W+/)).filter((w) => w.length > 3))].slice(0, 6)
    let checked = 0
    for (const category of cats)
      for (const appliesTo of ['party', 'candidate', 'office'] as AppliesTo[])
        for (const state of ['TG', 'AP'] as StateCode[])
          for (const query of ['', ...words]) {
            const got = ids(filterRequirements(all, { category, appliesTo, state, query })).sort()
            const want = intersect(
              idSet(filterRequirements(all, { category })),
              idSet(filterRequirements(all, { appliesTo })),
              idSet(filterRequirements(all, { state })),
              idSet(filterRequirements(all, { query })),
            )
            expect(got).toEqual(want)
            checked++
          }
    expect(checked).toBeGreaterThan(0)
  })
})

// ---------------- totals ----------------
describe('totals', () => {
  it('empty list gives zeroes', () => {
    expect(totals([])).toEqual({ count: 0, fee: { min: 0, max: 0 }, pro: { min: 0, max: 0 }, total: { min: 0, max: 0 }, unpriced: 0 })
  })
  it('null money is skipped and counted unpriced only if both are null', () => {
    const t = totals([
      req('a', { fee_inr: { min: 100, max: 200 }, pro_cost_inr: null }),
      req('b', { fee_inr: null, pro_cost_inr: { min: 1_00_000, max: 1_00_00_000 } }),
      req('c'),
      req('d', { fee_inr: { min: 0, max: 0 }, pro_cost_inr: null }), // zero is a price, not unpriced
    ])
    expect(t).toEqual({
      count: 4,
      fee: { min: 100, max: 200 },
      pro: { min: 1_00_000, max: 1_00_00_000 },
      total: { min: 1_00_100, max: 1_00_00_200 },
      unpriced: 1,
    })
  })
})

// ---------------- AC: roll-up ----------------
describe('rollupCosts', () => {
  const fx = [
    req('f', { phase: 'phase:c-formation', fee_inr: { min: 10_000, max: 10_000 } }),
    req('a', { phase: 'phase:c-annual', fee_inr: { min: 1, max: 2 }, pro_cost_inr: { min: 3, max: 4 } }),
    req('e', { phase: 'phase:c-election', pro_cost_inr: { min: 1_00_000, max: 5_00_000 } }),
    req('p', { phase: 'phase:c-polling' }),
    req('l', { phase: 'phase:c-local', fee_inr: { min: 7, max: 7 } }),
    req('x', { phase: 'phase:unknown', fee_inr: { min: 999, max: 999 } }),
    req('a', { phase: 'phase:c-local', fee_inr: { min: 5_000_000, max: 5_000_000 } }), // duplicate id: ignored
  ]

  it('each bucket equals the sum of its phase items (fixture)', () => {
    const r = rollupCosts(fx)
    const d = dedupe(fx)
    for (const k of Object.keys(YEAR_PHASES) as YearKey[]) {
      const want = manualSum(d.filter((q) => (YEAR_PHASES[k] as readonly string[]).includes(q.phase)))
      expect(r[k]).toEqual(want)
    }
    expect(ids(dedupe(fx).filter((q) => (YEAR_PHASES.formation as readonly string[]).includes(q.phase)))).toEqual(['f', 'a'])
    expect(r.formation.fee).toEqual({ min: 10_001, max: 10_002 })
    expect(r.annual.count).toBe(1)
    expect(r.election).toMatchObject({ count: 3, unpriced: 1, total: { min: 1_00_004, max: 5_00_006 } })
    expect(r.local).toMatchObject({ count: 1, fee: { min: 7, max: 7 } })
  })

  it('unknown phases fall in no bucket', () => {
    const r = rollupCosts([req('x', { phase: 'phase:unknown', fee_inr: { min: 1, max: 1 } })])
    for (const k of Object.keys(YEAR_PHASES) as YearKey[]) expect(r[k].count).toBe(0)
  })

  it('empty input gives four zero buckets', () => {
    const r = rollupCosts([])
    expect(Object.keys(r).sort()).toEqual(['annual', 'election', 'formation', 'local'])
    for (const k of Object.keys(r) as YearKey[]) expect(r[k]).toEqual(manualSum([]))
  })

  it('real data: every bucket equals the sum of the filtered items, for combined filters', () => {
    const all = dedupe(requirements)
    const cats = [null, ...new Set(all.map(categoryOf))]
    for (const category of cats)
      for (const appliesTo of [null, 'party', 'candidate', 'office'] as (AppliesTo | null)[])
        for (const state of [null, 'TG', 'AP'] as (StateCode | null)[])
          for (const query of ['', 'form', 'eci']) {
            const filtered = filterRequirements(all, { category, appliesTo, state, query })
            const r = rollupCosts(filtered)
            for (const k of Object.keys(YEAR_PHASES) as YearKey[]) {
              const want = manualSum(filtered.filter((q) => (YEAR_PHASES[k] as readonly string[]).includes(q.phase)))
              expect(r[k], `${k} ${category}/${appliesTo}/${state}/${query}`).toEqual(want)
            }
          }
  })
})

// ---------------- sort ----------------
describe('sortRequirements', () => {
  const xs = [
    req('c', { name: 'Charlie', fee_inr: { min: 300, max: 300 }, authority: 'ECI', due: 'b' }),
    req('a', { name: 'Alpha', fee_inr: null, authority: 'Returning Officer', due: 'a' }),
    req('b', { name: 'Bravo', fee_inr: { min: 100, max: 900 }, authority: 'Income Tax Dept', due: null as unknown as string }),
    req('d', { name: 'Delta', fee_inr: { min: 100, max: 100 }, authority: '', due: 'a' }),
  ]

  it('does not mutate the input', () => {
    const before = ids(xs)
    sortRequirements(xs, 'name', 'desc')
    expect(ids(xs)).toEqual(before)
  })
  it('name asc/desc', () => {
    expect(ids(sortRequirements(xs, 'name'))).toEqual(['a', 'b', 'c', 'd'])
    expect(ids(sortRequirements(xs, 'name', 'desc'))).toEqual(['d', 'c', 'b', 'a'])
  })
  it('fee asc: unpriced last, ties broken by name', () => {
    expect(ids(sortRequirements(xs, 'fee'))).toEqual(['b', 'd', 'c', 'a'])
  })
  it('due handles a null due without throwing; ties by name', () => {
    expect(ids(sortRequirements(xs, 'due'))).toEqual(['b', 'a', 'd', 'c'])
  })
  it('authority sorts by group label', () => {
    const out = sortRequirements(xs, 'authority').map((r) => authorityGroup(r.authority))
    expect(out).toEqual([...out].sort((p, q) => p.localeCompare(q)))
  })
  it('empty list', () => expect(sortRequirements([], 'fee')).toEqual([]))
})

// ---------------- penalties ----------------
describe('heaviestPenalties', () => {
  const xs = [
    req('fine-b', { name: 'B fine', penalty: { text: 'Rs 500', severity: 'fine' } }),
    req('dq', { name: 'Z dq', penalty: { text: 'Disqualified', severity: 'disqualification' } }),
    req('crim', { name: 'Crim', penalty: { text: 'Jail', severity: 'criminal' } }),
    req('fine-a', { name: 'A fine', penalty: { text: 'Rs 100', severity: 'fine' } }),
    req('none', { name: 'None', penalty: null }),
    req('blank', { name: 'Blank', penalty: { text: '  ', severity: 'disqualification' } }),
    req('dq', { name: 'dup dq', penalty: { text: 'x', severity: 'disqualification' } }),
  ]
  it('orders by severity then name, default n = 3', () => {
    expect(ids(heaviestPenalties(xs))).toEqual(['dq', 'crim', 'fine-a'])
  })
  it('n larger than the list returns all penalised items once; blank/null excluded', () => {
    expect(ids(heaviestPenalties(xs, 99))).toEqual(['dq', 'crim', 'fine-a', 'fine-b'])
  })
  it('n = 0 and empty input', () => {
    expect(heaviestPenalties(xs, 0)).toEqual([])
    expect(heaviestPenalties([])).toEqual([])
  })
})

// ---------------- authority ----------------
describe('authorityGroup', () => {
  it.each([
    [null, 'Not specified'],
    [undefined, 'Not specified'],
    ['', 'Not specified'],
    ['  ', 'Not specified'],
    ['Unspecified', 'Not specified'],
    ['UNSPECIFIED', 'Not specified'],
    ['ECI', 'ECI'],
    ['Election Commission of India', 'ECI'],
    ['CEO of HQ state / ECI', 'CEO'],
    ['Chief Electoral Officer', 'CEO'],
    ['DEO', 'DEO / RO'],
    ['RO/DEO', 'DEO / RO'],
    ['Returning Officer / Presiding Officer', 'DEO / RO'],
    ['District Election Officer', 'DEO / RO'],
    ['Telangana SEC', 'State Election Commission'],
    ['State Election Commission', 'State Election Commission'],
    ['Income Tax Dept', 'Income Tax'],
    ['Income-tax Department', 'Income Tax'],
    ['State-level MCMC', 'MCMC / media'],
    ['Data Protection Board of India', 'MCMC / media'],
    ['local police / district authority', 'Police'],
    ['EPFO', 'Labour & social security'],
    ['Telangana Labor Dept', 'Labour & social security'],
    ['GST Council/State GST', 'GST / state tax'],
    ['Commercial Taxes Dept Telangana', 'GST / state tax'],
    ['Trade Marks Registry', 'Other'],
  ])('%s -> %s', (input, want) => {
    expect(authorityGroup(input as string | null | undefined)).toBe(want)
  })

  it('real data: every authority maps to a declared group', () => {
    for (const r of requirements) expect(AUTHORITY_GROUPS as readonly string[]).toContain(authorityGroup(r.authority))
  })
})

import { describe, expect, it } from 'vitest'
import {
  assembly, bodies, cases, costs, expandIds, facts, factsBySection, formatINR, formatINRRange, formatMoney, getBody, getCase, getFact,
  getLesson, getPhase, getRequirement, getRole, getSource, getSourceOfFact, getThreshold, lessons, phases, requirements,
  requirementsByPhase, risks, roleChildren, rolePath, roleTree, roles, rootRole, slug, sources, thresholdValue, thresholds,
  thresholdsForPhase, tierCounts, type RoleNodeTree, type Threshold,
} from '@/lib/data'

const FACT_ID = /^WS\d+-\d+v?$/

// ---------------- AC: data integrity ----------------
describe('data integrity (real KG exports)', () => {
  it('every fact_ids / input_fact_ids / facts / ai.fact_ids entry resolves to a fact', () => {
    const collections: Record<string, { id?: string; sid?: string }[]> = {
      facts, sources, requirements, roles, phases, thresholds, bodies, cases, lessons, costs, risks,
    }
    const dangling: string[] = []
    for (const [name, xs] of Object.entries(collections)) {
      for (const x of xs as Record<string, unknown>[]) {
        const key = (x.id ?? x.sid) as string
        const refs = [
          ...((x.fact_ids as string[]) ?? []),
          ...((x.input_fact_ids as string[]) ?? []),
          ...(name === 'sources' ? ((x.facts as string[]) ?? []) : []),
          ...(((x.ai as { fact_ids?: string[] } | null)?.fact_ids) ?? []),
        ]
        for (const f of refs) if (!getFact(f)) dangling.push(`${name} ${key}: ${f}`)
      }
    }
    expect(dangling).toEqual([])
  })

  it('every fact points at a known source', () => {
    expect(facts.filter((f) => !getSource(f.sid)).map((f) => f.id)).toEqual([])
  })

  it('root role is role:president and is the only root', () => {
    expect(rootRole?.id).toBe('role:president')
    expect(roles.filter((r) => !r.reports_to).map((r) => r.id)).toEqual(['role:president'])
  })

  it('every role reaches role:president via reports_to (no cycles, no dangling parent)', () => {
    const bad: string[] = []
    for (const r of roles) {
      const seen = new Set<string>()
      let cur: string | null | undefined = r.id
      while (cur && !seen.has(cur)) {
        seen.add(cur)
        const node = getRole(cur)
        if (!node) break
        if (!node.reports_to) break
        cur = node.reports_to
      }
      if (cur !== 'role:president') bad.push(`${r.id} -> ${cur}`)
    }
    expect(bad).toEqual([])
  })

  it('fact ids in the export use the WSn-nnn form', () => {
    expect(facts.map((f) => f.id).filter((id) => !FACT_ID.test(id))).toEqual([])
  })
})

// ---------------- lookups ----------------
describe('lookups', () => {
  it('each getter returns the record for every known id', () => {
    for (const f of facts) expect(getFact(f.id)).toBe(f)
    for (const s of sources) expect(getSource(s.sid)).toBe(s)
    for (const r of roles) expect(getRole(r.id)).toBe(r)
    for (const q of requirements) expect(getRequirement(q.id)).toBe(q)
    for (const p of phases) expect(getPhase(p.id)).toBe(p)
    for (const b of bodies) expect(getBody(b.id)).toBe(b)
    for (const c of cases) expect(getCase(c.id)).toBe(c)
    for (const l of lessons) expect(getLesson(l.id)).toBe(l)
    for (const t of thresholds) expect(getThreshold(t.id)).toBe(t)
  })

  it('unknown and empty ids return undefined', () => {
    for (const get of [getFact, getSource, getRole, getRequirement, getPhase, getBody, getCase, getLesson, getThreshold, getSourceOfFact]) {
      expect(get('nope:does-not-exist')).toBeUndefined()
      expect(get('')).toBeUndefined()
    }
  })

  it('getSourceOfFact follows fact.sid', () => {
    for (const f of facts) expect(getSourceOfFact(f.id)?.sid).toBe(f.sid)
  })

  it('factsBySection partitions facts; unknown section is empty', () => {
    const secs = [...new Set(facts.map((f) => f.section))]
    expect(secs.reduce((n, s) => n + factsBySection(s).length, 0)).toBe(facts.length)
    expect(factsBySection('no-such-section')).toEqual([])
  })

  it('body:assembly is present', () => {
    expect(assembly?.id).toBe('body:assembly')
  })
})

// ---------------- AC: ids ----------------
describe('expandIds', () => {
  it('expands an inclusive range keeping zero padding', () => {
    expect(expandIds('WS1-049..051')).toEqual(['WS1-049', 'WS1-050', 'WS1-051'])
  })

  it('passes plain ids through and trims whitespace', () => {
    expect(expandIds('WS1-010')).toEqual(['WS1-010'])
    expect(expandIds('  WS1-010  ')).toEqual(['WS1-010'])
    expect(expandIds(' WS1-001..002 ')).toEqual(['WS1-001', 'WS1-002'])
    expect(expandIds('WS2-012v')).toEqual(['WS2-012v'])
  })

  it('empty array gives an empty list', () => {
    expect(expandIds([])).toEqual([])
  })

  it('single-element range (lo == hi)', () => {
    expect(expandIds('WS3-005..005')).toEqual(['WS3-005'])
  })

  it('range crossing a digit boundary keeps the start width', () => {
    expect(expandIds('WS1-098..101')).toEqual(['WS1-098', 'WS1-099', 'WS1-100', 'WS1-101'])
    expect(expandIds('WS1-9..11')).toEqual(['WS1-9', 'WS1-10', 'WS1-11'])
  })

  it('multi-digit workstreams (WS10+) expand', () => {
    expect(expandIds('WS10-031..032')).toEqual(['WS10-031', 'WS10-032'])
  })

  it('an array mixing ranges from several workstreams and plain ids keeps order', () => {
    expect(expandIds(['WS1-049..050', 'WS10-001..002', 'WS2-005'])).toEqual(['WS1-049', 'WS1-050', 'WS10-001', 'WS10-002', 'WS2-005'])
  })

  it('reversed range expands to the same ascending ids as the forward range', () => {
    expect(expandIds('WS1-051..049')).toEqual(['WS1-049', 'WS1-050', 'WS1-051'])
    expect(expandIds('WS1-051..049')).toEqual(expandIds('WS1-049..051'))
  })

  it('cross-workstream range returns exactly its two endpoints, never the raw string', () => {
    const out = expandIds('WS1-049..WS2-002')
    expect(out).toEqual(['WS1-049', 'WS2-002'])
    expect(out).not.toContain('WS1-049..WS2-002')
  })

  it('full-prefix same-workstream range "WS1-049..WS1-051" expands', () => {
    expect(expandIds('WS1-049..WS1-051')).toEqual(['WS1-049', 'WS1-050', 'WS1-051'])
  })
})

describe('slug', () => {
  it('maps KG ids to hash ids', () => {
    expect(slug('role:president')).toBe('role-president')
    expect(slug('req:a:b')).toBe('req-a-b')
    expect(slug('plain')).toBe('plain')
    expect(slug('')).toBe('')
  })

  it('is deterministic and idempotent', () => {
    for (const id of [...roles, ...requirements].map((x) => x.id)) {
      expect(slug(id)).toBe(slug(id))
      expect(slug(slug(id))).toBe(slug(id))
      expect(slug(id)).not.toContain(':')
    }
  })

  it('role and requirement slugs are unique, URL-safe and match the deep-link prefixes', () => {
    const all = [...roles, ...requirements].map((x) => slug(x.id))
    expect(new Set(all).size).toBe(all.length)
    for (const s of all) {
      expect(s).toMatch(/^(role|req)-[A-Za-z0-9._~-]+$/)
      expect(decodeURIComponent(encodeURIComponent(s))).toBe(s)
    }
  })
})

// ---------------- roles ----------------
describe('roleTree / rolePath / roleChildren', () => {
  const count = (n: RoleNodeTree): number => 1 + n.children.reduce((a, c) => a + count(c), 0)

  it('the default tree is rooted at the president and contains every role exactly once', () => {
    const t = roleTree()
    expect(t.role.id).toBe('role:president')
    const seen: string[] = []
    const walk = (n: RoleNodeTree) => (seen.push(n.role.id), n.children.forEach(walk))
    walk(t)
    expect(count(t)).toBe(roles.length)
    expect(new Set(seen).size).toBe(roles.length)
  })

  it('a subtree rooted at a leaf has no children', () => {
    const leaf = roles.find((r) => roleChildren(r.id).length === 0)!
    expect(roleTree(leaf.id)).toEqual({ role: leaf, children: [] })
  })

  it('roleChildren matches reports_to; unknown id has no children', () => {
    for (const r of roles) expect(roleChildren(r.id).every((c) => c.reports_to === r.id)).toBe(true)
    expect(roleChildren('role:nope')).toEqual([])
  })

  it('rolePath goes president -> ... -> role, each step a parent link', () => {
    for (const r of roles) {
      const p = rolePath(r.id)
      expect(p[0].id).toBe('role:president')
      expect(p[p.length - 1].id).toBe(r.id)
      for (let i = 1; i < p.length; i++) expect(p[i].reports_to).toBe(p[i - 1].id)
    }
    expect(rolePath('role:president').map((r) => r.id)).toEqual(['role:president'])
  })

  it('rolePath of an unknown id is empty', () => {
    expect(rolePath('role:nope')).toEqual([])
    expect(rolePath('')).toEqual([])
  })
})

// ---------------- AC: thresholds ----------------
describe('thresholdValue', () => {
  it('returns the per-state value', () => {
    const t = { value: { TG: 60, AP: 88 } } as unknown as Threshold
    expect(thresholdValue(t, 'TG')).toBe(60)
    expect(thresholdValue(t, 'AP')).toBe(88)
  })

  it('real thresholds: value is read per state and at least one differs TG vs AP', () => {
    for (const t of thresholds) {
      expect(thresholdValue(t, 'TG')).toBe(t.value.TG)
      expect(thresholdValue(t, 'AP')).toBe(t.value.AP)
    }
    expect(thresholds.some((t) => thresholdValue(t, 'TG') !== thresholdValue(t, 'AP'))).toBe(true)
  })

  it('seat-count thresholds tied to the assembly differ by state and match the assembly majority', () => {
    const maj = getThreshold('thr:majority')
    if (!maj) return
    expect(thresholdValue(maj, 'TG')).not.toBe(thresholdValue(maj, 'AP'))
    expect(thresholdValue(maj, 'TG')).toBe(assembly.majority.TG)
    expect(thresholdValue(maj, 'AP')).toBe(assembly.majority.AP)
  })

  it('every threshold has a value for both states', () => {
    for (const t of thresholds) {
      expect(t.value.TG).not.toBeUndefined()
      expect(t.value.AP).not.toBeUndefined()
    }
  })

  it('thresholdsForPhase of an unknown phase is empty', () => {
    expect(thresholdsForPhase('phase:nope')).toEqual([])
  })
})

// ---------------- trust ----------------
describe('tierCounts', () => {
  it('empty input gives zeros', () => {
    expect(tierCounts([])).toEqual({ A: 0, B: 0, C: 0 })
  })
  it('counts each tier', () => {
    expect(tierCounts([{ trust_tier: 'A' }, { trust_tier: 'C' }, { trust_tier: 'A' }])).toEqual({ A: 2, B: 0, C: 1 })
  })
  it('real sources and facts: counts add up to the length', () => {
    for (const xs of [sources, facts]) {
      const c = tierCounts(xs)
      expect(c.A + c.B + c.C).toBe(xs.length)
    }
  })
})

// ---------------- phases ----------------
describe('requirementsByPhase', () => {
  it('partitions requirements over the known phases', () => {
    const total = phases.reduce((n, p) => n + requirementsByPhase(p.id).length, 0)
    expect(total).toBe(requirements.length)
    for (const p of phases) expect(requirementsByPhase(p.id).every((q) => q.phase === p.id)).toBe(true)
  })
  it('unknown or empty phase gives []', () => {
    expect(requirementsByPhase('phase:nope')).toEqual([])
    expect(requirementsByPhase('')).toEqual([])
  })
})

// ---------------- AC: money ----------------
describe('formatINR', () => {
  it('below a lakh uses Indian grouping', () => {
    expect(formatINR(0)).toBe('Rs 0')
    expect(formatINR(999)).toBe('Rs 999')
    expect(formatINR(99_999)).toBe('Rs 99,999')
  })
  it('lakh boundary: 1,00,000 is "1 lakh"', () => {
    expect(formatINR(1_00_000)).toBe('Rs 1 lakh')
    expect(formatINR(1_50_000)).toBe('Rs 1.5 lakh')
  })
  it('just below a crore (99,99,999) is "Rs 1 crore": unit is chosen after rounding', () => {
    expect(formatINR(99_99_999)).toBe('Rs 1 crore')
  })
  it('crore boundary: 1,00,00,000 is "1 crore"', () => {
    expect(formatINR(1_00_00_000)).toBe('Rs 1 crore')
    expect(formatINR(1_23_45_678)).toBe('Rs 1.23 crore')
    expect(formatINR(1_00_00_00_000)).toBe('Rs 100 crore')
  })
  it('negative values keep the sign and unit', () => {
    expect(formatINR(-2_00_000)).toBe('Rs -2 lakh')
  })
})

describe('formatINRRange / formatMoney', () => {
  it('null money is "n/a"', () => {
    expect(formatMoney(null)).toBe('n/a')
  })
  it('min == max collapses to a single value', () => {
    expect(formatINRRange(5_00_000, 5_00_000)).toBe('Rs 5 lakh')
    expect(formatMoney({ min: 1_00_00_000, max: 1_00_00_000 })).toBe('Rs 1 crore')
    expect(formatMoney({ min: 0, max: 0 })).toBe('Rs 0')
    expect(formatMoney({ min: 99_999, max: 99_999 })).toBe('Rs 99,999')
  })
  it('same unit shares the unit name', () => {
    expect(formatINRRange(1_00_000, 5_00_000)).toBe('Rs 1-5 lakh')
    expect(formatINRRange(2_00_00_000, 5_00_00_000)).toBe('Rs 2-5 crore')
  })
  it('range across the lakh boundary', () => {
    expect(formatINRRange(99_999, 1_00_000)).toBe('Rs 99,999 - Rs 1 lakh')
    expect(formatINRRange(0, 1_00_000)).toBe('Rs 0 - Rs 1 lakh')
  })
  it('range across the crore boundary', () => {
    expect(formatINRRange(1_00_000, 1_00_00_000)).toBe('Rs 1 lakh - Rs 1 crore')
  })
  it('range endpoint 99,99,999 is shown as 1 crore (unit chosen after rounding)', () => {
    expect(formatINRRange(1_00_000, 99_99_999)).toBe('Rs 1 lakh - Rs 1 crore')
    // Both endpoints round to the same displayed value, so it collapses like min == max.
    expect(formatINRRange(99_99_999, 1_00_00_000)).toBe('Rs 1 crore')
  })
  it('real requirement money formats without NaN/undefined', () => {
    for (const q of requirements) {
      for (const m of [q.fee_inr, q.pro_cost_inr]) {
        const s = formatMoney(m)
        expect(s).not.toMatch(/NaN|undefined|Infinity/)
        if (m === null) expect(s).toBe('n/a')
      }
    }
  })
})

// Runs scripts/check-data.mjs as a subprocess. The script resolves its data dir relative to itself
// (../src/data), so each case copies it into a temp tree next to a (mutated) copy of the real data.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

const SITE = path.resolve(import.meta.dirname, '..')
const SCRIPT = path.join(SITE, 'scripts', 'check-data.mjs')
const DATA = path.join(SITE, 'src', 'data')
const NAMES = ['facts', 'sources', 'requirements', 'roles', 'phases', 'thresholds', 'bodies', 'cases', 'lessons', 'costs', 'risks'] as const
type Data = Record<(typeof NAMES)[number], Record<string, any>[]>

const temps: string[] = []
afterAll(() => temps.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))

const loadReal = (): Data => Object.fromEntries(NAMES.map((n) => [n, JSON.parse(fs.readFileSync(path.join(DATA, `${n}.json`), 'utf8'))])) as Data

function run(mutate?: (d: Data) => void, opts: { prefix?: string; skip?: string[] } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), opts.prefix ?? 'kp-check-'))
  temps.push(root)
  fs.mkdirSync(path.join(root, 'scripts'))
  fs.mkdirSync(path.join(root, 'src', 'data'), { recursive: true })
  fs.copyFileSync(SCRIPT, path.join(root, 'scripts', 'check-data.mjs'))
  const d = loadReal()
  mutate?.(d)
  for (const n of NAMES) if (!opts.skip?.includes(n)) fs.writeFileSync(path.join(root, 'src', 'data', `${n}.json`), JSON.stringify(d[n]))
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'check-data.mjs')], { encoding: 'utf8' })
  return { status: r.status, out: r.stdout + r.stderr }
}

const nonRoot = (d: Data) => d.roles.find((r) => r.reports_to)!

describe('check-data.mjs', () => {
  it('passes on the real data in place', () => {
    const r = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' })
    expect(r.stderr).toBe('')
    expect(r.status).toBe(0)
    expect(r.stdout).toMatch(/^check-data ok: \d+ facts, \d+ sources, \d+ requirements, \d+ roles/)
  })

  it('passes on an unmodified copy (path with spaces, Windows-safe)', () => {
    const r = run(undefined, { prefix: 'kp check data ' })
    expect(r.out).toMatch(/check-data ok/)
    expect(r.status).toBe(0)
  })

  it('empty fact_ids arrays are fine', () => {
    const r = run((d) => d.requirements.forEach((q) => (q.fact_ids = [])))
    expect(r.status).toBe(0)
  })

  it('rejects a dangling requirement fact_id', () => {
    const r = run((d) => d.requirements[0].fact_ids.push('WS99-999'))
    expect(r.status).toBe(1)
    expect(r.out).toContain('"WS99-999"')
  })

  it('rejects a dangling role ai.fact_id', () => {
    const r = run((d) => {
      const role = d.roles.find((x) => x.ai)
      if (!role) throw new Error('fixture needs a role with ai')
      role.ai.fact_ids.push('WS98-001')
    })
    expect(r.status).toBe(1)
    expect(r.out).toContain('ai.fact_ids: dangling "WS98-001"')
  })

  it('rejects a dangling input_fact_id on a cost', () => {
    const r = run((d) => (d.costs[0].input_fact_ids = [...(d.costs[0].input_fact_ids ?? []), 'WS97-001']))
    expect(r.status).toBe(1)
    expect(r.out).toContain('"WS97-001"')
  })

  it('rejects a dangling source fact list entry and a fact with an unknown sid', () => {
    const r = run((d) => {
      d.sources[0].facts.push('WS96-001')
      d.facts[0].sid = 'S-NOPE'
    })
    expect(r.status).toBe(1)
    expect(r.out).toContain('"WS96-001"')
    expect(r.out).toContain('"S-NOPE"')
  })

  it('rejects a dangling reports_to', () => {
    const r = run((d) => (nonRoot(d).reports_to = 'role:ghost'))
    expect(r.status).toBe(1)
    expect(r.out).toContain('"role:ghost"')
  })

  it('rejects two roots', () => {
    const r = run((d) => (nonRoot(d).reports_to = null))
    expect(r.status).toBe(1)
    expect(r.out).toContain('expected exactly one root')
  })

  it('rejects zero roots (president reports to a subordinate)', () => {
    const r = run((d) => {
      const pres = d.roles.find((x) => x.id === 'role:president')!
      pres.reports_to = nonRoot(d).id
    })
    expect(r.status).toBe(1)
    expect(r.out).toContain('expected exactly one root')
  })

  it('rejects a reports_to cycle that does not reach role:president', () => {
    const r = run((d) => {
      const kids = (id: string) => d.roles.filter((x) => x.reports_to === id)
      const leaf = d.roles.find((x) => x.reports_to && x.reports_to !== 'role:president' && kids(x.id).length === 0)
      if (!leaf) throw new Error('fixture needs a leaf below depth 1')
      const parent = d.roles.find((x) => x.id === leaf.reports_to)!
      parent.reports_to = leaf.id // parent <-> leaf; president is still the single root
    })
    expect(r.status).toBe(1)
  })

  it('rejects duplicate ids', () => {
    const r = run((d) => d.requirements.push({ ...d.requirements[0] }))
    expect(r.status).toBe(1)
    expect(r.out).toContain(`requirements: duplicate ${loadReal().requirements[0].id}`)
  })

  it('rejects an unknown trust tier', () => {
    const r = run((d) => (d.sources[0].trust_tier = 'D'))
    expect(r.status).toBe(1)
    expect(r.out).toContain('tier D')
  })

  it('rejects a requirement with an unknown phase or filer', () => {
    const r = run((d) => {
      d.requirements[0].phase = 'phase:nope'
      d.requirements[0].filed_by = ['role:nobody']
    })
    expect(r.status).toBe(1)
    expect(r.out).toContain('"phase:nope"')
    expect(r.out).toContain('"role:nobody"')
  })

  it('fails (non-zero) when a data file is missing', () => {
    const r = run(undefined, { skip: ['risks'] })
    expect(r.status).not.toBe(0)
  })
})

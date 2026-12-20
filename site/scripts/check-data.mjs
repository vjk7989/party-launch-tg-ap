import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data')
const load = (n) => JSON.parse(fs.readFileSync(path.join(dir, `${n}.json`), 'utf8'))
const D = Object.fromEntries(
  ['facts', 'sources', 'requirements', 'roles', 'phases', 'thresholds', 'bodies', 'cases', 'lessons', 'costs', 'risks'].map((n) => [n, load(n)]),
)
const ids = (n, key = 'id') => new Set(D[n].map((x) => x[key]))
const factIds = ids('facts')
const sourceIds = ids('sources', 'sid')
const roleIds = ids('roles')
const phaseIds = ids('phases')
const reqIds = ids('requirements')
const caseIds = ids('cases')
const lessonIds = ids('lessons')
const bodyIds = ids('bodies')

const errors = []
const need = (set, id, where) => {
  if (!set.has(id)) errors.push(`${where}: dangling "${id}"`)
}
for (const n of ['facts', 'sources', 'requirements', 'roles', 'phases', 'thresholds', 'bodies', 'cases', 'lessons', 'costs', 'risks']) {
  const key = n === 'sources' ? 'sid' : 'id'
  const seen = new Set()
  for (const x of D[n]) {
    if (seen.has(x[key])) errors.push(`${n}: duplicate ${x[key]}`)
    seen.add(x[key])
    for (const f of x.fact_ids ?? []) need(factIds, f, `${n} ${x[key]} fact_ids`)
    for (const f of x.input_fact_ids ?? []) need(factIds, f, `${n} ${x[key]} input_fact_ids`)
    for (const f of x.facts ?? []) need(factIds, f, `${n} ${x[key]} facts`)
    if (x.ai) for (const f of x.ai.fact_ids ?? []) need(factIds, f, `role ${x.id} ai.fact_ids`)
  }
}
for (const f of D.facts) need(sourceIds, f.sid, `fact ${f.id} sid`)
for (const r of D.roles) {
  if (r.reports_to) need(roleIds, r.reports_to, `role ${r.id} reports_to`)
  for (const q of r.requirement_ids ?? []) need(reqIds, q, `role ${r.id} requirement_ids`)
}
if (D.roles.filter((r) => !r.reports_to).length !== 1) errors.push('roles: expected exactly one root')
{
  const byRole = new Map(D.roles.map((r) => [r.id, r]))
  const stuck = []
  for (const r of D.roles) {
    const seen = new Set()
    let cur = r
    while (cur && cur.id !== 'role:president' && !seen.has(cur.id)) {
      seen.add(cur.id)
      cur = cur.reports_to ? byRole.get(cur.reports_to) : undefined
    }
    if (!cur || cur.id !== 'role:president') stuck.push(r.id)
  }
  if (stuck.length) errors.push(`roles: do not reach role:president via reports_to: ${stuck.join(', ')}`)
}
for (const q of D.requirements) {
  need(phaseIds, q.phase, `req ${q.id} phase`)
  for (const r of q.filed_by ?? []) need(roleIds, r, `req ${q.id} filed_by`)
}
for (const t of D.thresholds) {
  for (const p of t.unlocks ?? []) need(phaseIds, p, `threshold ${t.id} unlocks`)
  for (const b of t.applies_to ?? []) need(bodyIds, b, `threshold ${t.id} applies_to`)
}
for (const c of D.costs) need(phaseIds, c.phase, `cost ${c.id} phase`)
for (const c of D.cases) for (const l of c.lessons ?? []) need(lessonIds, l, `case ${c.id} lessons`)
for (const l of D.lessons) for (const c of l.case_ids ?? []) need(caseIds, c, `lesson ${l.id} case_ids`)
for (const s of D.sources) if (!['A', 'B', 'C'].includes(s.trust_tier)) errors.push(`source ${s.sid}: tier ${s.trust_tier}`)

if (errors.length) {
  console.error(`check-data: ${errors.length} problem(s)\n` + errors.slice(0, 50).join('\n'))
  process.exit(1)
}
console.log(`check-data ok: ${D.facts.length} facts, ${D.sources.length} sources, ${D.requirements.length} requirements, ${D.roles.length} roles`)

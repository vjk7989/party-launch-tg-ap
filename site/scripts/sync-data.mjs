import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const from = path.resolve(here, '..', '..', 'kg', 'exports')
const out = path.resolve(here, '..', 'src', 'data')
fs.mkdirSync(out, { recursive: true })

const files = fs.readdirSync(from).filter((f) => f.endsWith('.json'))
if (files.length === 0) throw new Error(`no exports found in ${from}`)
for (const f of files) fs.copyFileSync(path.join(from, f), path.join(out, f))

// PDF dossier copy + meta for hero/footer
const pdfSrc = path.resolve(here, '..', '..', 'dossier', 'Party-Dossier-TG-AP.pdf')
const pdfDst = path.resolve(here, '..', 'public', 'Party-Dossier-TG-AP.pdf')
fs.mkdirSync(path.dirname(pdfDst), { recursive: true })
fs.copyFileSync(pdfSrc, pdfDst)
const deckSrc = path.resolve(here, '..', '..', 'deck', 'Party-Pitch-TG-AP.pdf')
const deckDst = path.resolve(here, '..', 'public', 'Party-Pitch-TG-AP.pdf')
fs.copyFileSync(deckSrc, deckDst)
const deck_pages = (fs.readFileSync(deckDst).toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length
const facts = JSON.parse(fs.readFileSync(path.join(from, 'facts.json'), 'utf8'))
const sources = JSON.parse(fs.readFileSync(path.join(from, 'sources.json'), 'utf8'))
const as_of = facts.map((f) => f.accessed).filter(Boolean).sort().at(-1)
const reqPath = path.join(from, 'requirements.json')
const requirements = fs.existsSync(reqPath) ? JSON.parse(fs.readFileSync(reqPath, 'utf8')) : []
const weakPath = path.resolve(here, '..', '..', 'kg', 'weak-nodes.json')
const weak = fs.existsSync(weakPath) ? JSON.parse(fs.readFileSync(weakPath, 'utf8')) : []
const tally = (items, key, init) => {
  const o = Object.fromEntries(init.map((k) => [k, 0]))
  for (const x of items) {
    const k = key(x)
    o[k] = (o[k] ?? 0) + 1
  }
  return o
}
const tiers = tally(sources, (s) => s.trust_tier, ['A', 'B', 'C'])
const link_status = tally(sources, (s) => s.link_status || 'unchecked', ['ok', 'blocked', 'redirect', 'error', 'dead', 'unchecked', 'none'])
fs.writeFileSync(
  path.join(out, 'meta.json'),
  JSON.stringify(
    {
      pdf_bytes: fs.statSync(pdfDst).size,
      deck_bytes: fs.statSync(deckDst).size,
      deck_pages,
      as_of,
      facts: facts.length,
      sources: sources.length,
      requirements: requirements.length,
      tiers,
      link_status,
      weak_nodes: Array.isArray(weak) ? weak.length : Object.keys(weak).length,
      archived: sources.filter((s) => s.archive_url).length,
    },
    null,
    2,
  ) + '\n',
)

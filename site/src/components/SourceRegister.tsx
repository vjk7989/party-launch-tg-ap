import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, ExternalLink, Search } from 'lucide-react'
import { Batch } from '@/components/Batch'
import { ConfidenceBadge } from '@/components/ConfidenceBadge'
import { Expandable } from '@/components/Expandable'
import { FactChip } from '@/components/FactChip'
import { SectionHeader } from '@/components/SectionHeader'
import { TrustBadge } from '@/components/TrustBadge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { facts, formatFactValue, getFact, sources, tierCounts, type Source, type Tier } from '@/lib/data'

const PAGE = 25
const sel = 'min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring'

type Src = Source & { archive_url?: string; link_status?: string }
interface Row { s: Src; sections: string[]; opened: boolean; text: string }

const rows: Row[] = (sources as Src[]).map((s) => {
  const fs = s.facts.map((id) => getFact(id)).filter((f) => !!f)
  return {
    s,
    sections: [...new Set(fs.map((f) => f.section))],
    opened: fs.some((f) => f.opened),
    text: [s.title, s.publisher, s.domain, s.sid, ...fs.map((f) => `${f.id} ${f.claim}`)].join(' ').toLowerCase(),
  }
})
type Sort = 'trust' | 'cited' | 'az'
const RANK: Record<Tier, number> = { A: 0, B: 1, C: 2 }
const az = (a: Row, b: Row) => a.s.title.localeCompare(b.s.title)
const SORTS: Record<Sort, (a: Row, b: Row) => number> = {
  trust: (a, b) => RANK[a.s.trust_tier] - RANK[b.s.trust_tier] || b.s.facts.length - a.s.facts.length || az(a, b),
  cited: (a, b) => b.s.facts.length - a.s.facts.length || az(a, b),
  az,
}

function SourceLinks({ s }: { s: Src }) {
  const cls = 'inline-flex items-center gap-1 text-sm text-primary underline-offset-2 hover:underline'
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
      <a href={s.url} target="_blank" rel="noopener noreferrer" className={cls}>Open source <ExternalLink className="size-3.5" aria-hidden /></a>
      {s.archive_url && <a href={s.archive_url} target="_blank" rel="noopener noreferrer" className={cls}>Archived copy <ExternalLink className="size-3.5" aria-hidden /></a>}
      {s.link_status === 'blocked' && <span className="text-xs text-muted-foreground">site blocks automated checks</span>}
    </p>
  )
}

function FactList({ s }: { s: Src }) {
  return (
    <ul className="space-y-2">
      {s.facts.map((id) => {
        const f = getFact(id)
        if (!f) return null
        return (
          <li key={id} className="flex flex-wrap items-start gap-2 text-sm">
            <FactChip ids={id} />
            <span className="min-w-0 flex-1">{f.claim} <strong className="tabular-nums">{formatFactValue(f)}</strong></span>
            <ConfidenceBadge level={f.confidence} />
          </li>
        )
      })}
    </ul>
  )
}

const titleBtn = 'rounded-md text-left hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring'

function SourceDetail({ s, onClose, opener }: { s: Src | null; onClose: () => void; opener: { current: HTMLElement | null } }) {
  return (
    <Dialog open={!!s} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent onCloseAutoFocus={(e) => { e.preventDefault(); opener.current?.focus() }} className="max-h-[88vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
        {s && (
          <>
            <DialogTitle className="leading-snug">{s.title}</DialogTitle>
            <DialogDescription>{s.publisher} · {s.domain}</DialogDescription>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Type</dt><dd>{s.type}</dd>
              <dt className="text-muted-foreground">Trust tier</dt><dd><TrustBadge tier={s.trust_tier} /><p className="mt-1 text-xs text-muted-foreground">{s.trust_reason}</p></dd>
              <dt className="text-muted-foreground">Link status</dt><dd>{s.link_status ?? 'not checked'}</dd>
            </dl>
            <SourceLinks s={s} />
            <div>
              <h4 className="text-sm font-semibold">Facts citing this source ({s.facts.length})</h4>
              <div className="mt-2"><FactList s={s} /></div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

const SECTIONS = [...new Set(facts.map((f) => f.section))].sort()
const TYPES = [...new Set(sources.map((s) => s.type))].sort()

export default function SourceRegister() {
  const [q, setQ] = useState('')
  const [tier, setTier] = useState<'all' | Tier>('all')
  const [type, setType] = useState('all')
  const [section, setSection] = useState('all')
  const [opened, setOpened] = useState<'all' | 'opened' | 'snippet'>('all')
  const [sort, setSort] = useState<Sort>('trust')
  const [page, setPage] = useState(0)
  const [open, setOpen] = useState<string | null>(null)
  const [detail, setDetail] = useState<Src | null>(null)
  const opener = useRef<HTMLElement | null>(null)

  const filtered = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean)
    return rows.filter((r) =>
      (tier === 'all' || r.s.trust_tier === tier) &&
      (type === 'all' || r.s.type === type) &&
      (section === 'all' || r.sections.includes(section)) &&
      (opened === 'all' || (opened === 'opened') === r.opened) &&
      terms.every((t) => r.text.includes(t)),
    ).sort(SORTS[sort])
  }, [q, tier, type, section, opened, sort])

  useEffect(() => setPage(0), [q, tier, type, section, opened, sort])

  // The export hook gets every row, not just the visible page.
  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent<{ setRows?: (sel: string, rows: unknown[]) => void }>).detail
      d?.setRows?.('#sources-table', rows.map(({ s, sections, opened: o }) => ({
        sid: s.sid, title: s.title, publisher: s.publisher, domain: s.domain, type: s.type, tier: s.trust_tier,
        reason: s.trust_reason, sections: sections.join('; '), opened: o ? 'opened' : 'snippet', facts: s.facts.length, url: s.url,
      })))
    }
    window.addEventListener('claude:export', h)
    return () => window.removeEventListener('claude:export', h)
  }, [])

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE))
  const cur = Math.min(page, pages - 1)
  const visible = filtered.slice(cur * PAGE, cur * PAGE + PAGE)
  const counts = tierCounts(sources)
  const factTotal = filtered.reduce((n, r) => n + r.s.facts.length, 0)

  return (
    <section id="sources" className="scroll-mt-16 py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <SectionHeader id="sources" eyebrow="Sources" title="Sources and facts" lede={`Every figure on this page traces to one of ${sources.length} sources and ${facts.length} facts. Search, filter, and open a row to see its facts.`} />
        <div className="mb-4 flex flex-wrap items-center gap-2" aria-label="Sources by trust tier">
          {(['A', 'B', 'C'] as const).map((t) => (
            <span key={t} className="inline-flex items-center gap-2"><TrustBadge tier={t} /><span className="text-sm font-semibold tabular-nums">{counts[t]}</span></span>
          ))}
        </div>
        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-6">
          <label className="relative lg:col-span-2">
            <span className="sr-only">Search sources and facts</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, publisher, fact id or claim" className="min-h-11 rounded-xl pl-9" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">Trust tier
            <select className={sel} value={tier} onChange={(e) => setTier(e.target.value as typeof tier)}>
              <option value="all">All tiers</option><option value="A">A</option><option value="B">B</option><option value="C">C</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">Source type
            <select className={sel} value={type} onChange={(e) => setType(e.target.value)}>
              <option value="all">All types</option>{TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">Section
            <select className={sel} value={section} onChange={(e) => setSection(e.target.value)}>
              <option value="all">All sections</option>{SECTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">Page read
            <select className={sel} value={opened} onChange={(e) => setOpened(e.target.value as typeof opened)}>
              <option value="all">Opened or snippet</option><option value="opened">Page opened</option><option value="snippet">Search snippet only</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">Sort
            <select className={sel} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="trust">Trust</option><option value="cited">Most cited</option><option value="az">A-Z</option>
            </select>
          </label>
        </div>
        <p className="mb-2 text-sm text-muted-foreground" role="status" aria-live="polite">{filtered.length} of {sources.length} sources, {factTotal} facts</p>
        <Expandable title="Source register" description={`${filtered.length} sources, all columns`} placement="above" className="mt-12" render={(mode) => mode === 'full' ? (
          <div className="overflow-x-auto rounded-2xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Source</TableHead><TableHead>Publisher</TableHead><TableHead>Type</TableHead><TableHead>Trust</TableHead><TableHead>Link status</TableHead><TableHead>Archive</TableHead><TableHead className="text-right">Facts</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map(({ s, opened: o }) => (
                  <TableRow key={s.sid} className="align-top">
                    <TableCell className="max-w-md whitespace-normal">
                      <button type="button" onClick={(e) => { opener.current = e.currentTarget; setDetail(s) }} aria-haspopup="dialog" className={titleBtn}>{s.title}</button>
                      <p className="text-xs text-muted-foreground">{s.domain} · {o ? 'page opened' : 'snippet only'}</p>
                    </TableCell>
                    <TableCell className="whitespace-normal">{s.publisher}</TableCell>
                    <TableCell>{s.type}</TableCell>
                    <TableCell className="max-w-xs whitespace-normal"><TrustBadge tier={s.trust_tier} /><p className="mt-1 text-xs text-muted-foreground">{s.trust_reason}</p></TableCell>
                    <TableCell>{s.link_status ?? 'not checked'}</TableCell>
                    <TableCell>{s.archive_url ? <a href={s.archive_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">Archived <ExternalLink className="size-3.5" aria-hidden /></a> : 'none'}</TableCell>
                    <TableCell className="text-right tabular-nums">{s.facts.length}</TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 && <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">No sources match.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </div>
        ) : (
          <>
        <Batch as="ul" key={cur} suffix="on this page" className="space-y-3 md:hidden">
          {visible.map(({ s, opened: o }) => {
            const isOpen = open === s.sid
            return (
              <li key={s.sid} className="rounded-2xl border bg-card p-4">
                <p className="font-semibold"><button type="button" onClick={(e) => { opener.current = e.currentTarget; setDetail(s) }} aria-haspopup="dialog" className={titleBtn}>{s.title}</button></p>
                <p className="text-xs text-muted-foreground">{s.publisher} · {s.domain} · {o ? 'page opened' : 'snippet only'}</p>
                <p className="mt-2 text-sm">{s.type}</p>
                <div className="mt-2"><TrustBadge tier={s.trust_tier} /><p className="mt-1 text-xs text-muted-foreground">{s.trust_reason}</p></div>
                <SourceLinks s={s} />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-sm tabular-nums">{s.facts.length} {s.facts.length === 1 ? 'fact' : 'facts'}</span>
                  <button type="button" aria-expanded={isOpen} aria-controls={`srcm-${s.sid}`} onClick={() => setOpen(isOpen ? null : s.sid)} className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
                    {isOpen ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}{isOpen ? 'Hide facts' : 'Show facts'}
                  </button>
                </div>
                {isOpen && <div id={`srcm-${s.sid}`} className="mt-2 border-t pt-3"><FactList s={s} /></div>}
              </li>
            )
          })}
          {visible.length === 0 && <li className="rounded-2xl border bg-card py-8 text-center text-sm text-muted-foreground">No sources match. Clear a filter or shorten the search.</li>}
        </Batch>
        <div className="hidden overflow-x-auto rounded-2xl border bg-card md:block">
          <Table id="sources-table">
            <TableHeader>
              <TableRow>
                <TableHead className="w-10"><span className="sr-only">Expand</span></TableHead>
                <TableHead>Source</TableHead><TableHead>Type</TableHead><TableHead>Trust</TableHead><TableHead className="text-right">Facts</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map(({ s, opened: o }) => {
                const isOpen = open === s.sid
                return (
                  <Fragment key={s.sid}>
                    <TableRow>
                      <TableCell>
                        <button type="button" aria-expanded={isOpen} aria-controls={`src-${s.sid}`} aria-label={`${isOpen ? 'Hide' : 'Show'} facts of ${s.title}`} onClick={() => setOpen(isOpen ? null : s.sid)} className="inline-flex size-11 items-center justify-center rounded-xl hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
                          {isOpen ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                        </button>
                      </TableCell>
                      <TableCell className="max-w-md whitespace-normal">
                        <p className="font-semibold"><button type="button" onClick={(e) => { opener.current = e.currentTarget; setDetail(s) }} aria-haspopup="dialog" title="Open source detail" className={titleBtn}>{s.title}</button></p>
                        <p className="text-xs text-muted-foreground">{s.publisher} · {s.domain} · {o ? 'page opened' : 'snippet only'}</p>
                        <SourceLinks s={s} />
                      </TableCell>
                      <TableCell>{s.type}</TableCell>
                      <TableCell className="max-w-xs whitespace-normal">
                        <TrustBadge tier={s.trust_tier} />
                        <p className="mt-1 text-xs text-muted-foreground">{s.trust_reason}</p>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{s.facts.length}</TableCell>
                    </TableRow>
                    {isOpen && (
                      <TableRow id={`src-${s.sid}`} className="bg-muted/40">
                        <TableCell />
                        <TableCell colSpan={4} className="whitespace-normal">
                          <FactList s={s} />
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                )
              })}
              {visible.length === 0 && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No sources match. Clear a filter or shorten the search.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>
          </>
        )} />
        <nav aria-label="Register pages" className="mt-4 flex items-center justify-between gap-2">
          <Button variant="outline" className="min-h-11 rounded-xl" disabled={cur === 0} onClick={() => setPage(cur - 1)}>Previous</Button>
          <span className="text-sm tabular-nums text-muted-foreground">Page {cur + 1} of {pages}</span>
          <Button variant="outline" className="min-h-11 rounded-xl" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Next</Button>
        </nav>
      </div>
      <SourceDetail s={detail} onClose={() => setDetail(null)} opener={opener} />
    </section>
  )
}

import { Info, TriangleAlert } from 'lucide-react'
import { BentoGrid, SPAN } from '@/components/BentoGrid'
import { ConfidenceBadge, type ConfidenceKind } from '@/components/ConfidenceBadge'
import { DetailCard, factDetail } from '@/components/DetailDialog'
import { Expandable } from '@/components/Expandable'
import { FactChip } from '@/components/FactChip'
import { SectionHeader } from '@/components/SectionHeader'
import { StatTile } from '@/components/StatTile'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAppState } from '@/hooks/useAppState'
import { costs, formatFactValue, formatINRRange, getFact, getPhase, risks, type Fact, type PenaltySeverity, type StateCode } from '@/lib/data'

const TILE = `${SPAN.md} rounded-2xl border bg-card p-5 text-card-foreground shadow-card dark:shadow-none md:p-6`
const fmt = (f: Fact | undefined) => (f ? formatFactValue(f) : '')
const v = (id: string) => fmt(getFact(id))
const n = (id: string) => Number(getFact(id)?.value).toLocaleString('en-IN', { maximumFractionDigits: 2 })

// ---- log scale: Rs 1 lakh to Rs 10,000 crore ----
const LOG_MIN = 5
const LOG_MAX = 11
const pos = (x: number) => ((Math.log10(x) - LOG_MIN) / (LOG_MAX - LOG_MIN)) * 100
const TICKS = [1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11]
const tickLabel = (x: number) => (x >= 1e7 ? `${(x / 1e7).toLocaleString('en-IN')} cr` : `${x / 1e5} lakh`)
const tickFull = (x: number) => (x >= 1e7 ? `${(x / 1e7).toLocaleString('en-IN')} crore` : `${x / 1e5} lakh`)
const tickShort = (x: number) => (x >= 1e7 ? `${(x / 1e7).toLocaleString('en-IN')}cr` : `${x / 1e5}L`)
const COST_ORDER = ['cost:register', 'cost:symbol', 'cost:recognition', 'cost:power', 'cost:c-formation', 'cost:c-annual', 'cost:c-election']

function CostBars({ mode = 'inline' }: { mode?: 'inline' | 'full' }) {
  const full = mode === 'full'
  const rows = COST_ORDER.map((id) => costs.find((c) => c.id === id)).filter((c) => !!c)
  const opposition = getPhase('phase:opposition')
  // The opposition phase has no cost record; it sits between "first election" and "win power" as "not estimated".
  const at = rows.findIndex((c) => c.id === 'cost:power')
  const items: { key: string; name: string; range?: string; c?: (typeof rows)[number] }[] = rows.map((c) => ({
    key: c.id, name: getPhase(c.phase)?.name ?? c.label, range: formatINRRange(c.min_inr, c.max_inr), c,
  }))
  if (opposition) items.splice(at < 0 ? items.length : at, 0, { key: opposition.id, name: opposition.name })
  return (
    <div className={full ? '' : 'rounded-3xl border bg-card p-5 shadow-card dark:shadow-none md:p-6'}>
      {!full && <h3 className="pr-10 text-h3 font-semibold">Cost ranges by phase, on a log scale</h3>}
      <p className={full ? 'max-w-[68ch] text-sm text-muted-foreground' : 'mt-1 max-w-[68ch] text-sm text-muted-foreground'}>Each gridline is ten times the one before, so a bar twice as long is not twice the money. All ranges are estimates built from the cited facts.</p>
      <div className="mt-5">
        <div className="relative mb-1 h-5 text-[10px] text-muted-foreground sm:text-xs md:ml-[13.75rem] md:mr-[7.75rem]" aria-hidden>
          {TICKS.map((t) => (
            <span key={t} className="absolute whitespace-nowrap tabular-nums" style={{ left: `${pos(t)}%`, translate: `-${pos(t)}% 0` }}>
              {full ? tickFull(t) : <><span className="sm:hidden">{tickShort(t)}</span><span className="hidden sm:inline">{tickLabel(t)}</span></>}
            </span>
          ))}
        </div>
        <ul className={full ? 'space-y-6' : 'space-y-4 md:space-y-3'}>
          {items.map(({ key, name, range, c }) => (
            <li key={key} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 md:grid-cols-[13rem_1fr_7rem]">
              <div>
                <p className="text-sm font-semibold">{name}</p>
                <p className={`text-xs tabular-nums text-muted-foreground ${range ? '' : 'italic'}`}>{range ?? 'not estimated'}</p>
              </div>
              <div className="flex items-center justify-end gap-1 md:col-start-3 md:row-start-1">{c && <FactChip ids={c.fact_ids} />}</div>
              {c ? (
                <div className={`relative col-span-2 ${full ? 'h-10' : 'h-7'} md:col-span-1 md:col-start-2 md:row-start-1`} role="img" aria-label={`${name}: ${range}, estimate`}>
                  {TICKS.map((t) => (
                    <span key={t} className="absolute inset-y-0 w-px bg-border" style={{ left: `${pos(t)}%` }} aria-hidden />
                  ))}
                  <span
                    className={`absolute rounded-full bg-primary ${full ? 'top-1.5 h-7' : 'top-1 h-5'}`}
                    style={{ left: `${pos(c.min_inr)}%`, width: `${Math.max(pos(c.max_inr) - pos(c.min_inr), 1.5)}%` }}
                  />
                </div>
              ) : (
                <div className="col-span-2 flex h-7 items-center rounded-full border border-dashed px-3 text-xs italic text-muted-foreground md:col-span-1 md:col-start-2 md:row-start-1">No cost estimate for this phase</div>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <ConfidenceBadge kind="estimate" />
        Compliance rows are the cost of forms, audits and legal work only, not of campaigning.
      </div>
    </div>
  )
}

const BENCH: Record<StateCode, string[]> = {
  TG: ['WS5-007', 'WS5-013', 'WS5-019', 'WS5-024', 'WS5-033'],
  AP: ['WS5-005', 'WS5-011', 'WS5-012', 'WS5-027', 'WS5-031', 'WS5-032'],
}
const BENCH_COMMON = ['WS5-021', 'WS5-022']
const KIND: Record<string, ConfidenceKind | undefined> = { 'WS5-024': 'reported', 'WS5-027': 'reported' }

function Costs() {
  const [state] = useAppState()
  const ids = [...BENCH[state], ...BENCH_COMMON]
  return (
    <section id="costs" className="scroll-mt-16 py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <SectionHeader id="costs" eyebrow="Costs" title="Cost model by phase" lede="Registering is cheap. Running a state organisation costs crores a year. Competing for a majority is a different order of magnitude." />
        <Expandable title="Cost ranges by phase, on a log scale" description="Each gridline is ten times the one before. All ranges are estimates built from the cited facts." render={(m) => <CostBars mode={m} />} />
        <h3 className="mb-1 mt-12 text-h3 font-semibold">Three numbers people confuse</h3>
        <p className="mb-4 max-w-[68ch] text-sm text-muted-foreground">Election spending is quoted at three different levels. They measure different things and cannot be compared directly.</p>
        <Expandable title="Three numbers people confuse" description="Election spending quoted at three different levels." className="pt-10">
        <BentoGrid>
          <DetailCard className={TILE} detail={factDetail('All actors (CMS estimate)', ['WS5-001', 'WS5-008'], 'Lok Sabha 2024 spending by all actors, estimated by the Centre for Media Studies.', 'Three numbers')}>
            <Badge variant="secondary" className="w-fit rounded-full">1 · All actors (CMS estimate)</Badge>
            <p className="text-3xl font-extrabold tabular-nums">{v('WS5-008')}</p>
            <p className="text-sm text-muted-foreground">Lok Sabha 2024, estimated by the Centre for Media Studies. The 2019 estimate was {v('WS5-001')}. Includes unreported and informal spending.</p>
            <div className="mt-auto flex justify-end gap-1"><FactChip ids={['WS5-001', 'WS5-008']} /></div>
          </DetailCard>
          <DetailCard className={TILE} detail={factDetail('Party-declared spending', ['WS5-009', 'WS5-010'], 'Declared by 32 parties for 2024.', 'Three numbers')}>
            <Badge variant="secondary" className="w-fit rounded-full">2 · Party-declared</Badge>
            <p className="text-3xl font-extrabold tabular-nums">{v('WS5-009')}</p>
            <p className="text-sm text-muted-foreground">Declared by 32 parties for 2024, roughly {v('WS5-010')} of the CMS figure.</p>
            <div className="mt-auto flex justify-end"><FactChip ids={['WS5-009', 'WS5-010']} /></div>
          </DetailCard>
          <DetailCard className={TILE} detail={factDetail('Candidate-declared spending cap', ['WS5-021', 'WS5-026'], 'The legal cap per candidate, and what marquee candidates declared.', 'Three numbers')}>
            <Badge variant="secondary" className="w-fit rounded-full">3 · Candidate-declared</Badge>
            <p className="text-3xl font-extrabold tabular-nums">{v('WS5-021')}</p>
            <p className="text-sm text-muted-foreground">The legal cap per candidate (Lok Sabha; Assembly). Marquee candidates in Kamareddy declared far less than the Assembly cap ({v('WS5-026')}). Reported real campaign costs are much higher.</p>
            <div className="mt-auto flex justify-end"><FactChip ids={['WS5-021', 'WS5-026']} /></div>
          </DetailCard>
        </BentoGrid>
        </Expandable>
        <h3 className="mb-3 mt-12 text-h3 font-semibold">{state === 'TG' ? 'Telangana' : 'Andhra Pradesh'} benchmarks</h3>
        <Expandable title={`${state === 'TG' ? 'Telangana' : 'Andhra Pradesh'} benchmarks`} placement="above">
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow><TableHead>Benchmark</TableHead><TableHead>Value</TableHead><TableHead>Basis</TableHead><TableHead className="text-right">Source</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {ids.map((id) => {
                const f = getFact(id)
                if (!f) return null
                return (
                  <TableRow key={id}>
                    <TableCell className="max-w-md whitespace-normal">{f.claim}</TableCell>
                    <TableCell className="whitespace-normal font-semibold tabular-nums">{fmt(f)}</TableCell>
                    <TableCell><ConfidenceBadge level={f.confidence} kind={KIND[id]} /></TableCell>
                    <TableCell className="text-right"><FactChip ids={id} /></TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
        </Expandable>
      <Consultancy />
      </div>
    </section>
  )
}

// ---- political consultancy fees ----
const FEES: { id: string; who: string; kind: ConfidenceKind }[] = [
  { id: 'WS4-022', who: 'I-PAC, paid by YSRCP (2019)', kind: 'reported' },
  { id: 'WS4-022v', who: 'YSRCP audit, consultancy category (2019-20)', kind: 'reported' },
  { id: 'WS4-023', who: 'I-PAC share of YSRCP declared spend', kind: 'estimate' },
  { id: 'WS4-024', who: 'Prashant Kishor, stated minimum fee (2024)', kind: 'reported' },
  { id: 'WS4-027', who: 'Consultancy market and contract sizes', kind: 'estimate' },
  { id: 'WS4-028', who: 'Inclusive Minds team size', kind: 'reported' },
]

function Consultancy() {
  return (
    <div className="mt-12">
      <h3 className="mb-1 text-h3 font-semibold">Political consultancy fees</h3>
      <p className="mb-4 max-w-[68ch] text-sm text-muted-foreground">What professional campaign firms are reported to charge. Figures come from press reports, party filings as reported, or the consultant's own statement. They are not audited price lists.</p>
      <Expandable title="Political consultancy fees" placement="above">
      <div className="hidden overflow-x-auto rounded-2xl border bg-card sm:block">
        <Table>
          <TableHeader>
            <TableRow><TableHead>Who</TableHead><TableHead>Figure</TableHead><TableHead>Basis</TableHead><TableHead className="text-right">Source</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {FEES.map(({ id, who, kind }) => {
              const f = getFact(id)
              if (!f) return null
              return (
                <TableRow key={id}>
                  <TableCell className="max-w-xs whitespace-normal"><p className="font-semibold">{who}</p><p className="text-sm text-muted-foreground">{f.claim}</p></TableCell>
                  <TableCell className="whitespace-normal font-semibold tabular-nums">{fmt(f)}</TableCell>
                  <TableCell><ConfidenceBadge level={f.confidence} kind={kind} /></TableCell>
                  <TableCell className="text-right"><FactChip ids={id} /></TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      <ul className="grid gap-3 sm:hidden">
        {FEES.map(({ id, who, kind }) => {
          const f = getFact(id)
          if (!f) return null
          return (
            <li key={id} className="flex flex-col gap-2 rounded-2xl border bg-card p-4 shadow-card dark:shadow-none">
              <p className="font-semibold">{who}</p>
              <p className="text-lg font-extrabold tabular-nums">{fmt(f)}</p>
              <p className="text-sm text-muted-foreground">{f.claim}</p>
              <div className="flex items-center justify-between gap-2"><ConfidenceBadge level={f.confidence} kind={kind} /><FactChip ids={id} /></div>
            </li>
          )
        })}
      </ul>
      </Expandable>
    </div>
  )
}

// ---- risk ----
const SEVERITY: Record<PenaltySeverity, string> = {
  disqualification: 'Disqualification',
  criminal: 'Criminal',
  'loss-of-benefit': 'Loss of benefit',
  fine: 'Fine',
  delay: 'Delay',
}

const CLAIMS: { id: string; kind: ConfidenceKind }[] = [
  { id: 'WS7-024', kind: 'reported' },
  { id: 'WS7-027', kind: 'reported' },
  { id: 'WS7-028', kind: 'reported' },
  { id: 'WS7-025', kind: 'allegation' },
  { id: 'WS7-029', kind: 'allegation' },
  { id: 'WS7-030', kind: 'allegation' },
]

function Risk() {
  const [state] = useAppState()
  const st = state === 'TG' ? { cash: 'WS7-010', name: 'Telangana' } : { cash: 'WS7-009', name: 'Andhra Pradesh' }
  return (
    <section id="risk" className="scroll-mt-16 py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <SectionHeader id="risk" eyebrow="Risk" title="Illegal spending: the record and the law" lede="What enforcement agencies seized, what has been claimed about cash for votes, and what the law says about it." />
        <div role="note" className="mb-6 flex gap-3 rounded-2xl border border-warn/50 bg-warn/10 p-4 text-sm">
          <Info className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden />
          <p><strong>Documented risk, not guidance.</strong> This section records what is public about seizures, claims and penalties. It does not suggest that any party or person did, or should, break the law. Allegations and press reports are labelled as such and are not findings.</p>
        </div>
        <h3 className="mb-3 text-h3 font-semibold">Seizures recorded by the Election Commission</h3>
        <Expandable title="Seizures recorded by the Election Commission" className="pt-10">
        <BentoGrid>
          <StatTile label="All of India, Lok Sabha 2024" value={n('WS7-001')} unit="INR crore" factIds="WS7-001" size="md">Drugs were the largest category: {v('WS7-004')}</StatTile>
          <StatTile label="Cash seized, all of India, 2024" value={n('WS7-002')} unit="INR crore" factIds="WS7-002" size="md" />
          <StatTile label={`${st.name} seizures, Mar-May 2024`} value={n(st.cash)} unit="INR crore" factIds={st.cash} size="md" tone="feature">Official election seizure system, to 18 May 2024</StatTile>
        </BentoGrid>
        </Expandable>
        <h3 className="mb-1 mt-12 text-h3 font-semibold">Cash-per-vote and spending claims</h3>
        <p className="mb-4 max-w-[68ch] text-sm text-muted-foreground">Each item is a press report or a claim by an interested party. None is a court finding.</p>
        <Expandable title="Cash-per-vote and spending claims" description="Press reports and claims by interested parties. None is a court finding." className="pt-10">
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {CLAIMS.map(({ id, kind }) => {
            const f = getFact(id)
            if (!f) return null
            return (
              <DetailCard as="li" key={id} className="rounded-2xl border bg-card p-5 shadow-card dark:shadow-none" detail={factDetail('Claim', id, f.claim, kind === 'allegation' ? 'Allegation' : 'Press report')}>
                <ConfidenceBadge kind={kind} level={f.confidence} />
                <p className="text-sm">{f.claim}</p>
                <p className="text-lg font-extrabold tabular-nums">{fmt(f)}</p>
                <div className="mt-auto flex justify-end"><FactChip ids={id} /></div>
              </DetailCard>
            )
          })}
        </ul>
        </Expandable>
        <h3 className="mb-3 mt-12 flex items-center gap-2 text-h3 font-semibold"><TriangleAlert className="size-5 text-destructive" aria-hidden />Law and penalties</h3>
        <Expandable title="Law and penalties" placement="above">
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow><TableHead>Offence or failure</TableHead><TableHead>Law</TableHead><TableHead>Penalty</TableHead><TableHead className="text-right">Source</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {risks.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="max-w-sm whitespace-normal">
                    <p className="font-semibold">{r.label}</p>
                    <p className="text-sm text-muted-foreground">{r.description}</p>
                    {r.badge === 'reported' && <ConfidenceBadge kind="reported" className="mt-1" />}
                  </TableCell>
                  <TableCell className="whitespace-normal text-sm">{r.laws.map((l) => <p key={l}>{l}</p>)}</TableCell>
                  <TableCell className="whitespace-normal">
                    <Badge variant="outline" className="mb-1 rounded-full border-destructive/50 text-destructive">{SEVERITY[r.penalty.severity]}</Badge>
                    <p className="text-sm">{r.penalty.text}</p>
                  </TableCell>
                  <TableCell className="text-right"><FactChip ids={r.fact_ids} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        </Expandable>
      </div>
    </section>
  )
}

export default function Money() {
  return (
    <>
      <Costs />
      <Risk />
    </>
  )
}

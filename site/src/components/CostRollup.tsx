import { TriangleAlert } from 'lucide-react'
import { BentoGrid, BentoTile } from '@/components/BentoGrid'
import { SeverityBadge } from '@/components/ComplianceCard'
import { ConfidenceBadge } from '@/components/ConfidenceBadge'
import { Expandable } from '@/components/Expandable'
import { FactChip } from '@/components/FactChip'
import { Button } from '@/components/ui/button'
import { formatINRRange, slug, type Cost, type Requirement } from '@/lib/data'
import { YEAR_PHASES, costItemFor, heaviestPenalties, type Rollup, type YearKey } from '@/lib/compliance'

const TILES: { key: YearKey; label: string; note: string }[] = [
  { key: 'formation', label: 'Formation year', note: 'One-time set-up items plus every annual item' },
  { key: 'annual', label: 'Non-election year', note: 'Annual filings, audit, staff and data duties' },
  { key: 'election', label: 'Election year', note: 'Annual items plus election-time and polling-day items' },
]

// 4 tiles: 2x2 from md, 3+3+3+3 at lg (overrides BentoTile's md:4 / lg:4 spans via tailwind-merge)
const TILE_SPAN = 'md:col-span-6 lg:col-span-3'

export interface CostRollupProps {
  rollup: Rollup // rollupCosts() of the items matching category / applies-to / state / search
  items: Requirement[] // same items; used for the heaviest-penalty tile
  costs: Cost[]
  onSeeItems: (phases: readonly string[]) => void
}

const range = (r: { min: number; max: number }, n: number) => (n === 0 ? 'n/a' : formatINRRange(r.min, r.max))

/** Bento of computed year totals (itemised fee + professional cost) next to the KG's sourced phase estimate. */
export function CostRollup(p: CostRollupProps) {
  return (
    <Expandable title="Compliance cost roll-up" description="Itemised year totals next to the sourced phase estimate, and the heaviest penalties." render={(_, close) => <Rollup {...p} onSeeItems={(ph) => { close(); p.onSeeItems(ph) }} onNavigate={close} />} />
  )
}

function Rollup({ rollup, items, costs, onSeeItems, onNavigate }: CostRollupProps & { onNavigate: () => void }) {
  const heavy = heaviestPenalties(items)
  return (
    <BentoGrid>
      {TILES.map(({ key, label, note }, i) => {
        const t = rollup[key]
        const kg = costItemFor(key, costs)
        return (
          <BentoTile key={key} size="md" feature={i === 2} className={`${TILE_SPAN} flex flex-col gap-3`}>
            <div>
              <p className={i === 2 ? 'text-sm text-primary-foreground/80' : 'text-sm text-muted-foreground'}>{label}</p>
              <p className="mt-1 text-3xl font-extrabold tabular-nums tracking-tight">{range(t.total, t.count)}</p>
              <p className="mt-1 text-sm opacity-80">
                Itemised from {t.count} {t.count === 1 ? 'item' : 'items'}
                {t.unpriced > 0 && ` (${t.unpriced} without a price)`}. Fees {range(t.fee, t.count)}; professional {range(t.pro, t.count)}.
              </p>
            </div>
            <div className="rounded-xl bg-background/10 p-3 text-sm ring-1 ring-current/15">
              <p className="flex flex-wrap items-center gap-1.5 font-medium">
                KG phase total: {kg ? formatINRRange(kg.min_inr, kg.max_inr) : 'n/a'}
                {kg?.is_estimate && <ConfidenceBadge kind="estimate" className="[&_span]:bg-background" />}
                {kg?.badge === 'reported' && <ConfidenceBadge kind="reported" className="[&_span]:bg-background" />}
              </p>
              <p className="mt-0.5 opacity-80">{note}.</p>
            </div>
            <div className="mt-auto flex items-center justify-between gap-2">
              <Button size="sm" variant={i === 2 ? 'secondary' : 'outline'} className="min-h-11 rounded-xl" onClick={() => onSeeItems(YEAR_PHASES[key])}>
                See items
              </Button>
              {kg && kg.fact_ids.length > 0 && <span className={i === 2 ? '[&_*]:text-primary-foreground' : ''}><FactChip ids={kg.fact_ids} /></span>}
            </div>
          </BentoTile>
        )
      })}
      <BentoTile size="md" className={`${TILE_SPAN} flex flex-col gap-3`}>
        <p className="text-sm text-muted-foreground">Heaviest penalties</p>
        {heavy.length === 0 ? (
          <p className="text-sm text-muted-foreground">No penalties recorded for these filters.</p>
        ) : (
          <ul className="space-y-3 text-sm">
            {heavy.map((r) => (
              <li key={r.id} className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <TriangleAlert className="size-4 shrink-0 text-destructive" aria-hidden />
                  <SeverityBadge severity={r.penalty!.severity} />
                </div>
                <a href={`#${slug(r.id)}`} onClick={onNavigate} className="font-medium underline-offset-4 hover:underline">{r.name}</a>
                <p className="text-muted-foreground">{r.penalty!.text}</p>
              </li>
            ))}
          </ul>
        )}
      </BentoTile>
    </BentoGrid>
  )
}

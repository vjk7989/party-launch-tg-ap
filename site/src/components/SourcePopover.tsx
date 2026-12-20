import { ExternalLink } from 'lucide-react'
import { ConfidenceBadge } from '@/components/ConfidenceBadge'
import { TrustBadge } from '@/components/TrustBadge'
import { getSource, type Fact } from '@/lib/data'

/** Body of a fact's source card: claim, value, confidence, trust tier with reason, source details. */
export function SourcePopover({ fact }: { fact: Fact }) {
  const source = getSource(fact.sid)
  const value = fact.unit === 'text' ? fact.value : `${fact.value} ${fact.unit}`
  return (
    <div className="space-y-2 text-sm">
      <p className="font-mono text-xs text-muted-foreground">{fact.id}</p>
      <p className="font-medium leading-snug">{fact.claim}</p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold tabular-nums text-primary">{value}</span>
        <ConfidenceBadge level={fact.confidence} kind={fact.is_estimate ? 'estimate' : undefined} />
      </div>
      {source && <TrustBadge tier={source.trust_tier} />}
      {source && <p className="text-xs text-muted-foreground">{source.trust_reason}</p>}
      <div className="text-xs text-muted-foreground">
        <div>{fact.source_title}</div>
        <div>
          {fact.publisher} · {fact.source_type}
          {fact.year ? ` · ${fact.year}` : ''} · accessed {fact.accessed}
        </div>
        {!fact.opened && <div className="font-medium text-warn">snippet only: page not opened</div>}
      </div>
      {fact.notes && <p className="text-xs text-muted-foreground">{fact.notes}</p>}
      <div className="flex flex-wrap gap-3 text-xs">
        <a href={fact.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary underline">
          Source <ExternalLink className="size-3" aria-hidden />
        </a>
        <a href="#sources" className="text-primary underline">
          Open in register
        </a>
      </div>
    </div>
  )
}

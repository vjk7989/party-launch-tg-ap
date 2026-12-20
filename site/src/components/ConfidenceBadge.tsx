import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export type ConfidenceLevel = 'high' | 'medium' | 'low'
export type ConfidenceKind = 'estimate' | 'reported' | 'sentiment' | 'allegation'

/** Text labels only: confidence level and, optionally, what kind of claim this is. */
export function ConfidenceBadge({ level, kind, className }: { level?: ConfidenceLevel | string; kind?: ConfidenceKind; className?: string }) {
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1', className)}>
      {level && (
        <Badge variant={level === 'high' ? 'default' : 'secondary'} className="rounded-full">
          {level} confidence
        </Badge>
      )}
      {kind && (
        <Badge variant="outline" className="rounded-full border-warn/50 text-warn">
          {kind}
        </Badge>
      )}
    </span>
  )
}

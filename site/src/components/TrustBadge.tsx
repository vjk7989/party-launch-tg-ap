import { Newspaper, ShieldCheck, TriangleAlert } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { TIER_LABEL, type Tier } from '@/lib/data'
import { cn } from '@/lib/utils'

const STYLE: Record<Tier, { icon: typeof ShieldCheck; cls: string }> = {
  A: { icon: ShieldCheck, cls: 'border-ok/40 bg-ok/10 text-ok' },
  B: { icon: Newspaper, cls: 'border-primary/40 bg-primary/10 text-primary' },
  C: { icon: TriangleAlert, cls: 'border-warn/50 bg-warn/10 text-warn' },
}

/** Tier pill: letter + icon + colour. `compact` shows the reason in a focusable tooltip. */
export function TrustBadge({ tier, reason, compact, className }: { tier: Tier; reason?: string; compact?: boolean; className?: string }) {
  const { icon: Icon, cls } = STYLE[tier]
  const pill = (
    <span
      className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold', cls, className)}
      tabIndex={compact && reason ? 0 : undefined}
    >
      <Icon className="size-3.5" aria-hidden />
      {compact ? `Tier ${tier}` : `${tier} · ${TIER_LABEL[tier]}`}
    </span>
  )
  if (!compact || !reason) return pill
  return (
    <Tooltip>
      <TooltipTrigger asChild>{pill}</TooltipTrigger>
      <TooltipContent className="max-w-xs">
        {TIER_LABEL[tier]}. {reason}
      </TooltipContent>
    </Tooltip>
  )
}

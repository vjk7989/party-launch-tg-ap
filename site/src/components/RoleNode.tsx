import { ChevronRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card'
import { cn } from '@/lib/utils'
import { slug, type Role, type RoleGroup } from '@/lib/data'

export const GROUP_META: Record<RoleGroup, { label: string; color: string; dashed: boolean }> = {
  'grp:leadership': { label: 'Leadership', color: 'var(--primary)', dashed: false },
  'grp:state': { label: 'State organisation and wings', color: 'var(--ok)', dashed: false },
  'grp:field': { label: 'Field hierarchy', color: 'var(--warn)', dashed: false },
  'grp:backend': { label: 'Backend and war room', color: 'var(--ap)', dashed: true },
}

export const aiMid = (r: Role) => (r.ai ? (r.ai.share_min + r.ai.share_max) / 2 : null)
/** Heat bin 1..5 by midpoint in 20-point bins. */
export const heatBin = (r: Role) => {
  const m = aiMid(r)
  return m === null ? null : Math.min(5, Math.floor(m / 20) + 1)
}
export const aiRange = (r: Role) => (r.ai ? `${Number(r.ai.share_min.toFixed(1))}-${Number(r.ai.share_max.toFixed(1))}%` : null)

function headcountLabel(r: Role): string | null {
  const h = r.headcount
  if (!h) return null
  if ('raw' in h) return null
  return `${h.lean} lean`
}

export function RolePreview({ role }: { role: Role }) {
  return (
    <div className="space-y-2">
      <p className="font-semibold">{role.name}</p>
      <p className="text-xs text-muted-foreground">{GROUP_META[role.group].label}</p>
      <ul className="list-disc space-y-1 pl-4 text-sm">
        {role.responsibilities.slice(0, 3).map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      <p className="text-sm">
        {role.ai ? (
          <>
            AI share <strong className="tabular-nums">{aiRange(role)}</strong> <span className="text-muted-foreground">(estimate)</span>
          </>
        ) : (
          <span className="text-muted-foreground">No AI estimate yet</span>
        )}
      </p>
      <p className="text-xs text-muted-foreground">Click or press Enter for full details.</p>
    </div>
  )
}

export interface RoleNodeProps {
  role: Role
  level: number
  heat: boolean
  selected: boolean
  tabbable: boolean
  expanded?: boolean // undefined = leaf
  desktop: boolean
  dimmed?: boolean
  onSelect: (id: string) => void
  onToggle: (id: string) => void
  onFocusItem: (id: string) => void
}

/** One tree item: 200x72 rounded card with group edge, name, headcount, AI pill. */
export function RoleNode({ role, level, heat, selected, tabbable, expanded, desktop, dimmed, onSelect, onToggle, onFocusItem }: RoleNodeProps) {
  const meta = GROUP_META[role.group]
  const bin = heatBin(role)
  const hc = headcountLabel(role)
  const dark = heat && bin !== null && bin >= 4
  const body = (
    <button
      type="button"
      role="treeitem"
      id={slug(role.id)}
      aria-level={level}
      aria-expanded={expanded}
      aria-selected={selected}
      aria-label={`${role.name}${role.ai ? `, AI share ${aiRange(role)}, estimate` : ', no AI estimate yet'}`}
      tabIndex={tabbable ? 0 : -1}
      data-role-id={role.id}
      onClick={() => onSelect(role.id)}
      onFocus={() => onFocusItem(role.id)}
      style={{
        borderLeftColor: meta.color,
        backgroundColor: heat && bin ? `var(--ai-${bin})` : undefined,
      }}
      className={cn(
        'flex min-h-[72px] flex-1 cursor-pointer flex-col justify-between gap-1 rounded-2xl border border-l-[3px] bg-card p-2.5 text-left shadow-card transition-shadow duration-150 ease-out hover:shadow-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none dark:shadow-none',
        desktop ? 'w-[200px]' : 'w-full',
        selected && 'ring-2 ring-primary',
        dark && 'text-primary-foreground',
        dimmed && 'opacity-45',
      )}
    >
      <span className="line-clamp-2 text-sm font-semibold leading-tight">{role.name}</span>
      <span className="flex flex-wrap items-center gap-1">
        <Badge variant="outline" className={cn('rounded-full px-1.5 py-0 text-[0.7rem] tabular-nums', dark && 'border-current text-current')}>
          {role.ai ? `AI ${aiRange(role)}` : 'AI: n/a'}
        </Badge>
        {hc && (
          <Badge variant="secondary" className="rounded-full px-1.5 py-0 text-[0.7rem] tabular-nums">
            {hc}
          </Badge>
        )}
      </span>
    </button>
  )
  return (
    <div className={cn('flex items-stretch gap-1', desktop && 'relative')}>
      {desktop ? (
        <HoverCard openDelay={250} closeDelay={80}>
          <HoverCardTrigger asChild>{body}</HoverCardTrigger>
          <HoverCardContent className="w-80 rounded-2xl" side="bottom">
            <RolePreview role={role} />
          </HoverCardContent>
        </HoverCard>
      ) : (
        body
      )}
      {expanded !== undefined && (
        <button
          type="button"
          tabIndex={-1}
          aria-label={`${expanded ? 'Collapse' : 'Expand'} ${role.name}`}
          onClick={() => onToggle(role.id)}
          className={cn(
            'inline-flex shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring',
            desktop ? 'absolute -bottom-3 left-1/2 z-10 size-6 -translate-x-1/2 border bg-card' : 'size-11',
          )}
        >
          <ChevronRight className={cn('size-4 transition-transform motion-reduce:transition-none', expanded && 'rotate-90')} aria-hidden />
        </button>
      )}
    </div>
  )
}

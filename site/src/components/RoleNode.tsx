import { ChevronRight } from 'lucide-react'
import { AIShareMeter } from '@/components/AIShareMeter'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card'
import { cn } from '@/lib/utils'
import { useAppState } from '@/hooks/useAppState'
import { formatCount, roleHeadcount, slug, type Role, type RoleGroup, type StateCode } from '@/lib/data'

export type Stage = 'lean' | 'launch' | 'election'

export const GROUP_META: Record<RoleGroup, { label: string; color: string; dashed: boolean }> = {
  'grp:leadership': { label: 'Leadership', color: 'var(--primary)', dashed: false },
  'grp:state': { label: 'State organisation and wings', color: 'var(--ok)', dashed: false },
  'grp:field': { label: 'Field hierarchy', color: 'var(--warn)', dashed: false },
  'grp:backend': { label: 'Backend and war room', color: 'var(--ap)', dashed: true },
}

export const teamId = (r: Role) => r.team ?? ''
export const teamSlug = (id: string) => id.replace(/^team:/, '')
export const teamColor = (id: string) => `var(--team-${teamSlug(id)}, var(--primary))`
/** Short label: text before " - ". */
export const teamShort = (label: string) => label.split(' - ')[0]
export const roleTeamLabel = (r: Role) => teamShort(r.team_label ?? '')

export const aiMid = (r: Role) => (r.ai ? (r.ai.share_min + r.ai.share_max) / 2 : null)
/** Heat bin 1..5 by midpoint in 20-point bins. */
export const heatBin = (r: Role) => {
  const m = aiMid(r)
  return m === null ? null : Math.min(5, Math.floor(m / 20) + 1)
}
export const aiRange = (r: Role) => (r.ai ? `${Number(r.ai.share_min.toFixed(1))}-${Number(r.ai.share_max.toFixed(1))}%` : null)

/** Headcount for a stage and state, en-IN formatted; null when not sourced. */
export function stageHeadcount(r: Role, stage: Stage, state: StateCode): string | null {
  const h = r.headcount
  if (h && 'raw' in h && !r.headcount_by_state) return h.raw
  const c = roleHeadcount(r, stage, state)
  return c ? formatCount(c) : null
}

export function TeamDot({ id }: { id: string }) {
  return <span className="size-2.5 shrink-0 rounded-full" style={{ background: teamColor(id) }} aria-hidden />
}

export function RolePreview({ role }: { role: Role }) {
  return (
    <div className="space-y-2">
      <p className="font-semibold">{role.name}</p>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <TeamDot id={teamId(role)} />
        {roleTeamLabel(role) || GROUP_META[role.group].label}
      </p>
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
      <p className="text-xs text-muted-foreground">Click or press Enter to pin full details.</p>
    </div>
  )
}

export interface RoleNodeProps {
  role: Role
  level: number
  stage: Stage
  selected: boolean
  tabbable: boolean
  expanded?: boolean // undefined = leaf
  dimmed?: boolean
  onSelect: (id: string) => void
  onToggle: (id: string) => void
  onFocusItem: (id: string) => void
  noId?: boolean
}

/** One outline row: chevron, wrapped name, team dot + label, headcount, AI mini-bar + range. */
export function RoleNode({ role, level, stage, selected, tabbable, expanded, dimmed, onSelect, onToggle, onFocusItem, noId }: RoleNodeProps) {
  const [state] = useAppState()
  const hc = stageHeadcount(role, stage, state)
  const range = aiRange(role)
  const team = teamId(role)
  const teamLabel = roleTeamLabel(role)
  return (
    <div className={cn('flex items-stretch gap-1 transition-opacity duration-150 motion-reduce:transition-none', dimmed && 'opacity-55')}>
      {expanded !== undefined ? (
        <button
          type="button"
          tabIndex={-1}
          aria-label={`${expanded ? 'Collapse' : 'Expand'} ${role.name}`}
          onClick={() => onToggle(role.id)}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ChevronRight className={cn('size-4 transition-transform duration-150 ease-out motion-reduce:transition-none', expanded && 'rotate-90')} aria-hidden />
        </button>
      ) : (
        <span className="size-11 shrink-0" aria-hidden />
      )}
      <HoverCard openDelay={250} closeDelay={80}>
        <HoverCardTrigger asChild>
          <button
            type="button"
            role="treeitem"
            id={noId ? undefined : slug(role.id)}
            aria-level={level}
            aria-expanded={expanded}
            aria-selected={selected}
            aria-label={`${role.name}, ${teamLabel}${range ? `, AI share ${range}, estimate` : ', no AI estimate yet'}`}
            tabIndex={tabbable ? 0 : -1}
            data-role-id={noId ? undefined : role.id}
            data-tree-node={role.id}
            onClick={() => onSelect(role.id)}
            onFocus={() => onFocusItem(role.id)}
            className={cn(
              'flex min-h-11 min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border bg-card px-3 py-1.5 text-left transition-shadow duration-150 ease-out hover:shadow-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none dark:shadow-none',
              selected && 'border-primary ring-2 ring-primary',
            )}
          >
            <span className="min-w-0 flex-1 basis-44 break-words text-sm font-semibold leading-snug">{role.name}</span>
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <TeamDot id={team} />
              {teamLabel}
            </span>
            <span className={cn('text-xs tabular-nums', hc ? 'font-medium' : 'text-muted-foreground')}>{hc ? `${hc} staff` : 'Headcount not set'}</span>
            <span className="ml-auto w-44 text-xs tabular-nums">
              {role.ai ? <AIShareMeter variant="compact" min={role.ai.share_min} max={role.ai.share_max} /> : <span className="block text-right text-muted-foreground">No estimate</span>}
            </span>
          </button>
        </HoverCardTrigger>
        <HoverCardContent className="w-80 max-w-[calc(100vw-2rem)] rounded-2xl" side="bottom">
          <RolePreview role={role} />
        </HoverCardContent>
      </HoverCard>
    </div>
  )
}

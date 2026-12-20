import { createContext, useContext } from 'react'
import { Bot, Network, Sparkles, User, X } from 'lucide-react'
import { AIShareMeter } from '@/components/AIShareMeter'
import { FactChip } from '@/components/FactChip'
import { roleTeamLabel, stageHeadcount, TeamDot, teamId, type Stage } from '@/components/RoleNode'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { useAppState } from '@/hooks/useAppState'
import { COST_KIND_LABEL, costKind, describeRule, formatMoney, requirementsForRole, roles, rolePath, slug, STATE_NAME, type Role } from '@/lib/data'

const STAGES: readonly [Stage, string][] = [
  ['lean', 'Lean'],
  ['launch', 'Launch'],
  ['election', 'Election'],
]

/** Provided by Organisation: switch to Hierarchy and pin the role, even when the hash is unchanged. */
export const ShowInHierarchyContext = createContext<((roleId: string) => void) | null>(null)

const NOT_SOURCED = <span className="text-muted-foreground">Not sourced</span>

function Staffing({ role, stage }: { role: Role; stage: Stage }) {
  const [state] = useAppState()
  const h = role.headcount_by_state ? null : role.headcount
  const c = role.monthly_cost_inr
  if ((h && 'raw' in h) || (c && 'raw' in c)) {
    return (
      <div className="space-y-2 text-sm">
        {h && 'raw' in h && <p><span className="font-semibold">Headcount and cost: </span>{h.raw}</p>}
        {c && 'raw' in c && (!h || !('raw' in h) || c.raw !== h.raw) && <p><span className="font-semibold">Monthly cost: </span>{c.raw}</p>}
      </div>
    )
  }
  const rule = describeRule(role, stage)
  const sharedWith = role.shared_cost_group ? roles.filter((x) => x.shared_cost_group === role.shared_cost_group && x.id !== role.id).map((x) => x.name) : []
  return (
    <div className="space-y-2">
    <div className="overflow-hidden rounded-2xl border text-sm">
      <table className="w-full tabular-nums">
        <caption className="sr-only">Headcount and monthly cost by stage</caption>
        <thead className="bg-muted text-left text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="p-2 font-medium">Stage</th>
            <th scope="col" className="p-2 font-medium">Headcount</th>
            <th scope="col" className="p-2 font-medium">Monthly cost</th>
          </tr>
        </thead>
        <tbody>
          {STAGES.map(([k, label]) => {
            const hc = stageHeadcount(role, k, state)
            const money = c && !('raw' in c) ? c[k] : null
            const kind = costKind(role)
            return (
              <tr key={k} className={cn('border-t', k === stage && 'bg-accent font-medium')} aria-current={k === stage ? 'true' : undefined}>
                <th scope="row" className="p-2 text-left font-medium">{label}</th>
                <td className="p-2">{hc ?? NOT_SOURCED}</td>
                <td className="p-2">{money ? (kind === 'outsourced' ? `Outsourced: ${formatMoney(money)}` : formatMoney(money)) : kind === 'paid' ? NOT_SOURCED : <span className="text-muted-foreground">{COST_KIND_LABEL[kind]}</span>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
    <div className="space-y-1 text-xs text-muted-foreground">
      {rule && <p>Rule ({STATE_NAME[state]}, {stage}): {rule}</p>}
      {role.headcount_basis && <p>Headcount basis: {role.headcount_basis}</p>}
      {role.headcount_note && <p>{role.headcount_note}</p>}
      {role.units_note && <p>{role.units_note}</p>}
      {role.shared_cost_group && sharedWith.length > 0 && <p>Cost is a shared team figure (with {sharedWith.join(', ')}); team totals count it once.</p>}
      {role.cost_note && <p>Cost: {role.cost_note}</p>}
    </div>
    </div>
  )
}

function Lane({ icon: Icon, title, items }: { icon: typeof Bot; title: string; items: string[] }) {
  return (
    <div className="rounded-2xl border p-3">
      <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
        <Icon className="size-4 text-primary" aria-hidden />
        {title}
      </h4>
      {items.length ? (
        <ul className="list-disc space-y-1 pl-4 text-sm">{items.map((x) => <li key={x}>{x}</li>)}</ul>
      ) : (
        <p className="text-sm text-muted-foreground">None listed.</p>
      )}
    </div>
  )
}

/** Role detail body. Reusable inside any surface (aside, sheet). */
export function RoleDetail({ role, stage = 'launch', onClose, showClose = true, showHierarchyLink = true }: { role: Role; stage?: Stage; onClose?: () => void; showClose?: boolean; showHierarchyLink?: boolean }) {
  const path = rolePath(role.id)
  const reqs = requirementsForRole(role.id)
  const ai = role.ai
  const [state] = useAppState()
  const showInHierarchy = useContext(ShowInHierarchyContext)
  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Badge variant="outline" className="mb-2 h-auto gap-1.5 whitespace-normal rounded-full py-0.5">
            <TeamDot id={teamId(role)} />
            {roleTeamLabel(role)}
          </Badge>
          <h3 className="text-h3 font-extrabold">{role.name}</h3>
          {path.length > 1 && (
            <p className="mt-1 text-xs text-muted-foreground">
              Reports to: {path.slice(0, -1).map((p) => p.name).join(' > ')}
            </p>
          )}
          {role.salary_band && <p className="mt-1 text-sm">Salary band: {role.salary_band}</p>}
          {showHierarchyLink && (
            <a
              href={`#${slug(role.id)}`}
              onClick={showInHierarchy ? (e) => { e.preventDefault(); showInHierarchy(role.id) } : undefined}
              className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl text-sm font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Network className="size-4" aria-hidden />
              Show in hierarchy
            </a>
          )}
        </div>
        {showClose && onClose && (
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close role details" className="shrink-0">
            <X aria-hidden />
          </Button>
        )}
      </div>

      <section aria-label="Responsibilities">
        <h4 className="mb-2 text-sm font-semibold">Responsibilities</h4>
        <ul className="list-disc space-y-1.5 pl-5 text-sm">
          {role.responsibilities.map((x) => <li key={x}>{x}</li>)}
        </ul>
      </section>

      <section aria-label="Headcount and cost">
        <h4 className="mb-2 text-sm font-semibold">Headcount and monthly cost ({STATE_NAME[state]})</h4>
        <Staffing role={role} stage={stage} />
      </section>

      <section aria-label="AI share" className="space-y-4">
        <h4 className="text-sm font-semibold">AI share</h4>
        {ai ? (
          <>
            <AIShareMeter min={ai.share_min} max={ai.share_max} />
            <div className="grid gap-3">
              <Lane icon={Bot} title="Automate" items={ai.automate} />
              <Lane icon={Sparkles} title="Augment" items={ai.augment} />
              <Lane icon={User} title="Human-only" items={ai.human} />
            </div>
            {ai.tools.length > 0 && (
              <div>
                <h5 className="mb-2 text-sm font-semibold">Tools</h5>
                <ul className="flex flex-wrap gap-1.5">
                  {ai.tools.map((t) => <li key={t}><Badge variant="secondary" className="h-auto whitespace-normal rounded-full">{t}</Badge></li>)}
                </ul>
              </div>
            )}
            <div>
              <h5 className="mb-1 text-sm font-semibold">Basis</h5>
              <p className="text-sm text-muted-foreground">{ai.basis}</p>
            </div>
            {ai.note && <p className="rounded-xl border border-dashed p-2 text-xs text-muted-foreground">{ai.note}</p>}
            {ai.fact_ids.length > 0 && (
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">Evidence: <FactChip ids={ai.fact_ids} /></p>
            )}
          </>
        ) : (
          <p className="rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">No estimate yet</p>
        )}
      </section>

      <section aria-label="Compliance duties">
        <h4 className="mb-2 text-sm font-semibold">Compliance duties</h4>
        {reqs.length ? (
          <ul className="space-y-1.5 text-sm">
            {reqs.map((q) => (
              <li key={q.id} className="flex items-start gap-2">
                <Badge variant="outline" className="shrink-0 rounded-full border-destructive/40 text-destructive">legal</Badge>
                <a href={`#req-${slug(q.id)}`} className="underline underline-offset-2 hover:text-primary">
                  {q.form ? `${q.form}: ` : ''}{q.name}
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No statutory filing is assigned to this role.</p>
        )}
      </section>

      {role.fact_ids.length > 0 && (
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">Sources: <FactChip ids={role.fact_ids} /></p>
      )}
    </div>
  )
}

interface RolePanelProps {
  role: Role | null
  /** true: sticky side card; false: bottom sheet. */
  desktop: boolean
  onClose: () => void
  stage?: Stage
  showHierarchyLink?: boolean
}

export function RolePanel({ role, desktop, onClose, stage = 'launch', showHierarchyLink = true }: RolePanelProps) {
  if (desktop) {
    return (
      <aside aria-label="Role details" className="sticky top-[calc(var(--nav-h,64px)+var(--org-bar-h,72px)+1rem)] max-h-[calc(100vh-var(--nav-h,64px)-var(--org-bar-h,72px)-2rem)] w-full min-w-0 self-start overflow-y-auto rounded-2xl border bg-card p-5 shadow-card dark:shadow-none">
        {role ? (
          <RoleDetail role={role} stage={stage} onClose={onClose} showHierarchyLink={showHierarchyLink} />
        ) : (
          <p className="text-sm text-muted-foreground">Select a role in the outline to see its responsibilities, headcount, cost, compliance duties and AI share. Hover or focus a role for a quick preview.</p>
        )}
      </aside>
    )
  }
  return (
    <Sheet open={!!role} onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent side="bottom" showCloseButton={false} className="max-h-[85vh] overflow-y-auto rounded-t-3xl p-5">
        <SheetHeader className="sr-only p-0">
          <SheetTitle>{role?.name ?? 'Role'}</SheetTitle>
          <SheetDescription>Responsibilities and AI share for this role</SheetDescription>
        </SheetHeader>
        {role && <RoleDetail role={role} stage={stage} onClose={onClose} showHierarchyLink={showHierarchyLink} />}
      </SheetContent>
    </Sheet>
  )
}

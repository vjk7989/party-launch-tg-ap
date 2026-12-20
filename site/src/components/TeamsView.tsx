import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ArrowLeft, BarChart3, ChevronRight, Cpu, Landmark, Megaphone, Scale, Server, TrendingUp, Users, type LucideIcon } from 'lucide-react'
import { AIShareMeter } from '@/components/AIShareMeter'
import { BentoGrid, BentoTile } from '@/components/BentoGrid'
import { ConfidenceBadge } from '@/components/ConfidenceBadge'
import { Expandable } from '@/components/Expandable'
import { FactChip } from '@/components/FactChip'
import { RoleDetail } from '@/components/RolePanel'
import { useAppState } from '@/hooks/useAppState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import {
  COST_KIND_LABEL, STATE_NAME, STAGES, formatCount, formatINRRange, getRole, roleAiMid, roleHeadcount, roles, rolesOfTeam, summarise, summariseAll, summariseTeam,
  teamAi, teamShort, teamSlug, teams, topAutomatable, type CostKind, type Range, type Role, type Stage, type StageSummary, type Team,
} from '@/lib/data'

const unitsNote = [...new Set(roles.map((r) => r.units_note).filter(Boolean))].join('; ') || 'the 2025 restructuring is not reflected.'
const ICONS: Record<string, LucideIcon> = {
  'front-end': Users, 'back-end': Server, technical: Cpu, marketing: Megaphone,
  'sales-growth': TrendingUp, analysis: BarChart3, legal: Scale, finance: Landmark,
}
const stageLabel = (s: Stage) => STAGES.find((x) => x.id === s)?.label ?? s
const teamColor = (t: Team) => `var(--team-${teamSlug(t.id)})`
const aiRange = (r: Role) => (r.ai ? `${Number(r.ai.share_min.toFixed(1))}-${Number(r.ai.share_max.toFixed(1))}%` : null)

function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(query).matches,
    () => true,
  )
}

const Muted = ({ children }: { children: ReactNode }) => <span className="text-muted-foreground">{children}</span>

function Headcount({ s }: { s: StageSummary }) {
  return s.headcount ? <span className="tabular-nums">{formatCount(s.headcount)}</span> : <Muted>Headcount not set</Muted>
}

function range(r: Range) {
  return formatINRRange(r.min, r.max)
}

/** Payroll for one stage, paid roles only. Never 0 or a dash: no figure reads "Not sourced"; partial adds "n of m paid roles costed". */
function Payroll({ s }: { s: StageSummary }) {
  if (s.paidRoles === 0) {
    return <span className="inline-block rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">No paid roles</span>
  }
  if (!s.payroll || s.payroll.max <= 0) {
    return <span className="inline-block rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">Not sourced</span>
  }
  return (
    <span>
      <span className="font-semibold tabular-nums">{range(s.payroll)}</span>
      <span className="block text-xs text-muted-foreground">
        paid roles only{s.costedRoles < s.paidRoles && `; ${s.costedRoles} of ${s.paidRoles} paid roles costed`}
      </span>
    </span>
  )
}

function Triplet({ teamId }: { teamId: string }) {
  const [state] = useAppState()
  return (
    <p className="text-xs text-muted-foreground tabular-nums">
      {STAGES.map((st, i) => {
        const h = summariseTeam(teamId, st.id, state).headcount
        return (
          <span key={st.id}>
            {i > 0 && ' / '}
            {st.label} {h ? formatCount(h) : 'not set'}
          </span>
        )
      })}
    </p>
  )
}

function TeamTile({ team, stage, matches, tileRef, onOpen }: { team: Team; stage: Stage; matches: number | null; tileRef: (el: HTMLButtonElement | null) => void; onOpen: () => void }) {
  const Icon = ICONS[teamSlug(team.id)] ?? Users
  const [state] = useAppState()
  const list = rolesOfTeam(team.id)
  const s = summarise(list, stage, state)
  const ai = teamAi(team.id)
  const top = topAutomatable(team.id)
  return (
    <div
      className="group relative flex h-full min-h-[220px] flex-col rounded-2xl border bg-card p-5 text-left text-card-foreground shadow-card transition duration-150 ease-out hover:-translate-y-0.5 hover:shadow-hover motion-reduce:transform-none motion-reduce:transition-none dark:shadow-none"
      style={{ borderLeftWidth: 4, borderLeftColor: teamColor(team) }}
      data-team-tile={team.id}
    >
      <button
        type="button"
        ref={tileRef}
        onClick={onOpen}
        aria-haspopup="dialog"
        aria-label={`Open ${teamShort(team.label)} team: ${list.length} roles`}
        className="absolute inset-0 rounded-2xl"
      />
      <div className="pointer-events-none relative flex flex-1 flex-col gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted" style={{ color: teamColor(team) }}>
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-extrabold leading-snug">{teamShort(team.label)}</h3>
            <p className="text-sm text-muted-foreground">
              {list.length} roles{matches !== null && <> · <span className="font-semibold text-foreground">{matches} match</span></>}
            </p>
          </div>
          <ChevronRight className="mt-1 size-5 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden />
        </div>
        <div>
          <p className="text-sm">
            <span className="text-2xl font-extrabold"><Headcount s={s} /></span>
            {s.headcount && <span className="ml-1 text-sm text-muted-foreground">people, {stageLabel(stage)}</span>}
          </p>
          <Triplet teamId={team.id} />
        </div>
        <p className="text-sm"><Muted>Payroll / month: </Muted><Payroll s={s} /></p>
        {ai && (
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Team average ({ai.n} roles)</span>
              <ConfidenceBadge kind="estimate" />
            </div>
            <AIShareMeter variant="compact" min={ai.min} max={ai.max} />
          </div>
        )}
        {top.length > 0 && (
          <div>
            <p className="mb-1 text-xs text-muted-foreground">Top automatable</p>
            <ul className="flex flex-wrap gap-1">
              {top.map((a) => (
                <li key={a}><Badge variant="secondary" className="h-auto rounded-full whitespace-normal py-0.5">{a}</Badge></li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="relative z-10 mt-3 flex pointer-events-auto">
        <FactChip ids={team.fact_ids} />
      </div>
    </div>
  )
}

function StagingTile({ stage }: { stage: Stage }) {
  const [state] = useAppState()
  const all = summariseAll(stage, state)
  const sums = teams.map((t) => ({ t, s: summariseTeam(t.id, stage, state), byStage: STAGES.map((st) => summariseTeam(t.id, st.id, state)) }))
  const totals = STAGES.map((st) => summariseAll(st.id, state))
  const cell = (id: Stage) => cn('p-2 text-right', id === stage && 'bg-accent')
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 pr-10">
        <h3 className="text-sm font-semibold">Staffing by stage, {STATE_NAME[state]} (people; monthly payroll of paid roles)</h3>
        <ConfidenceBadge kind="estimate" />
      </div>
      {/* sm and up: table */}
      <div className="hidden sm:block">
        <table className="w-full text-sm tabular-nums">
          <caption className="sr-only">Headcount per stage and monthly payroll for the selected stage, by team</caption>
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="p-2 text-left font-medium">Team</th>
              {STAGES.map((st) => <th key={st.id} scope="col" className={cn(cell(st.id), 'font-medium')}>{st.label}</th>)}
              <th scope="col" className="p-2 text-right font-medium">Payroll / month ({stageLabel(stage)})</th>
            </tr>
          </thead>
          <tbody>
            {sums.map(({ t, s, byStage }) => (
              <tr key={t.id} className="border-t align-top">
                <th scope="row" className="p-2 text-left font-medium">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: teamColor(t) }} aria-hidden />{teamShort(t.label)}</span>
                    <FactChip ids={t.fact_ids} />
                  </span>
                </th>
                {STAGES.map((st, i) => <td key={st.id} className={cell(st.id)}><Headcount s={byStage[i]} /></td>)}
                <td className="p-2 text-right"><Payroll s={s} /></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 font-semibold align-top">
              <th scope="row" className="p-2 text-left">Total</th>
              {STAGES.map((st, i) => <td key={st.id} className={cell(st.id)}><Headcount s={totals[i]} /></td>)}
              <td className="p-2 text-right"><Payroll s={all} /></td>
            </tr>
          </tfoot>
        </table>
      </div>
      {/* below sm: stacked cards */}
      <ul className="space-y-3 sm:hidden">
        {sums.map(({ t, s, byStage }) => (
          <li key={t.id} className="rounded-xl border p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold"><span className="size-2 rounded-full" style={{ background: teamColor(t) }} aria-hidden />{teamShort(t.label)}</span>
              <FactChip ids={t.fact_ids} />
            </div>
            <dl className="grid grid-cols-3 gap-2 text-sm tabular-nums">
              {STAGES.map((st, i) => (
                <div key={st.id} className={cn('rounded-lg p-1.5', st.id === stage && 'bg-accent')}>
                  <dt className="text-xs text-muted-foreground">{st.label}</dt>
                  <dd><Headcount s={byStage[i]} /></dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-sm"><Muted>Payroll / month: </Muted><Payroll s={s} /></p>
          </li>
        ))}
        <li className="rounded-xl border-2 p-3 font-semibold">
          <p className="mb-1">Total</p>
          <dl className="grid grid-cols-3 gap-2 text-sm tabular-nums">
            {STAGES.map((st, i) => (
              <div key={st.id} className={cn('rounded-lg p-1.5', st.id === stage && 'bg-accent')}>
                <dt className="text-xs font-normal text-muted-foreground">{st.label}</dt>
                <dd><Headcount s={totals[i]} /></dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-sm font-normal"><Muted>Payroll / month: </Muted><Payroll s={all} /></p>
        </li>
      </ul>
      {all.noHeadcount > 0 && <p className="mt-3 text-xs text-muted-foreground">Totals exclude {all.noHeadcount} roles with no headcount set for {stageLabel(stage)}. Payroll adds paid roles with a cost only; volunteers and office-bearers are unpaid.</p>}
    </>
  )
}

function RoleRow({ role, stage, onOpen }: { role: Role; stage: Stage; onOpen: () => void }) {
  const [state] = useAppState()
  const h = roleHeadcount(role, stage, state)
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-xl border bg-card px-3 py-2 text-left transition-shadow duration-150 ease-out hover:shadow-hover motion-reduce:transition-none"
      >
        <span className="text-sm font-semibold leading-snug">{role.name}</span>
        <span className="text-right text-xs tabular-nums">{h ? `${formatCount(h)} people` : <Muted>Headcount not set</Muted>}</span>
        {role.ai ? (
          <AIShareMeter variant="compact" min={role.ai.share_min} max={role.ai.share_max} className="col-span-2" />
        ) : (
          <span className="col-span-2 text-xs text-muted-foreground">No AI estimate yet</span>
        )}
      </button>
    </li>
  )
}

function TeamSheet({ team, stage, query, onClose, returnFocus }: { team: Team | null; stage: Stage; query: string; onClose: () => void; returnFocus: () => void }) {
  const [state] = useAppState()
  const wide = useMedia('(min-width: 768px)')
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [roleId, setRoleId] = useState<string | null>(null)
  useEffect(() => setRoleId(null), [team?.id])
  const q = query.trim().toLowerCase()
  const list = team ? rolesOfTeam(team.id) : []
  const shown = list.filter((r) => !q || r.name.toLowerCase().includes(q))
  const s = team ? summarise(list, stage, state) : null
  const role = roleId ? getRole(roleId) ?? null : null
  return (
    <Sheet open={!!team} onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent
        side={wide ? 'right' : 'bottom'}
        onOpenAutoFocus={(e) => { e.preventDefault(); titleRef.current?.focus() }}
        onCloseAutoFocus={(e) => { e.preventDefault(); returnFocus() }}
        className={cn('overflow-y-auto p-5', wide ? 'w-full data-[side=right]:w-[480px]! data-[side=right]:sm:max-w-[480px]!' : 'max-h-[85vh] rounded-t-3xl')}
      >
        {team && s && (
          role ? (
            <>
              <SheetHeader className="sr-only p-0">
                <SheetTitle>{role.name}</SheetTitle>
                <SheetDescription>Role details in the {teamShort(team.label)} team</SheetDescription>
              </SheetHeader>
              <Button variant="ghost" size="sm" className="-ml-2 min-h-11 w-fit pr-12" onClick={() => setRoleId(null)}>
                <ArrowLeft aria-hidden /> Back to {teamShort(team.label)}
              </Button>
              <RoleDetail role={role} stage={stage} showClose={false} />
            </>
          ) : (
            <>
              <SheetHeader className="space-y-2 p-0 pr-10">
                <p className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                  <span className="size-2.5 rounded-full" style={{ background: teamColor(team) }} aria-hidden /> Team
                </p>
                <SheetTitle ref={titleRef} tabIndex={-1} className="text-xl font-extrabold leading-snug outline-none">{team.label}</SheetTitle>
                <SheetDescription>{team.description}</SheetDescription>
              </SheetHeader>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">Evidence: <FactChip ids={team.fact_ids} /></div>
              <div className="rounded-2xl border bg-muted/40 p-3 text-sm">
                <p>
                  <span className="font-semibold">{STATE_NAME[state]}, {stageLabel(stage).toLowerCase()} stage: </span>
                  {s.headcount ? <span className="tabular-nums">{formatCount(s.headcount)} people</span> : <Muted>Headcount not set</Muted>}
                  {' · '}<Payroll s={s} />
                </p>
                <Triplet teamId={team.id} />
                {s.noHeadcount > 0 && <p className="mt-1 text-xs text-muted-foreground">Headcount excludes {s.noHeadcount} of {s.roles} roles with no number set.</p>}
              </div>
              {shown.length === 0 ? (
                <p className="text-sm text-muted-foreground">No roles in this team match "{query}".</p>
              ) : (
                <ul className="space-y-2">
                  {shown.map((r) => <RoleRow key={r.id} role={r} stage={stage} onOpen={() => setRoleId(r.id)} />)}
                </ul>
              )}
            </>
          )
        )}
      </SheetContent>
    </Sheet>
  )
}

/** Teams view: bento summary, staffing table, AI extremes, eight team tiles and the team sheet. */
export function TeamsView({ stage, query }: { stage: Stage; query: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const lastOpen = useRef<string | null>(null)
  const tiles = useRef(new Map<string, HTMLButtonElement | null>())
  const ranked = useMemo(
    () => roles.filter((r) => r.ai).sort((a, b) => (roleAiMid(b) as number) - (roleAiMid(a) as number)),
    [],
  )
  const most = ranked[0]
  const least = ranked[ranked.length - 1]
  const [state] = useAppState()
  const all = summariseAll(stage, state)
  const q = query.trim().toLowerCase()
  const openTeam = teams.find((t) => t.id === open) ?? null
  return (
    <>
      <BentoGrid>
        <BentoTile feature size="full" className="flex flex-col md:col-span-4 lg:col-span-3">
          <p className="text-sm opacity-80">Roles in the plan</p>
          <p className="mt-1 text-5xl font-extrabold tabular-nums">{roles.length}</p>
          <p className="mt-2 text-sm opacity-80">in {teams.length} teams</p>
          <div className="mt-4 border-t border-primary-foreground/30 pt-4" aria-live="polite">
            <p className="text-sm opacity-80">{STATE_NAME[state]}, {stageLabel(stage).toLowerCase()} stage</p>
            <p className="text-2xl font-extrabold tabular-nums">{all.headcount ? `${formatCount(all.headcount)} people` : 'Headcount not set'}</p>
            <dl className="mt-3 space-y-1.5 text-sm">
              {(['paid', 'outsourced', 'volunteer', 'office-bearer'] as CostKind[]).filter((k) => all.byKind[k]).map((k) => (
                <div key={k} className="flex flex-wrap justify-between gap-x-3">
                  <dt className="opacity-80">{COST_KIND_LABEL[k]}</dt>
                  <dd className="font-semibold tabular-nums">{formatCount(all.byKind[k] as Range)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </BentoTile>
        <BentoTile size="full" className="md:col-span-8 lg:col-span-6">
          <Expandable title="Staffing by stage" description="Headcount per stage and monthly payroll of paid roles, by team."><div aria-live="polite"><StagingTile stage={stage} /></div></Expandable>
        </BentoTile>
        <BentoTile size="full" className="lg:col-span-3">
          <Expandable title="AI exposure extremes" description="The most and least AI-exposed roles, with the share of task time AI could take over (estimate).">
          <div className="mb-3 flex items-center justify-between gap-2 pr-10">
            <p className="text-sm font-semibold">AI exposure extremes</p>
            <ConfidenceBadge kind="estimate" />
          </div>
          <ul className="space-y-4">
            {[{ label: 'Most AI-exposed', r: most }, { label: 'Least AI-exposed', r: least }].map(({ label, r }) =>
              r && r.ai ? (
                <li key={label} className="space-y-1">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="font-extrabold leading-snug">{r.name}</p>
                  <p className="text-sm font-semibold tabular-nums text-primary">{aiRange(r)}</p>
                  <AIShareMeter variant="compact" min={r.ai.share_min} max={r.ai.share_max} />
                  <FactChip ids={r.ai.fact_ids} />
                </li>
              ) : null,
            )}
          </ul>
          </Expandable>
        </BentoTile>
        {teams.map((t) => (
          <div key={t.id} className="col-span-12 md:col-span-6 lg:col-span-3">
            <TeamTile
              team={t}
              stage={stage}
              matches={q ? rolesOfTeam(t.id).filter((r) => r.name.toLowerCase().includes(q)).length : null}
              tileRef={(el) => { tiles.current.set(t.id, el) }}
              onOpen={() => { lastOpen.current = t.id; setOpen(t.id) }}
            />
          </div>
        ))}
      </BentoGrid>
      <p className="mt-4 text-xs text-muted-foreground">
        Headcounts follow the selected state. Unit counts for Andhra Pradesh (mandals, districts) are approximate: {unitsNote}
      </p>
      <TeamSheet team={openTeam} stage={stage} query={query} onClose={() => setOpen(null)} returnFocus={() => tiles.current.get(lastOpen.current ?? '')?.focus()} />
    </>
  )
}

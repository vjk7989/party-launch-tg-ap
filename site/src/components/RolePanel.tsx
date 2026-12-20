import { Bot, Sparkles, User, X } from 'lucide-react'
import { AIShareMeter } from '@/components/AIShareMeter'
import { FactChip } from '@/components/FactChip'
import { GROUP_META } from '@/components/RoleNode'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatMoney, requirementsForRole, rolePath, slug, type Role } from '@/lib/data'

const STAGES = [
  ['lean', 'Lean'],
  ['launch', 'Launch'],
  ['election', 'Election'],
] as const

function Staffing({ role }: { role: Role }) {
  const h = role.headcount
  const c = role.monthly_cost_inr
  if (!h && !c) return <p className="text-sm text-muted-foreground">No headcount or cost data for this role.</p>
  if ((h && 'raw' in h) || (c && 'raw' in c)) {
    return (
      <div className="space-y-2 text-sm">
        {h && 'raw' in h && <p><span className="font-semibold">Headcount and cost: </span>{h.raw}</p>}
        {c && 'raw' in c && (!h || !('raw' in h) || c.raw !== h.raw) && <p><span className="font-semibold">Monthly cost: </span>{c.raw}</p>}
      </div>
    )
  }
  return (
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
          {STAGES.map(([k, label]) => (
            <tr key={k} className="border-t">
              <th scope="row" className="p-2 text-left font-medium">{label}</th>
              <td className="p-2">{h && !('raw' in h) ? h[k] : 'n/a'}</td>
              <td className="p-2">{c && !('raw' in c) ? formatMoney(c[k]) : 'n/a'}</td>
            </tr>
          ))}
        </tbody>
      </table>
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

function Detail({ role, onClose, showClose }: { role: Role; onClose: () => void; showClose: boolean }) {
  const path = rolePath(role.id)
  const reqs = requirementsForRole(role.id)
  const meta = GROUP_META[role.group]
  const ai = role.ai
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <Badge variant="outline" className="mb-2 rounded-full" style={{ borderColor: meta.color }}>{meta.label}</Badge>
          <h3 className="text-h3 font-extrabold">{role.name}</h3>
          {path.length > 1 && (
            <p className="mt-1 text-xs text-muted-foreground">
              Reports to: {path.slice(0, -1).map((p) => p.name).join(' > ')}
            </p>
          )}
          {role.salary_band && <p className="mt-1 text-sm">Salary band: {role.salary_band}</p>}
        </div>
        {showClose && (
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close role details">
            <X aria-hidden />
          </Button>
        )}
      </div>
      <Tabs defaultValue="resp" key={role.id}>
        <TabsList className="w-full">
          <TabsTrigger value="resp">Responsibilities</TabsTrigger>
          <TabsTrigger value="ai">AI share</TabsTrigger>
        </TabsList>
        <TabsContent value="resp" className="mt-4 space-y-4">
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            {role.responsibilities.map((x) => <li key={x}>{x}</li>)}
          </ul>
          <section aria-label="Headcount and cost">
            <h4 className="mb-2 text-sm font-semibold">Headcount and monthly cost</h4>
            <Staffing role={role} />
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
        </TabsContent>
        <TabsContent value="ai" className="mt-4 space-y-4">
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
                  <h4 className="mb-2 text-sm font-semibold">Tools</h4>
                  <ul className="flex flex-wrap gap-1.5">
                    {ai.tools.map((t) => <li key={t}><Badge variant="secondary" className="rounded-full">{t}</Badge></li>)}
                  </ul>
                </div>
              )}
              <div>
                <h4 className="mb-1 text-sm font-semibold">Basis</h4>
                <p className="text-sm text-muted-foreground">{ai.basis}</p>
              </div>
              {ai.fact_ids.length > 0 && (
                <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">Evidence: <FactChip ids={ai.fact_ids} /></p>
              )}
            </>
          ) : (
            <p className="rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">No estimate yet</p>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}

/** Desktop: sticky side card. Mobile: bottom sheet. */
export function RolePanel({ role, desktop, onClose }: { role: Role | null; desktop: boolean; onClose: () => void }) {
  if (desktop) {
    return (
      <aside aria-label="Role details" className="sticky top-20 max-h-[calc(100vh-6rem)] w-[380px] shrink-0 self-start overflow-y-auto rounded-2xl border bg-card p-5 shadow-card dark:shadow-none">
        {role ? (
          <Detail role={role} onClose={onClose} showClose />
        ) : (
          <p className="text-sm text-muted-foreground">Select a role in the tree to see its responsibilities, headcount, compliance duties and AI share. Hover or focus a role for a quick preview.</p>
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
        {role && <Detail role={role} onClose={onClose} showClose />}
      </SheetContent>
    </Sheet>
  )
}

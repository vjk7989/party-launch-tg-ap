import { useEffect, useState } from 'react'
import { ChevronDown, ExternalLink, Scale, TriangleAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ConfidenceBadge } from '@/components/ConfidenceBadge'
import { FactChip } from '@/components/FactChip'
import { TrustBadge } from '@/components/TrustBadge'
import { formatMoney, getPhase, getRole, REQ_STATUS_LABEL, reqStatus, slug, type Requirement } from '@/lib/data'
import { SEVERITY_LABEL, authorityGroup, categoryOf, hasPenalty, portalHref } from '@/lib/compliance'
import { cn } from '@/lib/utils'

export const moneyText = (m: Requirement['fee_inr'], text?: string) => (m ? formatMoney(m) : text?.trim() || 'n/a')

export function SeverityBadge({ severity }: { severity: keyof typeof SEVERITY_LABEL }) {
  const strong = severity === 'disqualification' || severity === 'criminal'
  return (
    <Badge variant={strong ? 'destructive' : 'secondary'} className={cn('rounded-full', !strong && severity !== 'delay' && 'border-warn/50 text-warn')}>
      {SEVERITY_LABEL[severity] ?? severity}
    </Badge>
  )
}

const JUNK_NOTE = /^(optional|gap|general knowledge|not (re-)?opened|not recorded)$/i

/** One requirement: form, authority, legal basis, due, fees, how to get it, penalty, sources. Tolerates empty fields. */
export function ComplianceCard({ req, inDialog = false }: { req: Requirement; inDialog?: boolean }) {
  const phase = getPhase(req.phase)
  const href = portalHref(req.portal_url)
  const authority = authorityGroup(req.authority) === 'Not specified' ? 'Authority not specified' : req.authority
  const steps = (req.how ?? []).filter((s) => s?.trim())
  const allNotes = (req.notes ?? []).map((s) => s?.trim()).filter(Boolean)
  const notes = allNotes.filter((s) => s.length >= 25 && !JUNK_NOTE.test(s))
  const research = allNotes.filter((s) => !notes.includes(s))
  const status = reqStatus(req)
  const openQs = (req.open_questions ?? []).filter((s) => s?.trim())
  const unverified = (req.unverified_notes ?? []).filter((s) => s?.trim())
  const filers = (req.filed_by ?? []).map((id) => ({ id, role: getRole(id) }))
  const id = slug(req.id)
  const detailsId = `${inDialog ? "dlg-" : ""}details-${id}`
  // A #req-… deep link to this card opens its details.
  const linked = () => {
    if (typeof location === 'undefined') return false
    try { return decodeURIComponent(location.hash.slice(1)) === id } catch { return false }
  }
  const [open, setOpen] = useState(() => inDialog || linked())
  useEffect(() => {
    const onHash = () => { if (linked()) setOpen(true) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  return (
    <article id={inDialog ? undefined : id} tabIndex={-1} className="flex flex-col gap-3 rounded-2xl border bg-card p-5 text-card-foreground shadow-card outline-none transition-shadow duration-150 hover:shadow-hover focus-visible:ring-2 focus-visible:ring-ring target:ring-2 target:ring-ring dark:shadow-none">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary" className="rounded-full">{categoryOf(req)}</Badge>
          <Badge variant="outline" className={cn('rounded-full', status === 'verified' ? 'border-ok/50 text-ok' : 'border-warn/50 text-warn')}>{REQ_STATUS_LABEL[status]}</Badge>
          {hasPenalty(req) && <SeverityBadge severity={req.penalty!.severity} />}
        </div>
        <h3 className="text-lg font-semibold leading-snug">
          {req.form && <span className="mr-1.5 rounded-md bg-accent px-1.5 py-0.5 font-mono text-sm text-accent-foreground">{req.form}</span>}
          {req.name}
        </h3>
      </header>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div className="col-span-2"><dt className="text-muted-foreground">Due / trigger</dt><dd>{req.due?.trim() || 'Not recorded'}</dd></div>
        <div><dt className="text-muted-foreground">Official fee</dt><dd className="font-medium tabular-nums">{moneyText(req.fee_inr, req.fee_text)}</dd></div>
        <div><dt className="text-muted-foreground">Professional cost</dt><dd className="font-medium tabular-nums">{moneyText(req.pro_cost_inr, req.pro_cost_text)}</dd></div>
      </dl>

      <button
        type="button"
        aria-expanded={open}
        aria-controls={detailsId}
        onClick={() => setOpen((o) => !o)}
        className="group flex min-h-11 w-full items-center justify-between rounded-xl border px-3 text-sm font-semibold hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
      >
        {inDialog && open ? 'Hide details' : 'Details'}
        <ChevronDown className={cn('size-4 transition-transform duration-250', open && 'rotate-180')} aria-hidden />
      </button>

      <div id={detailsId} hidden={!open} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {phase && <Badge variant="outline" className="rounded-full">{phase.name}</Badge>}
        <Badge variant="outline" className="rounded-full capitalize">{req.applies_to}</Badge>
        <TrustBadge tier={req.trust_floor} compact />
        {req.badge === 'reported' && <ConfidenceBadge kind="reported" />}
        {req.is_estimate && <ConfidenceBadge kind="estimate" />}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div className="col-span-2"><dt className="text-muted-foreground">Authority</dt><dd className="font-medium">{authority}</dd></div>
        <div className="col-span-2">
          <dt className="flex items-center gap-1 text-muted-foreground"><Scale className="size-3.5" aria-hidden />Legal basis</dt>
          <dd>{req.legal_basis?.length ? req.legal_basis.join('; ') : 'Not recorded'}</dd>
          {notes.length > 0 && (
            <div className="mt-1 text-xs text-muted-foreground">
              <p className="font-semibold">Notes</p>
              <ul className="list-disc space-y-0.5 pl-4">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
            </div>
          )}
          {research.length > 0 && (
            <Collapsible className="mt-1 text-xs text-muted-foreground">
              <CollapsibleTrigger className="group flex items-center gap-1 focus-visible:outline-2 focus-visible:outline-ring">
                Research notes ({research.length})
                <ChevronDown className="size-3 transition-transform duration-250 group-data-[state=open]:rotate-180" aria-hidden />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul className="list-disc space-y-0.5 pl-4">{research.map((n, i) => <li key={i}>{n}</li>)}</ul>
              </CollapsibleContent>
            </Collapsible>
          )}
        </div>
      </dl>

      {unverified.length > 0 && (
        <div role="note" className="rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">
          <p className="font-semibold">Unverified</p>
          <ul className="list-disc space-y-1 pl-4">{unverified.map((n, i) => <li key={i}>{n}</li>)}</ul>
        </div>
      )}

      {openQs.length > 0 && (
        <div role="note" className="rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">
          <p className="font-semibold">Still open</p>
          <ul className="list-disc space-y-1 pl-4">{openQs.map((n, i) => <li key={i}>{n}</li>)}</ul>
        </div>
      )}

      {hasPenalty(req) && (
        <div role="note" className="flex gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div className="space-y-1">
            <p><span className="sr-only">Penalty: </span>{req.penalty!.text}</p>
          </div>
        </div>
      )}

      <Collapsible>
        <CollapsibleTrigger className="group flex min-h-11 w-full items-center justify-between rounded-xl px-1 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring">
          How to get it{steps.length > 0 && <span className="ml-1 font-normal text-muted-foreground">({steps.length} {steps.length === 1 ? 'step' : 'steps'})</span>}
          <ChevronDown className="ml-auto size-4 transition-transform duration-250 group-data-[state=open]:rotate-180" aria-hidden />
        </CollapsibleTrigger>
        <CollapsibleContent className="px-1 pb-1 text-sm">
          {steps.length > 0 ? (
            <ol className="list-decimal space-y-1 pl-5">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          ) : (
            <p className="text-muted-foreground">Steps not yet documented.</p>
          )}
          {href && (
            <a href={href} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-8 items-center gap-1 text-primary underline-offset-4 hover:underline">
              Official portal <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </CollapsibleContent>
      </Collapsible>
      </div>

      <footer className="mt-auto flex flex-wrap items-end justify-between gap-2 border-t pt-3 text-sm">
        <p className="min-w-0 text-muted-foreground">
          Filed by:{' '}
          {filers.length === 0 && 'not assigned'}
          {filers.map(({ id, role }, i) => (
            <span key={id}>
              {i > 0 && ', '}
              <a href={`#${slug(id)}`} className="text-primary underline-offset-4 hover:underline">{role?.name ?? id}</a>
            </span>
          ))}
        </p>
        {req.fact_ids?.length > 0 && <FactChip ids={req.fact_ids} />}
      </footer>
    </article>
  )
}

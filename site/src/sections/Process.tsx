import { CalendarClock, ClipboardCheck, FileSignature, Landmark, Newspaper, ScrollText, Search, Stamp } from 'lucide-react'
import type { ComponentType } from 'react'
import { BentoGrid, BentoTile } from '@/components/BentoGrid'
import { ConfidenceBadge } from '@/components/ConfidenceBadge'
import { FactChip } from '@/components/FactChip'
import { SectionHeader } from '@/components/SectionHeader'
import { StatTile } from '@/components/StatTile'
import { TrustBadge } from '@/components/TrustBadge'
import { Badge } from '@/components/ui/badge'
import { useAppState } from '@/hooks/useAppState'
import { formatINR, getFact, getThreshold, thresholdValue, type StateCode } from '@/lib/data'
import { cn } from '@/lib/utils'

const val = (id: string) => getFact(id)?.value ?? ''
const num = (id: string) => Number(val(id))

interface Step { icon: ComponentType<{ className?: string }>; title: string; body: string; ids: string[] }

const STEPS: Step[] = [
  { icon: CalendarClock, title: 'Apply within 30 days of formation', body: `Sec 29A(2)(b): the window is ${val('WS1-002')} days.`, ids: ['WS1-002'] },
  { icon: FileSignature, title: 'File the application', body: `Signed by the Secretary (chief executive officer), with a non-refundable ${formatINR(num('WS1-010'))} demand draft.`, ids: ['WS1-003', 'WS1-010'] },
  { icon: ClipboardCheck, title: 'Member affidavits', body: `Electoral-roll extracts or EPIC copies with individual affidavits for at least ${val('WS1-011')} members, plus one no-other-party affidavit.`, ids: ['WS1-011', 'WS1-012'] },
  { icon: Newspaper, title: 'Public notice', body: `Publish the proposed name in ${val('WS1-020').split(';')[0]} dailies on two days.`, ids: ['WS1-020'] },
  { icon: ScrollText, title: 'Objection period', body: `Objections are invited for ${parseInt(val('WS1-022'))} days. It is cut to ${val('WS1-021')} days only if elections are already announced.`, ids: ['WS1-020', 'WS1-021', 'WS1-022'] },
  { icon: Search, title: 'Verification', body: 'ECI samples member affidavits and has the District Election Officer or CEO physically verify the party office.', ids: ['WS1-025', 'WS1-026'] },
  { icon: Stamp, title: 'Hearing and certificate', body: `ECI decides after a hearing. Realistic filing-to-certificate time: ${val('WS1-028')} months.`, ids: ['WS1-006', 'WS1-028'] },
]

const CHECKLIST: { title: string; ids: string[] }[] = [
  { title: 'Application particulars', ids: ['WS1-004'] },
  { title: 'Constitution: mandatory clause', ids: ['WS1-005'] },
  { title: 'Constitution: adopted by General Body', ids: ['WS1-016'] },
  { title: 'Constitution: required provisions', ids: ['WS1-017'] },
  { title: 'Party name rules', ids: ['WS1-018'] },
  { title: 'Member affidavits', ids: ['WS1-011'] },
  { title: 'No-other-party affidavit', ids: ['WS1-012'] },
  { title: 'Office NOCs', ids: ['WS1-013'] },
  { title: 'Office-bearer documents', ids: ['WS1-014'] },
  { title: 'Bank account and PAN', ids: ['WS1-015'] },
]

const ROUTES = ['thr:para6a-i', 'thr:para6a-ii', 'thr:para6a-iii', 'thr:para6a-iv', 'thr:para6a-v'] as const
const MCC = [
  { id: 'WS2-059', title: 'When it starts and what it covers' },
  { id: 'WS2-060', title: 'What is barred' },
]
const BENEFITS = ['WS1-043', 'WS1-044', 'WS1-045', 'WS1-046', 'WS1-047']

function StateTag({ state }: { state: StateCode }) {
  return <Badge variant="outline" className="rounded-full">{state === 'TG' ? 'Telangana' : 'Andhra Pradesh'}</Badge>
}

function Register() {
  return (
    <section id="register" className="scroll-mt-16 py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <SectionHeader id="register" eyebrow="Registration" title="Register under Sec 29A" lede="A new party applies to the Election Commission of India. The legal route has seven steps and takes months, not weeks." />
        <BentoGrid className="mb-6">
          <StatTile label="Filing deadline" value={val('WS1-002')} unit="days" factIds="WS1-002" size="md" />
          <StatTile label="Application fee" value={formatINR(num('WS1-010'))} unit="demand draft" factIds={['WS1-010']} size="md">Non-refundable processing fee</StatTile>
          <StatTile label="Realistic time to certificate" value={val('WS1-028')} unit="months" factIds="WS1-028" size="md" tone="feature">Filing to certificate</StatTile>
        </BentoGrid>
        <ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-4" aria-label="Registration steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex flex-col gap-2 rounded-2xl border bg-card p-5 shadow-card dark:shadow-none">
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-full bg-primary font-bold tabular-nums text-primary-foreground">{i + 1}</span>
                <s.icon className="size-5 text-primary" aria-hidden />
              </div>
              <h3 className="text-base font-semibold">{s.title}</h3>
              <p className="text-sm text-muted-foreground">{s.body}</p>
              <div className="mt-auto flex justify-end pt-1"><FactChip ids={s.ids} /></div>
            </li>
          ))}
        </ol>
        <h3 className="mb-3 mt-12 text-h3 font-semibold">Document checklist</h3>
        <BentoGrid>
          {CHECKLIST.map((c) => {
            const f = getFact(c.ids[0])
            return (
              <BentoTile key={c.title} size="md" className="flex flex-col gap-2">
                <h4 className="font-semibold">{c.title}</h4>
                <p className="text-sm text-muted-foreground">{f?.claim}</p>
                <div className="mt-auto flex justify-end"><FactChip ids={c.ids} /></div>
              </BentoTile>
            )
          })}
        </BentoGrid>
        <p className="mt-4 max-w-[68ch] text-sm text-muted-foreground">
          Observed delays are longer than the guideline: some applications were still pending after six to twenty-one months, in one case until a High Court order. <FactChip ids={['WS1-023', 'WS1-024', 'WS1-027']} />
        </p>
      </div>
    </section>
  )
}

function Recognition() {
  const [state] = useAppState()
  const b = getThreshold('thr:para10b-contest')
  const lim = getThreshold('thr:para10b-limit')
  return (
    <section id="recognition" className="scroll-mt-16 py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <SectionHeader id="recognition" eyebrow="Recognition" title="Symbol and state-party thresholds" lede="Registration gives a party legal existence. A common symbol and state-party status are separate steps with their own tests." />
        <div className="mb-4 flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">Showing values for <StateTag state={state} /> (change with the TG | AP toggle)</div>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-3xl bg-primary p-6 text-primary-foreground lg:col-span-1">
            <p className="text-xs font-semibold uppercase tracking-widest opacity-80">Step 1 · Para 10B</p>
            <h3 className="mt-1 text-h3 font-semibold">Common symbol</h3>
            {b && <p className="mt-3 text-4xl font-extrabold tabular-nums">{String(thresholdValue(b, state))}<span className="ml-2 text-base font-medium opacity-80">{b.unit}</span></p>}
            <p className="mt-2 text-sm opacity-90">{b?.label}. {lim && <>Limited to {String(thresholdValue(lim, state))} {lim.unit}.</>}</p>
            {b?.caveat && (
              <p role="note" className="mt-4 rounded-xl border border-primary-foreground/30 bg-primary-foreground/10 p-3 text-sm">
                <span className="font-semibold">Caveat: </span>{b.caveat}
              </p>
            )}
            <div className="mt-4 flex justify-end [&_*]:text-primary-foreground">{b && <FactChip ids={[...b.fact_ids, ...(lim?.fact_ids ?? [])]} />}</div>
          </div>
          <div className="rounded-3xl border bg-card p-6 shadow-card dark:shadow-none lg:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">Step 2 · Para 6A</p>
            <h3 className="mt-1 text-h3 font-semibold">State party: any one of five routes</h3>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2" aria-label="Para 6A routes">
              {ROUTES.map((id) => {
                const t = getThreshold(id)
                if (!t) return null
                return (
                  <li key={id} className="flex flex-col gap-1 rounded-2xl bg-muted p-4">
                    <span className="text-xs font-semibold text-muted-foreground">{t.rule}</span>
                    <span className="text-lg font-extrabold tabular-nums">{String(thresholdValue(t, state))}{typeof thresholdValue(t, state) === 'number' && <span className="ml-1 text-sm font-medium text-muted-foreground">{t.unit}</span>}</span>
                    <span className="text-sm text-muted-foreground">{t.label}</span>
                    <span className="mt-1 flex items-center justify-between gap-2">
                      {t.badge ? <ConfidenceBadge kind="reported" /> : <span />}
                      <FactChip ids={t.fact_ids} />
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
        <h3 className="mb-3 mt-12 flex items-center gap-2 text-h3 font-semibold"><Landmark className="size-5 text-primary" aria-hidden />What recognition gives a party</h3>
        <BentoGrid>
          {BENEFITS.map((id) => {
            const f = getFact(id)
            return (
              <BentoTile key={id} size="md" className={cn('flex flex-col gap-2')}>
                <p className="text-sm">{f?.claim}</p>
                {f && f.value && f.value !== 'text' && <p className="text-sm font-semibold tabular-nums text-primary">{f.value}</p>}
                <div className="mt-auto flex justify-end"><FactChip ids={id} /></div>
              </BentoTile>
            )
          })}
        </BentoGrid>
        <h3 className="mb-3 mt-12 text-h3 font-semibold">What changes once the Model Code of Conduct applies</h3>
        <BentoGrid>
          {MCC.map((m) => {
            const f = getFact(m.id)
            return (
              <BentoTile key={m.id} size="lg" className="flex flex-col gap-2">
                <h4 className="font-semibold">{m.title}</h4>
                <p className="text-sm">{f?.claim}</p>
                <p className="text-sm text-muted-foreground">{f?.notes?.split(' | ')[0]}</p>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="inline-flex flex-wrap items-center gap-1">
                    <ConfidenceBadge level={f?.confidence} kind="reported" />
                    {f?.trust_tier && <TrustBadge tier={f.trust_tier} compact />}
                  </span>
                  <FactChip ids={m.id} />
                </div>
              </BentoTile>
            )
          })}
          <BentoTile size="full" className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p>The MCC is not a statute. Breaches are pursued through ECI directions and election-law offences, for example RP Act s.125 (promoting enmity): {getFact('WS7-039')?.value}.</p>
            <FactChip ids={['WS7-039']} />
          </BentoTile>
        </BentoGrid>
        <p className="mt-4 max-w-[68ch] text-sm text-muted-foreground">Precedents: Jana Sena in AP and TVK in Tamil Nadu were recognised after their first elections (reported). <FactChip ids={['WS1-055', 'WS1-056']} /></p>
      </div>
    </section>
  )
}

export default function Process() {
  return (
    <>
      <Register />
      <Recognition />
    </>
  )
}

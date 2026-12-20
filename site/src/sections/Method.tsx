import { ConfidenceBadge, type ConfidenceKind } from '@/components/ConfidenceBadge'
import { Expandable } from '@/components/Expandable'
import { FactChip } from '@/components/FactChip'
import { DISCLAIMER } from '@/components/Footer'
import { SectionHeader } from '@/components/SectionHeader'
import { TrustBadge } from '@/components/TrustBadge'
import { Badge } from '@/components/ui/badge'
import meta from '@/data/meta.json'
import openQuestions from '@/data/open-questions.json'
import { getFact, type Tier } from '@/lib/data'

const TIERS: { tier: Tier; text: string }[] = [
  { tier: 'A', text: 'Official, legal or peer-reviewed: the law itself, the Election Commission, courts, audited filings, journals.' },
  { tier: 'B', text: 'Major outlet or think tank with a track record and named reporting.' },
  { tier: 'C', text: 'Regional or social source. Reported only, and never the sole support for a legal, fee or threshold claim.' },
]
const KINDS: { kind: ConfidenceKind | 'unverified'; text: string }[] = [
  { kind: 'estimate', text: 'Our own arithmetic or judgement.' },
  { kind: 'reported', text: 'A press or pundit claim that is not audited.' },
  { kind: 'allegation', text: 'A claim by a party or person, not a finding.' },
  { kind: 'sentiment', text: 'Public mood or opinion, not a measured fact.' },
  { kind: 'unverified', text: 'Not yet checked against the primary text.' },
]
const RULES = [
  'Research was compiled by AI research agents working under human-set rules.',
  'Every claim cites a source that was opened and read.',
  'Sources were tiered in an advocate/skeptic trust debate.',
  'Legal, fee and threshold claims need an opened tier A or B source.',
  'Claims were re-checked against primary texts.',
  'Every source link is checked automatically.',
]
const card = 'rounded-2xl border bg-card p-5 text-card-foreground shadow-card md:p-6 dark:shadow-none'

export default function Method() {
  const ls = meta.link_status
  const working = ls.ok + ls.redirect
  const checked = meta.sources - ls.unchecked - ls.none
  const questions = openQuestions.map((q) => ({ ...q, ids: q.fact_ids.filter((id) => getFact(id)) }))
  return (
    <section id="method" className="scroll-mt-16 py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <SectionHeader id="method" eyebrow="Method" title="How to read this site, and how it was checked" lede="What the badges mean, who did the research, and what is still unsettled." />
        <div className="grid grid-cols-12 gap-4">
          <Expandable title="How to read this site" className="col-span-12 lg:col-span-7" render={() => (
          <div className={`${card} h-full`}>
            <h3 className="pr-10 text-lg font-bold">How to read this site</h3>
            <p className="mt-2 text-sm text-muted-foreground">Every source has a trust tier.</p>
            <ul className="mt-3 space-y-3">
              {TIERS.map((t) => (
                <li key={t.tier} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                  <span className="shrink-0 sm:w-44"><TrustBadge tier={t.tier} /></span>
                  <span className="text-sm text-muted-foreground">{t.text}</span>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-sm text-muted-foreground">Claims also carry a label for what kind of claim they are.</p>
            <ul className="mt-3 space-y-3">
              {KINDS.map((k) => (
                <li key={k.kind} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                  <span className="shrink-0 sm:w-44">
                    {k.kind === 'unverified' ? <Badge variant="outline" className="rounded-full border-warn/50 text-warn">unverified</Badge> : <ConfidenceBadge kind={k.kind} />}
                  </span>
                  <span className="text-sm text-muted-foreground">{k.text}</span>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-sm text-muted-foreground">
              A fact chip like <FactChip ids="WS3-011" /> opens the claim, its source, the tier and the date it was opened.
            </p>
          </div>
          )} />

          <Expandable title="How it was researched and verified" className="col-span-12 lg:col-span-5" render={() => (
          <div className={`${card} h-full`}>
            <h3 className="pr-10 text-lg font-bold">How it was researched and verified</h3>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
              {RULES.map((r) => <li key={r}>{r}</li>)}
            </ul>
            <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
              {(['A', 'B', 'C'] as const).map((t) => (
                <div key={t} className="rounded-xl bg-muted p-3">
                  <dt className="text-xs text-muted-foreground">Tier {t}</dt>
                  <dd className="text-xl font-extrabold tabular-nums">{meta.tiers[t]}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm tabular-nums">
              <strong>{working} of {meta.sources}</strong> links verified working; {ls.blocked} blocked automated checks (site up, checked by hand where possible); archived copies for {meta.archived}.
            </p>
            <p className="mt-2 text-xs text-muted-foreground tabular-nums">
              {checked} checked, {ls.error} errors, {ls.dead} dead, {ls.unchecked} not yet checked. {meta.facts} facts, {meta.requirements} filing requirements, {meta.weak_nodes} weakly supported nodes.
            </p>
          </div>
          )} />

          <Expandable title="Open questions" className="col-span-12 lg:col-span-8" render={(mode) => (
          <div className={`${card} h-full`}>
            <h3 className="pr-10 text-lg font-bold">Open questions</h3>
            <p className="mt-2 text-sm text-muted-foreground">Where sources disagree, both figures stay visible until a primary text settles it.</p>
            <ul className={mode === 'full' ? 'mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3' : 'mt-3 grid gap-3 sm:grid-cols-2'}>
              {questions.map((q) => (
                <li key={q.title} className="rounded-xl border bg-background p-4">
                  <p className="font-semibold">{q.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{q.detail}</p>
                  {q.ids.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {q.ids.map((id) => <FactChip key={id} ids={id} />)}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
          )} />

          <div className="col-span-12 rounded-2xl bg-primary p-5 text-primary-foreground md:p-6 lg:col-span-4">
            <h3 className="text-lg font-bold">Disclaimer</h3>
            <p className="mt-2 text-sm">{DISCLAIMER}</p>
          </div>
        </div>
      </div>
    </section>
  )
}

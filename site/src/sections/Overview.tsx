import { BentoGrid, SPAN } from '@/components/BentoGrid'
import { DetailCard, factDetail } from '@/components/DetailDialog'
import { Expandable } from '@/components/Expandable'
import { FactChip } from '@/components/FactChip'
import { SectionHeader } from '@/components/SectionHeader'
import { StatTile } from '@/components/StatTile'
import { getBody, getFact, growthPhases } from '@/lib/data'

const num = (id: string) => Number(String(getFact(id)?.value ?? '0').replace(/,/g, ''))
const val = (id: string) => getFact(id)?.value ?? ''

const CHANGES = [
  {
    title: 'ECI delisted inactive parties',
    body: 'ECI struck unrecognised parties off its list in two rounds in 2025. A delisted party loses its Sec 29B/29C, tax and symbol benefits.',
    ids: ['WS1-031', 'WS1-032', 'WS1-033'],
  },
  {
    title: 'Electoral bonds are gone',
    body: 'The Supreme Court struck down the scheme on 15 Feb 2024. No successor scheme was found, so electoral trusts are the main corporate channel.',
    ids: ['WS2-048', 'WS2-050'],
  },
  {
    title: 'Hyderabad civic map redrawn',
    body: 'GHMC grew to 300 wards after the Dec 2025 merger, then split into three corporations. No poll schedule yet.',
    ids: ['WS3-039', 'WS3-040'],
  },
]

export default function Overview() {
  const ghmc = getBody('body:ghmc')
  return (
    <section id="overview" className="scroll-mt-16 py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <SectionHeader
          id="overview"
          eyebrow="Overview"
          title="Five phases, three changes"
          lede={`The whole route is ${growthPhases.map((p) => p.label.split(' (')[0].toLowerCase()).join(', ')}. These are the numbers that frame it.`}
        />
        <Expandable title="Key numbers" description="The numbers that frame the route, and what changed." className="pt-10">
        <BentoGrid>
          <StatTile size="md" tone="feature" label="Registration fee" value={`Rs ${num('WS1-010').toLocaleString('en-IN')}`} factIds="WS1-010">
            Non-refundable demand draft with the Sec 29A application
          </StatTile>
          <StatTile size="md" label="Member affidavits" value={num('WS1-011')} unit="electors" factIds="WS1-011">
            Each with roll extract or EPIC copy
          </StatTile>
          <StatTile size="md" label="Time to registration" value={val('WS1-028')} unit="months" factIds="WS1-028">
            Realistic estimate, filing to certificate
          </StatTile>
          <StatTile size="md" label="Parties delisted by ECI" value={num('WS2-041')} unit="in 2025" factIds="WS2-041">
            Two rounds of unrecognised parties
          </StatTile>
          <StatTile size="md" label="Electoral bonds" value="Struck down" factIds={['WS2-048', 'WS2-050']}>
            No successor scheme found
          </StatTile>
          <StatTile size="md" label="GHMC wards" value={Number(ghmc?.seats.TG ?? 0)} unit="wards" factIds="WS3-039">
            After the Dec 2025 merger
          </StatTile>
          {CHANGES.map((c) => (
            <DetailCard
              key={c.title}
              detail={factDetail(c.title, c.ids, c.body, 'What changed')}
              className={`${SPAN.md} rounded-2xl border bg-card p-5 text-card-foreground shadow-card dark:shadow-none md:p-6`}
              bodyClassName="justify-between gap-3"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-primary">What changed</p>
                <h3 className="mt-1 text-xl font-semibold">{c.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{c.body}</p>
              </div>
              <div className="flex justify-end"><FactChip ids={c.ids} /></div>
            </DetailCard>
          ))}
        </BentoGrid>
        </Expandable>
      </div>
    </section>
  )
}

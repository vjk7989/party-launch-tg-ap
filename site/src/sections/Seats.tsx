import { BentoGrid, BentoTile } from '@/components/BentoGrid'
import { BoothMath } from '@/components/BoothMath'
import { DetailCard } from '@/components/DetailDialog'
import { Expandable } from '@/components/Expandable'
import { FactChip } from '@/components/FactChip'
import { phaseDetail, phaseHighlight } from '@/components/PhaseLadder'
import { SeatField, StateToggle, type SeatMark } from '@/components/SeatField'
import { SectionHeader } from '@/components/SectionHeader'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAppState } from '@/hooks/useAppState'
import { assembly, bodies, getFact, getThreshold, growthPhases, STATE_NAME, thresholdValue, type StateCode } from '@/lib/data'
import { cn } from '@/lib/utils'

const STATES: StateCode[] = ['TG', 'AP']
const HOUSES = ['body:assembly', 'body:lok-sabha', 'body:rajya-sabha', 'body:council']
const LOCAL = ['body:ghmc', 'body:municipal', 'body:zptc-mptc', 'body:gram-panchayat']
const ROLL: { label: string; ids: Record<StateCode, string> }[] = [
  { label: 'Electors (Assembly roll)', ids: { TG: 'WS3-010', AP: 'WS3-013' } },
  { label: 'Polling stations', ids: { TG: 'WS3-011', AP: 'WS3-014' } },
]

const show = (v: number | string | null | undefined) => (v == null ? 'n/a' : typeof v === 'number' ? v.toLocaleString('en-IN') : v)
const seatsOf = (b: { seats: unknown }, s: StateCode) => (b.seats as Record<StateCode, number | string | null>)[s]

export default function Seats() {
  const [state, setState] = useAppState()
  const mark = (id: string, label: string): SeatMark => {
    const t = getThreshold(id)
    return { id, label, seats: t ? Number(thresholdValue(t, state)) : 0 }
  }
  const marks = [mark('thr:para6a-iii', 'recognition'), mark('thr:lop', 'Leader of Opposition'), mark('thr:majority', 'majority')]
  const th = (s: StateCode) => (cls: string) => cn(cls, s === state && 'bg-accent font-semibold')

  return (
    <section id="seats" className="scroll-mt-16 py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <SectionHeader
          id="seats"
          eyebrow="Seats"
          title="Wards, MLAs and MPs needed"
          lede="How big each house is, which local bodies run on party symbols, and the seat target for each growth phase."
        />
        <div className="mb-4"><StateToggle state={state} onChange={setState} /></div>
        <BentoGrid>
          <BentoTile size="lg" className="flex flex-col justify-between gap-3">
            <Expandable title={`Assembly seat chart (${STATE_NAME[state]})`} description="Every seat in the Assembly, with the recognition, opposition and majority marks." render={(m) => <div className={m === 'full' ? 'mx-auto max-w-5xl' : ''}><SeatField total={assembly.seats[state]} state={state} thresholds={marks} legend /></div>} />
            <div className="flex justify-end"><FactChip ids={assembly.fact_ids} /></div>
          </BentoTile>

          <BentoTile size="lg" className="overflow-x-auto">
            <Expandable title="Houses" description="Size of each house for Telangana and Andhra Pradesh, with electors and polling stations.">
            <h3 className="mb-3 pr-10 text-xl font-semibold">Houses</h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>House</TableHead>
                  {STATES.map((s) => <TableHead key={s} className={th(s)('text-right')}>{s}</TableHead>)}
                  <TableHead className="text-right">Source</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {HOUSES.map((id) => bodies.find((b) => b.id === id)).map((b) => b && (
                  <TableRow key={b.id}>
                    <TableCell>{b.label}</TableCell>
                    {STATES.map((s) => <TableCell key={s} className={th(s)('text-right tabular-nums')}>{show(seatsOf(b, s))}</TableCell>)}
                    <TableCell className="text-right"><FactChip ids={b.fact_ids.slice(0, 2)} /></TableCell>
                  </TableRow>
                ))}
                {ROLL.map((r) => (
                  <TableRow key={r.label}>
                    <TableCell>{r.label}</TableCell>
                    {STATES.map((s) => <TableCell key={s} className={th(s)('text-right tabular-nums')}>{getFact(r.ids[s])?.value}</TableCell>)}
                    <TableCell className="text-right"><FactChip ids={[r.ids.TG, r.ids.AP]} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </Expandable>
          </BentoTile>

          <BentoTile size="full"><BoothMath state={state} /></BentoTile>

          <BentoTile size="full">
            <Expandable title="Local bodies" description="Which local bodies are contested on party symbols, and their size in the selected state.">
            <h3 className="mb-3 pr-10 text-xl font-semibold">Local bodies</h3>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {LOCAL.map((id) => bodies.find((x) => x.id === id)).map((b) => b && (
                <DetailCard
                  as="li"
                  key={b.id}
                  className="rounded-2xl border bg-card p-4"
                  bodyClassName="justify-between"
                  detail={{
                    title: b.label,
                    eyebrow: 'Local body',
                    summary: b.note,
                    factIds: b.fact_ids,
                    sections: [
                      { heading: 'Seats', body: <ul className="list-disc space-y-1 pl-4">{STATES.map((s) => <li key={s}><strong>{STATE_NAME[s]}:</strong> {show(seatsOf(b, s))}</li>)}</ul> },
                      { heading: 'Party symbols', body: <p>{b.party_symbol ? 'Contested on party symbols.' : 'Not contested on party symbols.'}</p> },
                    ],
                  }}
                >
                  <div>
                    <p className="font-semibold">{b.label}</p>
                    <p className="text-2xl font-extrabold tabular-nums">{show(seatsOf(b, state))}</p>
                    <Badge variant={b.party_symbol ? 'default' : 'outline'} className="mt-1 rounded-full">
                      {b.party_symbol ? 'Contested on party symbols' : 'No party symbols'}
                    </Badge>
                    <p className="mt-2 text-sm text-muted-foreground">{b.note}</p>
                  </div>
                  <div className="flex justify-end"><FactChip ids={b.fact_ids.slice(0, 3)} /></div>
                </DetailCard>
              ))}
            </ul>
            </Expandable>
          </BentoTile>

          <BentoTile size="full">
            <Expandable title={`Recommended target per phase (${state})`} description="Seats to win or contest at each growth phase.">
            <h3 className="mb-3 pr-10 text-xl font-semibold">Recommended target per phase ({state})</h3>
            <ol className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
              {growthPhases.map((p) => {
                const h = phaseHighlight(p, state)
                return (
                  <DetailCard as="li" key={p.id} className="rounded-2xl bg-accent p-4" bodyClassName="justify-between" detail={phaseDetail(p, state)}>
                    <div>
                      <p className="text-sm font-medium">{p.order}. {p.label.split(' (')[0]}</p>
                      <p className="text-2xl font-extrabold tabular-nums">{h.won > 0 ? `${h.won} MLAs` : h.contest ? `${h.contest} contested` : 'No seats'}</p>
                      <p className="text-sm text-muted-foreground">{p.elected?.[state]}</p>
                      {p.seats_alt && <p className="text-sm text-muted-foreground">{p.seats_alt}</p>}
                    </div>
                    <div className="flex justify-end"><FactChip ids={p.fact_ids.slice(0, 3)} /></div>
                  </DetailCard>
                )
              })}
            </ol>
            </Expandable>
          </BentoTile>
        </BentoGrid>
      </div>
    </section>
  )
}

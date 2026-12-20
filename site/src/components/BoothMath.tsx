import { ConfidenceBadge } from '@/components/ConfidenceBadge'
import { Expandable } from '@/components/Expandable'
import { FactChip } from '@/components/FactChip'
import { phaseHighlight } from '@/components/PhaseLadder'
import { assembly, getFact, growthPhases, type StateCode } from '@/lib/data'

const BOOTH_IDS: Record<StateCode, string> = { TG: 'WS3-011', AP: 'WS3-014' }
const ELECTOR_IDS: Record<StateCode, string> = { TG: 'WS3-010', AP: 'WS3-013' }
const PER_BOOTH = { min: 15, max: 18 } // WS4-015: YSRCP booth team of 15-18
const POLL_DAY = 3 // WS4-001: 1 polling agent + 2 relievers

const parse = (id: string) => Number(String(getFact(id)?.value ?? '').replace(/[^\d]/g, ''))
const fmt = (n: number) => Math.round(n).toLocaleString('en-IN')

/** Booth arithmetic: booths, voters and workers per booth, and workers needed at each growth phase. Derived rows are estimates. */
export function BoothMath({ state }: { state: StateCode }) {
  return <Expandable title={`Booth arithmetic (${state})`} description="Booths, voters and workers per booth, and workers needed at each growth phase." render={(m) => <Booths state={state} full={m === 'full'} />} />
}

function Booths({ state, full }: { state: StateCode; full: boolean }) {
  const booths = parse(BOOTH_IDS[state])
  const electors = parse(ELECTOR_IDS[state])
  const acs = assembly.seats[state]
  const boothsPerAC = booths / acs
  const rows = [
    ...growthPhases.map((p) => {
      const h = phaseHighlight(p, state)
      return { key: p.id, label: p.label.split(' (')[0], seats: h.won > 0 ? h.won : (h.contest ?? 0) }
    }).filter((r) => r.seats > 0),
    { key: 'full', label: 'Every constituency (full coverage)', seats: acs },
  ]
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="pr-10 text-xl font-semibold">Booth arithmetic ({state})</h3>
        <p className="mt-1 text-sm text-muted-foreground">One booth team per polling station is the unit of ground strength. Workers needed grow with the constituencies you contest.</p>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl bg-muted p-3"><dt className="text-xs text-muted-foreground">Booths</dt><dd className="text-xl font-extrabold tabular-nums">{fmt(booths)}</dd></div>
        <div className="rounded-2xl bg-muted p-3"><dt className="text-xs text-muted-foreground">Booths per constituency</dt><dd className="text-xl font-extrabold tabular-nums">~{fmt(boothsPerAC)}</dd></div>
        <div className="rounded-2xl bg-muted p-3"><dt className="text-xs text-muted-foreground">Voters per booth</dt><dd className="text-xl font-extrabold tabular-nums">~{fmt(electors / booths)}</dd></div>
        <div className="rounded-2xl bg-muted p-3"><dt className="text-xs text-muted-foreground">Workers per booth</dt><dd className="text-xl font-extrabold tabular-nums">{PER_BOOTH.min}-{PER_BOOTH.max}</dd></div>
      </dl>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <ConfidenceBadge kind="estimate" level="low" />
        Per-constituency and per-booth figures are computed from reported counts. 15-18 per booth is one party's reported team size.
      </div>
      <div className="overflow-x-auto">
        <table className={`w-full ${full ? 'text-base' : 'text-sm'}`}>
          <caption className="sr-only">Workers needed by growth phase, {state}</caption>
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th scope="col" className="py-2 pr-3 font-medium">Phase</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Seats</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Booths</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Team workers</th>
              <th scope="col" className="py-2 pl-3 text-right font-medium">Polling-day agents</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const b = r.seats * boothsPerAC
              return (
                <tr key={r.key} className="border-b last:border-0">
                  <th scope="row" className="py-2 pr-3 text-left font-medium">{r.label}</th>
                  <td className="px-3 py-2 text-right tabular-nums">{r.seats}</td>
                  <td className="px-3 py-2 text-right tabular-nums">~{fmt(b)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">~{fmt(b * PER_BOOTH.min)}-{fmt(b * PER_BOOTH.max)}</td>
                  <td className="py-2 pl-3 text-right tabular-nums">~{fmt(b * POLL_DAY)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Seats = MLAs targeted in that phase (or constituencies to contest for the symbol phase). This is a floor, since a party contests more seats than it wins.</p>
      <div className="flex justify-end"><FactChip ids={[BOOTH_IDS[state], ELECTOR_IDS[state], 'WS4-015', 'WS4-020', 'WS4-021', 'WS4-001']} /></div>
    </div>
  )
}

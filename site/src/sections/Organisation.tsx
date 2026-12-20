import { BentoGrid, BentoTile } from '@/components/BentoGrid'
import { ConfidenceBadge } from '@/components/ConfidenceBadge'
import { FactChip } from '@/components/FactChip'
import { OrgTree } from '@/components/OrgTree'
import { aiMid, aiRange, GROUP_META } from '@/components/RoleNode'
import { SectionHeader } from '@/components/SectionHeader'
import { roles, type RoleGroup } from '@/lib/data'

const GROUPS = Object.keys(GROUP_META) as RoleGroup[]
const withAi = roles.filter((r) => r.ai)
const ranked = [...withAi].sort((a, b) => (aiMid(b) as number) - (aiMid(a) as number))
const most = ranked[0]
const least = ranked[ranked.length - 1]
const groupAvg = GROUPS.map((g) => {
  const xs = withAi.filter((r) => r.group === g)
  return { g, n: xs.length, avg: xs.length ? xs.reduce((s, r) => s + (aiMid(r) as number), 0) / xs.length : null }
})

export default function Organisation() {
  return (
    <>
      <section id="organisation" className="scroll-mt-16 py-16 md:py-24">
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <SectionHeader
            id="organisation"
            eyebrow="Organisation"
            title="Who does what, and the AI share"
            lede="Hover or focus a role for a preview; click, tap or press Enter to pin its responsibilities, cost, compliance duties and the share of its work AI could take on."
          />
          <BentoGrid className="mb-6">
            <BentoTile size="sm" feature>
              <p className="text-sm opacity-80">Roles in the chart</p>
              <p className="mt-1 text-5xl font-extrabold tabular-nums">{roles.length}</p>
              <p className="mt-2 text-sm opacity-80">in four branches, from President to household leader</p>
            </BentoTile>
            <BentoTile size="lg">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">Average AI share by branch (midpoint)</p>
                <ConfidenceBadge kind="estimate" />
              </div>
              <ul className="space-y-2">
                {groupAvg.map(({ g, n, avg }) => (
                  <li key={g} className="grid grid-cols-[minmax(0,10rem)_1fr_3rem] items-center gap-3 text-sm">
                    <span className="truncate">{GROUP_META[g].label}</span>
                    <span className="h-2.5 rounded-full bg-border" aria-hidden>
                      <span className="block h-full rounded-full" style={{ width: `${avg ?? 0}%`, background: GROUP_META[g].color }} />
                    </span>
                    <span className="text-right font-semibold tabular-nums" title={`${n} roles with an estimate`}>{avg === null ? 'n/a' : `${Math.round(avg)}%`}</span>
                  </li>
                ))}
              </ul>
            </BentoTile>
            {[
              { label: 'Most AI-exposed', r: most },
              { label: 'Least AI-exposed', r: least },
            ].map(({ label, r }) =>
              r ? (
                <BentoTile key={label} size="sm">
                  <p className="text-sm text-muted-foreground">{label}</p>
                  <p className="mt-1 text-lg font-extrabold leading-snug">{r.name}</p>
                  <p className="text-2xl font-extrabold tabular-nums text-primary">{aiRange(r)}</p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <ConfidenceBadge kind="estimate" />
                    {r.ai && <FactChip ids={r.ai.fact_ids} />}
                  </div>
                </BentoTile>
              ) : null,
            )}
          </BentoGrid>
          <OrgTree />
        </div>
      </section>
    </>
  )
}

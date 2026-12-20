import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { FactChip } from '@/components/FactChip'
import { ComplianceCard, SeverityBadge, moneyText } from '@/components/ComplianceCard'
import type { Requirement } from '@/lib/data'
import { authorityGroup, categoryOf, hasPenalty, type SortKey } from '@/lib/compliance'

const COLS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Requirement' },
  { key: 'authority', label: 'Authority' },
  { key: 'due', label: 'Due / trigger' },
  { key: 'fee', label: 'Official fee' },
  { key: 'pro', label: 'Professional cost' },
]

export interface ComplianceTableProps {
  items: Requirement[] // already filtered and sorted
  sort: SortKey
  dir: 'asc' | 'desc'
  onSort: (key: SortKey) => void
}

/** Dense sortable table. Sort buttons are real buttons; aria-sort reflects state. */
export function ComplianceTable({ items, sort, dir, onSort }: ComplianceTableProps) {
  const [picked, setPicked] = useState<Requirement | null>(null)
  const opener = useRef<HTMLElement | null>(null)
  return (
    <>
    <div className="overflow-x-auto rounded-2xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            {COLS.map((c) => {
              const active = sort === c.key
              const Icon = !active ? ArrowUpDown : dir === 'asc' ? ArrowUp : ArrowDown
              return (
                <TableHead key={c.key} aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  <button type="button" onClick={() => onSort(c.key)} className="inline-flex min-h-8 items-center gap-1 font-semibold focus-visible:outline-2 focus-visible:outline-ring">
                    {c.label}<Icon className="size-3.5" aria-hidden />
                  </button>
                </TableHead>
              )
            })}
            <TableHead>Penalty</TableHead>
            <TableHead>Source</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 && (
            <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">No requirements match these filters.</TableCell></TableRow>
          )}
          {items.map((r) => (
            <TableRow key={r.id} className="relative cursor-pointer align-top hover:bg-muted/50">
              <TableCell className="min-w-56 whitespace-normal">
                <p className="font-medium">
                  <button type="button" onClick={(e) => { opener.current = e.currentTarget; setPicked(r) }} aria-haspopup="dialog" title="Open full details" className="rounded-md text-left hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring after:absolute after:inset-0 after:content-['']">{r.form && <span className="mr-1 font-mono text-xs">{r.form}</span>}{r.name}</button>
                </p>
                <p className="mt-1 flex flex-wrap gap-1">
                  <Badge variant="secondary" className="rounded-full">{categoryOf(r)}</Badge>
                  <Badge variant="outline" className="rounded-full capitalize">{r.applies_to}</Badge>
                </p>
              </TableCell>
              <TableCell className="whitespace-normal">{authorityGroup(r.authority) === 'Not specified' ? 'Not specified' : r.authority}</TableCell>
              <TableCell className="min-w-40 whitespace-normal">{r.due?.trim() || 'n/a'}</TableCell>
              <TableCell className="whitespace-normal tabular-nums">{moneyText(r.fee_inr, r.fee_text)}</TableCell>
              <TableCell className="whitespace-normal tabular-nums">{moneyText(r.pro_cost_inr, r.pro_cost_text)}</TableCell>
              <TableCell className="whitespace-normal">{hasPenalty(r) ? <span className="space-y-1"><SeverityBadge severity={r.penalty!.severity} /><span className="block text-xs">{r.penalty!.text}</span></span> : 'n/a'}</TableCell>
              <TableCell className="relative z-10">{r.fact_ids?.length > 0 && <FactChip ids={r.fact_ids} />}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
    <Dialog open={!!picked} onOpenChange={(o) => { if (!o) setPicked(null) }}>
      <DialogContent onCloseAutoFocus={(e) => { e.preventDefault(); opener.current?.focus() }} className="max-h-[88vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
        <DialogTitle className="sr-only">{picked?.name}</DialogTitle>
        <DialogDescription className="sr-only">Full details of this requirement</DialogDescription>
        {picked && <div className="mt-4 [&_article]:border-0 [&_article]:p-0 [&_article]:shadow-none"><ComplianceCard req={picked} inDialog /></div>}
      </DialogContent>
    </Dialog>
    </>
  )
}

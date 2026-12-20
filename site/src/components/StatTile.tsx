import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BentoTile, type BentoSize } from '@/components/BentoGrid'
import { DetailDialog } from '@/components/DetailDialog'
import { FactChip } from '@/components/FactChip'
import { cn } from '@/lib/utils'

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function useCountUp(target: number) {
  const [v, setV] = useState(target)
  const first = useRef(true)
  useEffect(() => {
    if (!first.current || reduced()) return
    first.current = false
    const t0 = performance.now()
    let raf = 0
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 700)
      setV(Math.round(target * (1 - (1 - p) ** 3)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    setV(0)
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target])
  return v
}

export interface StatTileProps {
  label: string
  value: number | string
  unit?: string
  range?: string
  factIds: string | string[]
  size?: BentoSize
  tone?: 'default' | 'feature' | 'warn'
  children?: ReactNode // one-line context
  className?: string
}

/** Big number + one-line context + FactChip bottom-right. Numeric values count up once. */
export function StatTile({ label, value, unit, range, factIds, size = 'sm', tone = 'default', children, className }: StatTileProps) {
  const counted = useCountUp(typeof value === 'number' ? value : 0)
  const [open, setOpen] = useState(false)
  const shown = typeof value === 'number' ? counted.toLocaleString('en-IN') : value
  return (
    <BentoTile size={size} feature={tone === 'feature'} className={cn('relative flex flex-col justify-between gap-3', className)}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Details: ${label}`}
        onClick={() => setOpen(true)}
        className="absolute inset-0 z-0 cursor-pointer rounded-[inherit]"
      />
      <div className="pointer-events-none relative">
        <p className={cn('text-sm', tone === 'feature' ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{label}</p>
        <p className="mt-1 text-4xl font-extrabold tabular-nums tracking-tight">
          {range ?? shown}
          {unit && <span className="ml-1.5 text-base font-medium opacity-70">{unit}</span>}
        </p>
        {children && <p className="mt-1 text-sm opacity-80">{children}</p>}
      </div>
      <div className={cn('pointer-events-none relative flex justify-end [&_button]:pointer-events-auto [&_button]:relative [&_button]:z-10', tone === 'feature' && '[&_*]:text-primary-foreground')}>
        <FactChip ids={factIds} />
      </div>
      <DetailDialog
        open={open}
        onOpenChange={setOpen}
        title={label}
        eyebrow="Detail"
        summary={<>{range ?? shown}{unit ? ` ${unit}` : ''}{typeof children === 'string' ? `. ${children}` : ''}</>}
        factIds={factIds}
      />
    </BentoTile>
  )
}

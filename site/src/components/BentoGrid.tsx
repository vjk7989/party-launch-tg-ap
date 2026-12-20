import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export type BentoSize = 'sm' | 'md' | 'lg' | 'wide' | 'full'

export const SPAN: Record<BentoSize, string> = {
  sm: 'col-span-12 sm:col-span-6 md:col-span-4 lg:col-span-3',
  md: 'col-span-12 sm:col-span-6 md:col-span-4 lg:col-span-4',
  lg: 'col-span-12 md:col-span-8 lg:col-span-6',
  wide: 'col-span-12 lg:col-span-8',
  full: 'col-span-12',
}

/** 12-column bento layout. Layout only. */
export function BentoGrid({ className, ...p }: ComponentProps<'div'>) {
  return <div className={cn('grid grid-cols-12 auto-rows-[minmax(140px,auto)] gap-4', className)} {...p} />
}

/** `feature` = the grid's single violet tile (use at most once per grid). `tall` spans two rows from md. */
export function BentoTile({
  size = 'md', tall, feature, className, ...p
}: ComponentProps<'div'> & { size?: BentoSize; tall?: boolean; feature?: boolean }) {
  return (
    <div
      className={cn(
        SPAN[size],
        tall && 'md:row-span-2',
        feature ? 'rounded-3xl bg-primary text-primary-foreground' : 'rounded-2xl border bg-card text-card-foreground shadow-card dark:shadow-none',
        'p-5 transition-shadow duration-150 ease-out hover:shadow-hover md:p-6',
        className,
      )}
      {...p}
    />
  )
}

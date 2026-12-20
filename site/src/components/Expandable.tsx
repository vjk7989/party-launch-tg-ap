import { useState, type ComponentProps, type ReactNode } from 'react'
import { Maximize2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

export type ExpandMode = 'inline' | 'full'

/** Small corner icon button (32px hit area). Always visible on touch; on hover-capable devices it fades in on hover / focus-within but stays keyboard-reachable. */
export function ExpandButton({ title, className, ...p }: { title: string } & ComponentProps<'button'>) {
  return (
    <button
      type="button"
      title="Full screen"
      aria-label={`Expand ${title}`}
      className={cn(
        'absolute z-10 grid size-8 place-items-center rounded-lg border bg-card/90 text-muted-foreground shadow-sm transition-opacity duration-150 hover:bg-muted hover:text-foreground focus-visible:opacity-100 motion-reduce:transition-none print:hidden',
        '[@media(hover:hover)]:opacity-0 group-hover/exp:opacity-100 group-focus-within/exp:opacity-100',
        className,
      )}
      {...p}
    >
      <Maximize2 className="size-4" aria-hidden />
    </button>
  )
}

/**
 * Wraps any block with a corner button that opens it large in a dialog (96vw x 92vh; whole viewport below 640px).
 * `render` draws both the inline block and the full view (and gets `close`); without it the children are drawn again at full width.
 * `placement="above"` puts the button just above the block, for tables whose corner holds content.
 */
export function Expandable({
  title, description, render, children, className, placement = 'inside',
}: {
  title: string
  description?: string
  render?: (mode: ExpandMode, close: () => void) => ReactNode
  children?: ReactNode
  className?: string
  placement?: 'inside' | 'above'
}) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <div className={cn('group/exp relative', className)}>
      {render ? render('inline', close) : children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <ExpandButton title={title} className={placement === 'above' ? '-top-10 right-0' : 'right-2 top-2'} />
        </DialogTrigger>
        <DialogContent className="h-dvh w-dvw max-w-none! grid-rows-[auto_minmax(0,1fr)] gap-4 rounded-none p-4 sm:h-[92vh] sm:w-[96vw] sm:max-w-[96vw]! sm:rounded-2xl sm:p-6">
          <DialogHeader className="pr-10">
            <DialogTitle className="text-xl font-extrabold leading-snug">{title}</DialogTitle>
            <DialogDescription className={description ? undefined : 'sr-only'}>{description ?? `${title}, full screen view`}</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 overflow-auto">{render ? render('full', close) : children}</div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

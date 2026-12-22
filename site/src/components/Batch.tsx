import { Children, useState, type ComponentProps, type ElementType } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/button'
import { cn, focusItem } from '@/lib/utils'

/**
 * A list that shows its first 6 children below md until "Show all N". CSS only: every item stays in the DOM, desktop is unchanged.
 * `full` (the full-screen view) always shows everything; `suffix` says what N covers when it is not the whole list.
 */
export function Batch({ as: Tag = 'div', full, suffix, className, children, ...p }: { as?: ElementType; full?: boolean; suffix?: string } & ComponentProps<'div'>) {
  const [opened, setAll] = useState(false)
  const all = full || opened
  const count = Children.toArray(children).length
  return (
    <>
      <Tag className={cn(className, !all && 'max-md:[&>*:nth-child(n+7)]:hidden')} {...p}>{children}</Tag>
      {!all && count > 6 && (
        <Button variant="outline" className="mt-3 min-h-11 w-full rounded-xl md:hidden" aria-expanded={false} onClick={(e) => {
          const list = e.currentTarget.previousElementSibling
          flushSync(() => setAll(true))
          focusItem(list?.children[6])
        }}>Show all {count}{suffix && ` ${suffix}`}</Button>
      )}
    </>
  )
}

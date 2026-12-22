import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Moves focus to an item that was just revealed, without scrolling; used when the button that revealed it goes away. */
export function focusItem(el: Element | null | undefined) {
  if (!(el instanceof HTMLElement)) return
  if (!el.matches('a[href], button, input, select, textarea, [tabindex]')) el.tabIndex = -1
  el.focus({ preventScroll: true })
}

import { useEffect, useSyncExternalStore } from 'react'

// Fact id opened by a #fact-WSn-nnn deep link (rendered by <FactDialog />).
let openFact: string | null = null
const listeners = new Set<() => void>()
export function setOpenFact(id: string | null) {
  openFact = id
  listeners.forEach((l) => l())
}
export function useOpenFact(): string | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => openFact,
    () => null,
  )
}

function focusTarget(id: string, tries = 8) {
  const el = document.getElementById(id)
  if (!el) {
    if (tries > 0) setTimeout(() => focusTarget(id, tries - 1), 100)
    return
  }
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1')
  el.scrollIntoView({ block: 'center' })
  el.focus({ preventScroll: true })
}

function scrollToId(id: string, tries = 8) {
  const el = document.getElementById(id)
  if (!el) {
    if (tries > 0) setTimeout(() => scrollToId(id, tries - 1), 100)
    return
  }
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
}

/**
 * Deep links. Plain #name hashes are scrolled to on load (React renders after the browser's anchor jump); later changes are left to the browser.
 * #fact-WS1-010 opens that fact's source dialog; #role-x and #req-x scroll to and focus the element with that id.
 */
export function useHashTarget() {
  useEffect(() => {
    const run = (initial = false) => {
      let h = location.hash.slice(1)
      try {
        h = decodeURIComponent(h)
      } catch {
        /* keep raw */
      }
      const fact = /^fact-(WS\d+-\d+v?)$/.exec(h)
      if (fact) setOpenFact(fact[1])
      else if (/^(role|req)-/.test(h)) focusTarget(h)
      else if (initial && h) scrollToId(h)
    }
    run(true)
    const onHash = () => run()
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
}

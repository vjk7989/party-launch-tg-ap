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

/**
 * Deep links. Plain #name hashes are left to the browser.
 * #fact-WS1-010 opens that fact's source dialog; #role-x and #req-x scroll to and focus the element with that id.
 */
export function useHashTarget() {
  useEffect(() => {
    const run = () => {
      const h = decodeURIComponent(location.hash.slice(1))
      const fact = /^fact-(WS\d+-\d+v?)$/.exec(h)
      if (fact) setOpenFact(fact[1])
      else if (/^(role|req)-/.test(h)) focusTarget(h)
    }
    run()
    window.addEventListener('hashchange', run)
    return () => window.removeEventListener('hashchange', run)
  }, [])
}

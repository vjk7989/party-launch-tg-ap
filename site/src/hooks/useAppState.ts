import { useSyncExternalStore } from 'react'
import type { StateCode } from '@/data/types'

const KEY = 'party-site-state'
let current: StateCode = 'TG'
try {
  const v = localStorage.getItem(KEY)
  if (v === 'TG' || v === 'AP') current = v
} catch {
  /* storage unavailable: keep default */
}
const listeners = new Set<() => void>()

export function setAppState(next: StateCode) {
  current = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l())
}

/** Global TG | AP toggle shared by every section. */
export function useAppState(): [StateCode, (s: StateCode) => void] {
  const state = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => current,
    () => 'TG' as StateCode,
  )
  return [state, setAppState]
}

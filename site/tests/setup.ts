// Browser API stubs jsdom lacks. Only applied in jsdom test files.
import { afterEach } from 'vitest'

if (typeof window !== 'undefined') {
  const { cleanup } = await import('@testing-library/react')
  afterEach(() => cleanup())

  if (!window.matchMedia) {
    // Desktop width: OrgTree renders the full (uncollapsed) tree.
    window.matchMedia = (query: string) =>
      ({
        matches: /min-width/.test(query),
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList
  }
  class NoopObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
  }
  const w = window as unknown as Record<string, unknown>
  w.IntersectionObserver ??= NoopObserver
  w.ResizeObserver ??= NoopObserver
  Element.prototype.scrollIntoView ??= function () {}
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.scrollTo ??= function () {}
  window.scrollTo = () => {}
}

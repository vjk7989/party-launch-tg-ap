// @vitest-environment jsdom
// Sub-task B: sticky nav, compact Sections sheet, --nav-h, state toggle + live region, ThemeToggle.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Nav } from '@/components/Nav'
import { StateToggle } from '@/components/SeatField'
import { ThemeToggle } from '@/components/ThemeToggle'
import { setAppState, useAppState } from '@/hooks/useAppState'
import { SECTIONS } from '@/lib/sections'

const origMatchMedia = window.matchMedia
const origRO = (window as unknown as Record<string, unknown>).ResizeObserver
const origIO = (window as unknown as Record<string, unknown>).IntersectionObserver

function mockMatchMedia(dark: boolean) {
  window.matchMedia = ((query: string) =>
    ({
      matches: /prefers-color-scheme:\s*dark/.test(query) ? dark : /min-width/.test(query),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList) as typeof window.matchMedia
}

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
  document.documentElement.style.removeProperty('--nav-h')
  history.replaceState(null, '', '/')
  mockMatchMedia(false)
  setAppState('TG')
})

afterEach(() => {
  vi.restoreAllMocks()
  window.matchMedia = origMatchMedia
  const w = window as unknown as Record<string, unknown>
  w.ResizeObserver = origRO
  w.IntersectionObserver = origIO
  localStorage.clear()
  delete document.documentElement.dataset.theme
  document.documentElement.style.removeProperty('--nav-h')
  history.replaceState(null, '', '/')
})

const nav = () => screen.getByRole('navigation', { name: 'Sections' })
const status = () => nav().querySelector('[role="status"]') as HTMLElement

describe('Nav: sticky + compact bar', () => {
  it('is sticky at every width (unprefixed sticky top-0, not only min-[900px]:sticky)', () => {
    render(<Nav />)
    const cls = nav().className.split(/\s+/)
    expect(cls).toContain('sticky')
    expect(cls).toContain('top-0')
    expect(cls).not.toContain('min-[900px]:sticky')
  })

  it('compact bar is hidden from 900px, desktop link row is hidden below 900px', () => {
    render(<Nav />)
    const trigger = screen.getByRole('button', { name: 'Sections' })
    const compact = trigger.closest('div.min-\\[900px\\]\\:hidden')
    expect(compact).not.toBeNull()
    const row = nav().querySelector('ul')!
    expect(row.className.split(/\s+/)).toEqual(expect.arrayContaining(['hidden', 'min-[900px]:flex']))
  })

  it('Sections sheet is closed initially', () => {
    render(<Nav />)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'Sections' }).getAttribute('aria-expanded')).toBe('false')
  })

  it('"Sections" button opens a sheet listing ALL sections, each a link to #id, in order', () => {
    render(<Nav />)
    fireEvent.click(screen.getByRole('button', { name: 'Sections' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Sections')).toBeTruthy()
    const links = within(dialog).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual(SECTIONS.map((s) => `#${s.id}`))
    expect(links.map((a) => a.textContent)).toEqual(SECTIONS.map((s) => s.label))
  })

  it.each([SECTIONS[0], SECTIONS[Math.floor(SECTIONS.length / 2)], SECTIONS[SECTIONS.length - 1]])(
    'selecting "$label" closes the sheet',
    (s) => {
      render(<Nav />)
      fireEvent.click(screen.getByRole('button', { name: 'Sections' }))
      const link = within(screen.getByRole('dialog')).getByRole('link', { name: s.label })
      fireEvent.click(link)
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(screen.getByRole('button', { name: 'Sections' }).getAttribute('aria-expanded')).toBe('false')
    },
  )

  it('sheet can be reopened after a selection closed it', () => {
    render(<Nav />)
    const trigger = screen.getByRole('button', { name: 'Sections' })
    fireEvent.click(trigger)
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('link', { name: SECTIONS[1].label }))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(trigger)
    expect(within(screen.getByRole('dialog')).getAllByRole('link')).toHaveLength(SECTIONS.length)
  })

  it('shows the current section name (first section by default) and marks it aria-current in the sheet', () => {
    render(<Nav />)
    const compact = screen.getByRole('button', { name: 'Sections' }).parentElement!
    expect(compact.textContent).toContain(SECTIONS[0].label)
    fireEvent.click(screen.getByRole('button', { name: 'Sections' }))
    const current = within(screen.getByRole('dialog'))
      .getAllByRole('link')
      .filter((a) => a.getAttribute('aria-current') === 'true')
    expect(current.map((a) => a.getAttribute('href'))).toEqual([`#${SECTIONS[0].id}`])
  })

  it('current section name follows scroll-spy (IntersectionObserver hit)', () => {
    let cb: IntersectionObserverCallback | undefined
    ;(window as unknown as Record<string, unknown>).IntersectionObserver = class {
      constructor(c: IntersectionObserverCallback) {
        cb = c
      }
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }
    const target = SECTIONS[SECTIONS.length - 1]
    const el = document.createElement('section')
    el.id = target.id
    document.body.appendChild(el)
    try {
      render(<Nav />)
      expect(cb).toBeDefined()
      act(() => {
        cb!(
          [{ isIntersecting: true, target: el, boundingClientRect: { top: 0 } } as unknown as IntersectionObserverEntry],
          {} as IntersectionObserver,
        )
      })
      const compact = screen.getByRole('button', { name: 'Sections' }).parentElement!
      const label = compact.querySelector('span[aria-hidden]:not(.max-\\[420px\\]\\:sr-only)')
      expect(compact.textContent).toContain(target.label)
      expect(label?.textContent).toBe(target.label)
    } finally {
      el.remove()
    }
  })
})

describe('Nav: --nav-h', () => {
  it('sets --nav-h on :root as a px string from the measured height (rounded)', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 63.6 } as DOMRect)
    render(<Nav />)
    expect(document.documentElement.style.getPropertyValue('--nav-h')).toBe('64px')
  })

  it('zero-height nav (jsdom default) still yields a valid px string', () => {
    render(<Nav />)
    expect(document.documentElement.style.getPropertyValue('--nav-h')).toMatch(/^\d+px$/)
  })

  it('updates --nav-h on resize and disconnects the ResizeObserver on unmount', () => {
    // Nav has two ResizeObservers (nav height + link-row fade); capture the one observing <nav>.
    let roCb: (() => void) | undefined
    const disconnect = vi.fn()
    const observe = vi.fn()
    ;(window as unknown as Record<string, unknown>).ResizeObserver = class {
      cb: () => void
      constructor(c: () => void) {
        this.cb = c
      }
      observe(el: Element) {
        observe(el)
        if (el.tagName === 'NAV') roCb = this.cb
      }
      unobserve() {}
      disconnect = disconnect
    }
    let h = 64
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ height: h }) as DOMRect)
    const { unmount } = render(<Nav />)
    expect(observe).toHaveBeenCalledWith(nav())
    expect(roCb).toBeDefined()
    expect(document.documentElement.style.getPropertyValue('--nav-h')).toBe('64px')
    h = 112.4
    act(() => roCb!())
    expect(document.documentElement.style.getPropertyValue('--nav-h')).toBe('112px')
    unmount()
    expect(disconnect).toHaveBeenCalled()
  })
})

describe('Nav: state toggle + live region', () => {
  it('compact toggle buttons carry full-name aria-labels inside a "State" radiogroup', () => {
    render(<Nav />)
    const group = within(nav()).getByRole('radiogroup', { name: 'State' })
    expect(within(group).getByRole('radio', { name: 'Telangana' })).toBeTruthy()
    expect(within(group).getByRole('radio', { name: 'Andhra Pradesh' })).toBeTruthy()
  })

  it('selected state is reflected via aria-checked', () => {
    render(<Nav />)
    expect(screen.getByRole('radio', { name: 'Telangana' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Andhra Pradesh' }).getAttribute('aria-checked')).toBe('false')
  })

  it('live region is polite and silent on first render', () => {
    render(<Nav />)
    expect(status()).not.toBeNull()
    expect(status().getAttribute('aria-live')).toBe('polite')
    expect(status().textContent).toBe('')
  })

  it('silent on first render even when the initial state is AP', () => {
    setAppState('AP')
    render(<Nav />)
    expect(status().textContent).toBe('')
    expect(screen.getByRole('radio', { name: 'Andhra Pradesh' }).getAttribute('aria-checked')).toBe('true')
  })

  it('switching updates app state and announces "Showing Andhra Pradesh" then "Showing Telangana"', () => {
    let seen = ''
    function Probe() {
      const [s] = useAppState()
      seen = s
      return null
    }
    render(
      <>
        <Nav />
        <Probe />
      </>,
    )
    fireEvent.click(screen.getByRole('radio', { name: 'Andhra Pradesh' }))
    expect(seen).toBe('AP')
    expect(screen.getByRole('radio', { name: 'Andhra Pradesh' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Telangana' }).getAttribute('aria-checked')).toBe('false')
    expect(status().textContent).toBe('Showing Andhra Pradesh')
    fireEvent.click(screen.getByRole('radio', { name: 'Telangana' }))
    expect(seen).toBe('TG')
    expect(status().textContent).toBe('Showing Telangana')
  })

  it('clicking the already-selected state does not announce', () => {
    render(<Nav />)
    fireEvent.click(screen.getByRole('radio', { name: 'Telangana' }))
    expect(status().textContent).toBe('')
  })

  it('external state change (another toggle) is announced too', () => {
    render(<Nav />)
    act(() => setAppState('AP'))
    expect(status().textContent).toBe('Showing Andhra Pradesh')
  })
})

describe('StateToggle default (Hero/Seats)', () => {
  it('non-compact visible label reads "Andhra Pradesh" (not "Andhra") and "Telangana"', () => {
    render(<StateToggle state="TG" onChange={() => {}} />)
    const ap = screen.getByRole('radio', { name: 'Andhra Pradesh' })
    expect(ap.textContent).toBe('Andhra Pradesh')
    expect(screen.getByRole('radio', { name: 'Telangana' }).textContent).toBe('Telangana')
  })

  it('compact variant shows short codes plus full names for lg', () => {
    render(<StateToggle compact state="AP" onChange={() => {}} />)
    const ap = screen.getByRole('radio', { name: 'Andhra Pradesh' })
    expect(ap.textContent).toContain('AP')
    expect(ap.textContent).toContain('Andhra Pradesh')
    expect(ap.getAttribute('aria-checked')).toBe('true')
  })

  it('onChange receives the clicked code', () => {
    const onChange = vi.fn()
    render(<StateToggle state="TG" onChange={onChange} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Andhra Pradesh' }))
    expect(onChange).toHaveBeenCalledWith('AP')
  })
})

describe('ThemeToggle', () => {
  const btn = () => screen.getByRole('button', { name: /Switch to (light|dark) theme/ })

  it('no stored value + prefers light -> light', () => {
    mockMatchMedia(false)
    render(<ThemeToggle />)
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(btn().getAttribute('aria-label')).toBe('Switch to dark theme')
  })

  it('no stored value + prefers dark -> light (default theme is light)', () => {
    mockMatchMedia(true)
    render(<ThemeToggle />)
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(btn().getAttribute('aria-label')).toBe('Switch to dark theme')
  })

  it('stored "light" wins over prefers dark', () => {
    localStorage.setItem('kp-theme', 'light')
    mockMatchMedia(true)
    render(<ThemeToggle />)
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('stored "dark" wins over prefers light', () => {
    localStorage.setItem('kp-theme', 'dark')
    mockMatchMedia(false)
    render(<ThemeToggle />)
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it.each(['', 'DARK', 'Light', 'blue', 'null', ' dark'])('invalid stored value %j falls back to light', (v) => {
    localStorage.setItem('kp-theme', v)
    mockMatchMedia(true)
    render(<ThemeToggle />)
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('click toggles dataset.theme, persists, and flips the aria-label (both directions)', () => {
    render(<ThemeToggle />)
    fireEvent.click(btn())
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('kp-theme')).toBe('dark')
    expect(btn().getAttribute('aria-label')).toBe('Switch to light theme')
    fireEvent.click(btn())
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('kp-theme')).toBe('light')
    expect(btn().getAttribute('aria-label')).toBe('Switch to dark theme')
  })

  it('does not write localStorage until the user clicks', () => {
    render(<ThemeToggle />)
    expect(localStorage.getItem('kp-theme')).toBeNull()
  })

  it('persisted choice survives a remount', () => {
    const { unmount } = render(<ThemeToggle />)
    fireEvent.click(btn())
    unmount()
    delete document.documentElement.dataset.theme
    mockMatchMedia(false)
    render(<ThemeToggle />)
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('localStorage.getItem throwing (private mode) falls back to light without crashing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    mockMatchMedia(true)
    render(<ThemeToggle />)
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('localStorage.setItem throwing still toggles the theme', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError')
    })
    render(<ThemeToggle />)
    expect(() => fireEvent.click(btn())).not.toThrow()
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(btn().getAttribute('aria-label')).toBe('Switch to light theme')
  })

  it('matchMedia missing -> light, no crash', () => {
    ;(window as unknown as Record<string, unknown>).matchMedia = undefined
    render(<ThemeToggle />)
    expect(document.documentElement.dataset.theme).toBe('light')
    fireEvent.click(btn())
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('matchMedia missing AND storage throwing -> light', () => {
    ;(window as unknown as Record<string, unknown>).matchMedia = undefined
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    render(<ThemeToggle />)
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('is a native button with type=button and an aria-hidden icon', () => {
    render(<ThemeToggle className="extra" />)
    expect(btn().tagName).toBe('BUTTON')
    expect(btn().getAttribute('type')).toBe('button')
    expect(btn().className).toContain('extra')
    expect(btn().querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('Nav includes the ThemeToggle', () => {
    render(<Nav />)
    expect(within(nav()).getByRole('button', { name: /Switch to (light|dark) theme/ })).toBeTruthy()
  })
})

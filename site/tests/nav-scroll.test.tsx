// @vitest-environment jsdom
// Nav link row: the active link scrolls into view (clear of the 2rem fade) and the fade shows only when there is more to scroll.
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Nav } from '@/components/Nav'
import { setAppState } from '@/hooks/useAppState'
import { SECTIONS } from '@/lib/sections'

const LINK = 100
const UL_LEFT = 40
const FADE = 32
const w = window as unknown as Record<string, unknown>
const orig = { RO: w.ResizeObserver, IO: w.IntersectionObserver }

// Layout jsdom does not do: 14 links of 100px in a row `client` px wide.
const box = { client: 500, scroll: SECTIONS.length * LINK, left: 0 }
let scrollTo: ReturnType<typeof vi.fn>
let spy: IntersectionObserverCallback
let resizeRow: (() => void) | undefined
let sections: HTMLElement[] = []
// jsdom drops this gradient as an invalid mask-image, so record what React assigns.
let mask = ''
const styleProto = Object.getPrototypeOf(document.createElement('ul').style) as object
const maskImage = Object.getOwnPropertyDescriptor(styleProto, 'maskImage')!

const define = (proto: object, props: Record<string, PropertyDescriptor>) => {
  for (const [k, d] of Object.entries(props)) Object.defineProperty(proto, k, { configurable: true, ...d })
  return () => Object.keys(props).forEach((k) => delete (proto as Record<string, unknown>)[k])
}
let undo: (() => void)[] = []

beforeEach(() => {
  Object.assign(box, { client: 500, scroll: SECTIONS.length * LINK, left: 0 })
  resizeRow = undefined
  mask = ''
  Object.defineProperty(styleProto, 'maskImage', { configurable: true, get: () => mask, set: (v: string) => { mask = v } })
  setAppState('TG')
  scrollTo = vi.fn(function (this: HTMLElement, o: ScrollToOptions) {
    box.left = Math.max(0, Math.min(o.left!, box.scroll - box.client))
    this.dispatchEvent(new Event('scroll'))
  })
  undo = [
    define(HTMLUListElement.prototype, {
      clientWidth: { get: () => box.client },
      scrollWidth: { get: () => box.scroll },
      scrollLeft: { get: () => box.left, set: (v: number) => { box.left = v } },
      offsetLeft: { get: () => UL_LEFT },
      scrollTo: { value: scrollTo, writable: true },
    }),
    define(HTMLAnchorElement.prototype, {
      offsetWidth: { get: () => LINK },
      offsetLeft: { get(this: HTMLAnchorElement) { return UL_LEFT + SECTIONS.findIndex((s) => `#${s.id}` === this.getAttribute('href')) * LINK } },
    }),
  ]
  w.IntersectionObserver = class {
    constructor(c: IntersectionObserverCallback) { spy = c }
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  w.ResizeObserver = class {
    cb: () => void
    constructor(c: () => void) { this.cb = c }
    observe(el: Element) { if (el.tagName === 'UL') resizeRow = this.cb }
    unobserve() {}
    disconnect() {}
  }
  sections = SECTIONS.map((s) => document.body.appendChild(Object.assign(document.createElement('section'), { id: s.id })))
})
afterEach(() => {
  undo.forEach((f) => f())
  Object.defineProperty(styleProto, 'maskImage', maskImage)
  sections.forEach((s) => s.remove())
  w.ResizeObserver = orig.RO
  w.IntersectionObserver = orig.IO
  vi.restoreAllMocks()
})

const row = () => screen.getByRole('navigation', { name: 'Sections' }).querySelector('ul')!
const faded = () => mask !== ''
const activate = (i: number) => act(() => {
  spy([{ isIntersecting: true, target: sections[i], boundingClientRect: { top: 0 } } as unknown as IntersectionObserverEntry], {} as IntersectionObserver)
})
const scrollRow = (left: number) => act(() => {
  box.left = left
  row().dispatchEvent(new Event('scroll'))
})
const current = () => row().querySelectorAll('[aria-current="true"]')
const expectClear = (i: number) => {
  const left = i * LINK
  expect(left, `${SECTIONS[i].id} left edge`).toBeGreaterThanOrEqual(box.left)
  expect(left + LINK, `${SECTIONS[i].id} right edge`).toBeLessThanOrEqual(box.left + box.client - (faded() ? FADE : 0))
}

describe('Nav: active link scrolls into view (AC7)', () => {
  it('every section, going down then up, ends clear of the row edges and the fade', () => {
    render(<Nav />)
    const order = SECTIONS.map((_, i) => i)
    for (const i of [...order, ...order.toReversed()]) {
      activate(i)
      expect([...current()].map((a) => a.getAttribute('href'))).toEqual([`#${SECTIONS[i].id}`])
      expectClear(i)
    }
  })

  it('jumping first -> last -> first works', () => {
    render(<Nav />)
    for (const i of [SECTIONS.length - 1, 0]) {
      activate(i)
      expectClear(i)
    }
    expect(box.left).toBe(0)
  })

  it('right limit: touching the fade edge does not scroll, 1px under the fade does', () => {
    render(<Nav />)
    box.client = 3 * LINK + FADE
    activate(2)
    expect(scrollTo).not.toHaveBeenCalled()
    activate(0)
    box.client -= 1
    activate(2)
    expect(scrollTo).toHaveBeenCalledTimes(1)
    expectClear(2)
  })

  it('left limit: flush with the edge does not scroll, 1px cut off does', () => {
    render(<Nav />)
    box.left = 3 * LINK
    activate(3)
    expect(scrollTo).not.toHaveBeenCalled()
    activate(4)
    box.left = 3 * LINK + 1
    activate(3)
    expect(scrollTo).toHaveBeenCalledTimes(1)
    expectClear(3)
  })

  it('a resize that pushes the active link out brings it back', () => {
    render(<Nav />)
    activate(4 - 1)
    expect(scrollTo).not.toHaveBeenCalled()
    box.client = 300
    act(() => resizeRow!())
    expectClear(3)
    expect(faded()).toBe(true)
  })

  it('row hidden (width 0, below 900px): nothing scrolls; it is revealed once the row appears', () => {
    box.client = 0
    render(<Nav />)
    activate(10)
    act(() => resizeRow!())
    expect(scrollTo).not.toHaveBeenCalled()
    box.client = 500
    act(() => resizeRow!())
    expectClear(10)
  })

  it('never scrolls the page', () => {
    const page = vi.spyOn(window, 'scrollTo')
    const into = vi.spyOn(Element.prototype, 'scrollIntoView')
    render(<Nav />)
    activate(12)
    expect(page).not.toHaveBeenCalled()
    expect(into).not.toHaveBeenCalled()
  })
})

describe('Nav: edge fade (AC7)', () => {
  it('shows at the start, mid-way and 2px from the end; gone at the end; back when scrolled back', () => {
    render(<Nav />)
    const end = box.scroll - box.client
    expect(faded()).toBe(true)
    for (const [left, on] of [[300, true], [end - 2, true], [end - 1, false], [end, false], [end - 50, true]] as const) {
      scrollRow(left)
      expect(faded(), `scrollLeft ${left}`).toBe(on)
    }
  })

  it.each([[-1, false], [0, false], [1, false], [2, true]])('content %ipx wider than the row -> fade %s', (extra, on) => {
    box.scroll = box.client + extra
    render(<Nav />)
    expect(faded()).toBe(on)
  })

  it('follows a resize in both directions', () => {
    render(<Nav />)
    box.client = box.scroll
    act(() => resizeRow!())
    expect(faded()).toBe(false)
    box.client = 400
    act(() => resizeRow!())
    expect(faded()).toBe(true)
  })
})

it('section links keep their ids, labels and order (AC8)', () => {
  render(<Nav />)
  expect([...row().querySelectorAll('a')].map((a) => [a.getAttribute('href'), a.textContent])).toEqual(SECTIONS.map((s) => [`#${s.id}`, s.label]))
})

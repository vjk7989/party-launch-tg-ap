// @vitest-environment jsdom
import { act, fireEvent, render, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '@/App'
import { setAppState } from '@/hooks/useAppState'
import { dedupe, filterRequirements } from '@/lib/compliance'
import { requirements, rolePath, roles, slug, type StateCode } from '@/lib/data'
import { SECTIONS } from '@/lib/sections'

const setWidth = (desktop: boolean) => {
  window.matchMedia = (query: string) =>
    ({
      matches: /min-width/.test(query) ? desktop : false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList
}

async function renderApp(hash = '') {
  history.replaceState(null, '', `/${hash}`)
  let r!: ReturnType<typeof render>
  await act(async () => {
    r = render(<App />)
  })
  return r
}

beforeEach(() => {
  setWidth(true)
  setAppState('TG')
})
afterEach(() => history.replaceState(null, '', '/'))

describe('App render smoke', () => {
  it('renders every section id from SECTIONS exactly once', async () => {
    await renderApp()
    const missing = SECTIONS.filter((s) => !document.getElementById(s.id)).map((s) => s.id)
    expect(missing).toEqual([])
    for (const s of SECTIONS) expect(document.querySelectorAll(`[id="${s.id}"]`)).toHaveLength(1)
  })

  it('org chart has role=tree and one node per role with id=slug(role.id)', async () => {
    await renderApp()
    // Teams is the default view; the outline lives behind the Hierarchy tab and opens to depth 2.
    const org = document.getElementById('organisation')!
    await act(async () => {
      fireEvent.mouseDown(within(org).getByRole('tab', { name: 'Hierarchy' }), { button: 0 })
    })
    await act(async () => {
      fireEvent.click(within(org).getByRole('button', { name: 'Expand all' }))
    })
    expect(document.querySelectorAll('[role="tree"]').length).toBeGreaterThanOrEqual(1)
    expect(org.querySelectorAll('[role="treeitem"]')).toHaveLength(roles.length)
    expect(roles).toHaveLength(66)
    const missing = roles.filter((r) => !document.getElementById(slug(r.id))).map((r) => r.id)
    expect(missing).toEqual([])
    for (const r of roles) {
      const el = document.getElementById(slug(r.id))!
      expect(el.getAttribute('role')).toBe('treeitem')
      expect(el.dataset.roleId).toBe(r.id)
    }
  })

  it('each compliance card for the active state has id=slug(req.id); no stray req- ids', async () => {
    await renderApp()
    const want = filterRequirements(dedupe(requirements), { state: 'TG' })
    const sec = document.getElementById('compliance')!
    const cards = [...sec.querySelectorAll('article[id^="req-"]')].map((a) => a.id)
    expect(cards.sort()).toEqual(want.map((r) => slug(r.id)).sort())
    const known = new Set(requirements.map((r) => slug(r.id)))
    const stray = [...document.querySelectorAll('[id^="req-"]')].map((e) => e.id).filter((id) => !known.has(id))
    expect(stray).toEqual([])
    expect(new Set(cards).size).toBe(cards.length)
  })

  it('FactChips render and none is a broken "?" chip', async () => {
    await renderApp()
    const chips = document.querySelectorAll('button[aria-label^="Source for:"]')
    expect(chips.length).toBeGreaterThan(0)
    const broken = [...document.querySelectorAll('.text-destructive')].map((e) => e.textContent ?? '').filter((t) => t.trim().endsWith('?'))
    expect(broken).toEqual([])
  })
})

describe('deep links', () => {
  const deepest = () => [...roles].sort((a, b) => rolePath(b.id).length - rolePath(a.id).length)[0]

  it('#role-x of the deepest role exists and receives focus (desktop)', async () => {
    const id = slug(deepest().id)
    await renderApp(`#${id}`)
    expect(document.getElementById(id)).not.toBeNull()
    await waitFor(() => expect(document.activeElement?.id).toBe(id), { timeout: 2000 })
  })

  it('#role-x expands collapsed ancestors on mobile so the node exists', async () => {
    setWidth(false)
    const id = slug(deepest().id)
    await renderApp(`#${id}`)
    await waitFor(() => expect(document.getElementById(id)).not.toBeNull(), { timeout: 2000 })
  })

  it('without a hash, mobile tree is collapsed below level 1 (sanity for the test above)', async () => {
    setWidth(false)
    await renderApp()
    const deep = deepest()
    if (rolePath(deep.id).length > 2) expect(document.getElementById(slug(deep.id))).toBeNull()
  })

  it('#req-x of a requirement exists in the DOM and receives focus', async () => {
    const q = dedupe(requirements).find((r) => !r.states?.length || r.states.includes('TG'))!
    const id = slug(q.id)
    await renderApp(`#${id}`)
    expect(document.getElementById(id)).not.toBeNull()
    await waitFor(() => expect(document.activeElement?.id).toBe(id), { timeout: 2000 })
  })

  it('#req-x of a requirement that only applies to the other state still exists in the DOM', async () => {
    const states: StateCode[] = ['TG', 'AP']
    let target: { id: string; other: StateCode } | undefined
    for (const s of states) {
      const q = dedupe(requirements).find((r) => r.states?.length && !r.states.includes(s))
      if (q) { target = { id: q.id, other: s }; break }
    }
    if (!target) return // data has no single-state requirement right now
    setAppState(target.other)
    const id = slug(target.id)
    await renderApp(`#${id}`)
    await waitFor(() => expect(document.getElementById(id)).not.toBeNull(), { timeout: 2000 })
  })
})

// @vitest-environment jsdom
// Phone batching (Batch.tsx and its users): first batch + "Show all N", nothing dropped, search/filters, deep links, focus.
// jsdom has no layout, so phone visibility is read from the max-md nth-child class; the compiled CSS of that class is checked too.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { compile } from 'tailwindcss'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Batch } from '@/components/Batch'
import { FactDialog } from '@/components/FactChip'
import SourceRegister from '@/components/SourceRegister'
import { TooltipProvider } from '@/components/ui/tooltip'
import { setAppState } from '@/hooks/useAppState'
import { setOpenFact, useHashTarget } from '@/hooks/useHashTarget'
import { cases, facts, lessons, sources } from '@/lib/data'
import Compliance from '@/sections/Compliance'
import Evidence from '@/sections/Evidence'
import Process from '@/sections/Process'

const BATCH = 6
const LESSON_BATCH = 3 // by design: six themes stack on a phone
const HIDE = /max-md:\[&>\*:nth-child\(n\+(\d+)\)\]:hidden/
const origMatchMedia = window.matchMedia

function Host({ children }: { children: ReactNode }) {
  useHashTarget()
  return <TooltipProvider>{children}<FactDialog /></TooltipProvider>
}
const mount = async (ui: ReactElement) => {
  await act(async () => {
    render(<Host>{ui}</Host>)
  })
}
/** A real press: the browser focuses a button before its click handler runs. */
const press = async (b: HTMLElement) => {
  b.focus()
  await act(async () => {
    fireEvent.click(b)
  })
}
const type = async (q: string) => {
  await act(async () => {
    fireEvent.change(screen.getByPlaceholderText(/Search title, publisher/), { target: { value: q } })
  })
}
/** Children of a list that are displayed below md. */
const onPhone = (list: Element) => {
  const m = HIDE.exec(list.getAttribute('class') ?? '')
  return [...list.children].slice(0, m ? Number(m[1]) - 1 : undefined)
}
const showAll = (root: ParentNode) => [...root.querySelectorAll('button')].filter((b) => /^Show all \d+( on this page)?$/.test(b.textContent ?? '')) as HTMLButtonElement[]
/** Focus went to (or into) the first item the press revealed, not to the page body. */
const expectFocusIn = (el: Element) => {
  expect(document.activeElement).not.toBe(document.body)
  expect(el.contains(document.activeElement)).toBe(true)
}
const items = (n: number) => Array.from({ length: n }, (_, i) => <li key={i}>item {i + 1}</li>)
const mobileSources = () => document.querySelector('#sources ul.md\\:hidden')!
const block = (title: string) => screen.getByRole('button', { name: `Expand ${title}` }).parentElement!
const sentiment = facts.filter((f) => f.section === '11-sentiment')

beforeEach(() => {
  setAppState('TG')
  setOpenFact(null)
  history.replaceState(null, '', '/')
})
afterEach(() => {
  window.matchMedia = origMatchMedia
  setOpenFact(null)
  history.replaceState(null, '', '/')
})

describe('Batch', () => {
  for (const n of [0, 1, 5, 6]) {
    it(`${n} items: no button, everything visible on a phone`, () => {
      const { container } = render(<Batch as="ul">{items(n)}</Batch>)
      expect(screen.queryByRole('button')).toBeNull()
      expect(onPhone(container.querySelector('ul')!)).toHaveLength(n)
    })
  }

  for (const n of [7, 25]) {
    it(`${n} items: 6 visible on a phone, all in the DOM, button names the total`, () => {
      const { container } = render(<Batch as="ul">{items(n)}</Batch>)
      const ul = container.querySelector('ul')!
      expect(ul.children).toHaveLength(n)
      expect(onPhone(ul)).toHaveLength(BATCH)
      expect(screen.getByRole('button', { name: `Show all ${n}` }).tagName).toBe('BUTTON')
    })
  }

  it('null, undefined and false children do not crash and are not counted', () => {
    render(<Batch as="ul">{null}{undefined}{false}{items(6)}</Batch>)
    expect(screen.queryByRole('button')).toBeNull()
    render(<Batch />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('pressing the button shows every item, in the same order', async () => {
    const { container } = render(<Batch as="ul">{items(9)}</Batch>)
    await press(screen.getByRole('button'))
    expect(onPhone(container.querySelector('ul')!).map((li) => li.textContent)).toEqual(items(9).map((_, i) => `item ${i + 1}`))
    expect(showAll(container)).toHaveLength(0)
  })

  it('the full-screen view has no cap and no button', () => {
    const { container } = render(<Batch as="ul" full>{items(9)}</Batch>)
    expect(onPhone(container.querySelector('ul')!)).toHaveLength(9)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('button total and visibility follow the list when it grows or shrinks', () => {
    const { rerender } = render(<Batch as="ul">{items(8)}</Batch>)
    rerender(<Batch as="ul">{items(6)}</Batch>)
    expect(screen.queryByRole('button')).toBeNull()
    rerender(<Batch as="ul">{items(12)}</Batch>)
    expect(screen.getByRole('button', { name: 'Show all 12' })).toBeTruthy()
  })

  it('pressing the button moves focus to the first revealed item', async () => {
    const { container } = render(<Batch as="ul">{items(9)}</Batch>)
    await press(screen.getByRole('button'))
    expectFocusIn(container.querySelector('ul')!.children[BATCH])
  })

  it('compiled CSS: items 7+ hide only below md and the button hides from md up', async () => {
    const { container } = render(<Batch as="ul" className="grid">{items(9)}</Batch>)
    const css = async (c: string) => (await compile('@theme { --breakpoint-md: 48rem; } @tailwind utilities;')).build([c]).replace(/\s+/g, ' ')
    const hide = HIDE.exec(container.querySelector('ul')!.className)![0]
    const item = await css(hide)
    expect(item).toMatch(/nth-child\(n ?\+ ?7\)/)
    expect(item).toMatch(/@media \(width < 48rem\) \{ .*display: none/)
    expect(screen.getByRole('button').className.split(' ')).toContain('md:hidden')
    expect(await css('md:hidden')).toMatch(/@media \(width >= 48rem\) \{ .*display: none/)
  })
})

describe('Source register on a phone', () => {
  it('first batch is 6 sources and the page stays complete in the DOM', async () => {
    await mount(<SourceRegister />)
    expect(onPhone(mobileSources())).toHaveLength(BATCH)
    expect(mobileSources().children).toHaveLength(25)
  })

  it('"Show all N on this page" names the page count and shows the whole page', async () => {
    await mount(<SourceRegister />)
    const b = showAll(document.getElementById('sources')!)[0]
    expect(b.textContent).toBe('Show all 25 on this page')
    await press(b)
    expect(onPhone(mobileSources())).toHaveLength(25)
    expectFocusIn(mobileSources().children[BATCH])
  })

  it('a filter that leaves one short page: the button names that shorter count', async () => {
    const byType = Map.groupBy(sources, (s) => s.type)
    const [kind, list] = [...byType].find(([, l]) => l.length > BATCH && l.length < 25)!
    await mount(<SourceRegister />)
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Source type'), { target: { value: kind } })
    })
    expect(mobileSources().children).toHaveLength(list.length)
    expect(showAll(document.getElementById('sources')!).map((b) => b.textContent)).toEqual([`Show all ${list.length} on this page`])
  })

  it('search finds sources beyond the first batch and beyond the first page', async () => {
    await mount(<SourceRegister />)
    const before = [...mobileSources().children].map((li) => li.querySelector('button')!.textContent)
    const onPage = sources.find((s) => s.title === before[BATCH])!
    const offPage = sources.find((s) => !before.includes(s.title))!
    for (const s of [onPage, offPage]) {
      await type(s.sid)
      const seen = onPhone(mobileSources()).map((li) => li.querySelector('button')!.textContent)
      expect(seen, s.sid).toContain(s.title)
    }
  })

  it('no match: message is visible, no batch button', async () => {
    await mount(<SourceRegister />)
    await type('zzzz-no-such-source-qqq')
    expect(onPhone(mobileSources())[0].textContent).toContain('No sources match')
    expect(showAll(document.getElementById('sources')!)).toHaveLength(0)
  })

  it('the next page starts batched again and the short last page never miscounts', async () => {
    await mount(<SourceRegister />)
    await press(showAll(document.getElementById('sources')!)[0])
    await press(screen.getByRole('button', { name: 'Next' }))
    expect(onPhone(mobileSources())).toHaveLength(BATCH)
    const next = screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement
    while (!next.disabled) await press(next)
    const last = sources.length % 25 || 25
    expect(mobileSources().children).toHaveLength(last)
    expect(showAll(document.getElementById('sources')!).map((b) => b.textContent)).toEqual(last > BATCH ? [`Show all ${last} on this page`] : [])
  })
})

describe('Evidence on a phone', () => {
  it('cases: 6 of all, button shows the rest; every case stays in the DOM', async () => {
    await mount(<Evidence />)
    const root = block('Comparable launches')
    const list = root.querySelector('article')!.parentElement!
    expect(list.children).toHaveLength(cases.length)
    expect(onPhone(list)).toHaveLength(BATCH)
    await press(within(root).getByRole('button', { name: `Show all ${cases.length}` }))
    expect(onPhone(list)).toHaveLength(cases.length)
  })

  it('cases: a filter reaches cases that sit beyond the first batch', async () => {
    await mount(<Evidence />)
    const outcome = cases.slice(BATCH).find((c) => cases.filter((x) => x.outcome === c.outcome).length <= BATCH)!.outcome
    const want = cases.filter((c) => c.outcome === outcome)
    const group = screen.getByRole('radiogroup', { name: 'Filter cases by outcome' })
    const list = block('Comparable launches').querySelector('article')!.parentElement!
    for (const r of within(group).getAllByRole('radio')) {
      await press(r)
      const names = onPhone(list).map((a) => a.textContent ?? '')
      if (names.length === want.length && want.every((c) => names.some((n) => n.includes(c.label)))) {
        expect(showAll(block('Comparable launches'))).toHaveLength(0)
        return
      }
    }
    throw new Error(`no filter shows all ${outcome} cases`)
  })

  it('voices: each theme shows at most 6, with a true total; none is dropped', async () => {
    await mount(<Evidence />)
    const lists = [...document.querySelectorAll('#sentiment ul')].filter((u) => u.querySelector(':scope > li button[title="Open detail"]'))
    expect(lists.reduce((n, l) => n + l.children.length, 0)).toBe(sentiment.length)
    for (const l of lists) {
      const n = l.children.length
      expect(onPhone(l)).toHaveLength(Math.min(n, BATCH))
      expect(showAll(l.parentElement!).map((b) => b.textContent)).toEqual(n > BATCH ? [`Show all ${n}`] : [])
    }
  })

  const themes = [...new Set(lessons.map((l) => l.theme))]
  const theme = (t: string) => block(`Lessons: ${t.charAt(0).toUpperCase()}${t.slice(1)}`)
  const count = (t: string) => lessons.filter((l) => l.theme === t).length

  for (const t of themes) {
    it(`lessons (${t}, ${count(t)}): first 3, then the button names the total and shows all`, async () => {
      await mount(<Evidence />)
      const list = theme(t).querySelector('article')!.parentElement!
      expect(onPhone(list)).toHaveLength(Math.min(count(t), LESSON_BATCH))
      expect(showAll(theme(t)).map((b) => b.textContent)).toEqual(count(t) > LESSON_BATCH ? [`Show all ${count(t)}`] : [])
      if (count(t) <= LESSON_BATCH) return
      await press(showAll(theme(t))[0])
      expect(onPhone(list)).toHaveLength(count(t))
      expect(document.activeElement).not.toBe(document.body)
    })
  }

  it('lessons: under every tier filter, a theme has a button only when it has more than 3', async () => {
    await mount(<Evidence />)
    const sizes: number[] = []
    for (const name of ['All', 'A or B', 'A only']) {
      await press(within(document.getElementById('lessons')!).getByRole('radio', { name }))
      for (const h of document.querySelectorAll('#lessons h3')) {
        const n = Number(/\((\d+)\)$/.exec(h.textContent ?? '')![1])
        sizes.push(n)
        expect(showAll(h.parentElement!).map((b) => b.textContent), `${name}: ${h.textContent}`).toEqual(n > LESSON_BATCH ? [`Show all ${n}`] : [])
      }
    }
    expect(sizes.some((n) => n <= LESSON_BATCH), 'a theme of 3 or fewer was exercised').toBe(true)
  })

  it('lessons on desktop: 6 shown as before, and the button exists there only for longer themes', async () => {
    await mount(<Evidence />)
    for (const t of themes) {
      expect(theme(t).querySelectorAll('article')).toHaveLength(Math.min(count(t), 6))
      const desktop = showAll(theme(t)).filter((b) => !b.classList.contains('md:hidden'))
      expect(desktop).toHaveLength(count(t) > 6 ? 1 : 0)
    }
  })
})

describe('Desktop', () => {
  it('every batch button is hidden from md up', async () => {
    await mount(<><Evidence /><Process /><SourceRegister /></>)
    const batch = showAll(document).filter((b) => !b.closest('#lessons'))
    expect(batch.length).toBeGreaterThan(0)
    for (const b of batch) expect(b.classList.contains('md:hidden'), b.textContent!).toBe(true)
  })
})

describe('Deep links', () => {
  it('#fact-… of a voice hidden by the batch opens that fact', async () => {
    const themeOf = (c: string) => /^\[([^\]]+)\]/.exec(c)?.[1] ?? ''
    const hidden = sentiment.find((f) => sentiment.filter((x) => themeOf(x.claim) === themeOf(f.claim)).indexOf(f) >= BATCH)!
    history.replaceState(null, '', `/#fact-${hidden.id}`)
    await mount(<Evidence />)
    expect(screen.getByRole('dialog').textContent).toContain(hidden.id)
  })

  it('no element with an id sits inside a batched-away item, so no #anchor can land on a hidden one', async () => {
    await mount(<><Evidence /><Process /><SourceRegister /></>)
    const stuck: string[] = []
    for (const list of document.querySelectorAll('*')) {
      if (!HIDE.test(list.getAttribute('class') ?? '')) continue
      const seen = onPhone(list)
      for (const el of [...list.children].filter((c) => !seen.includes(c)))
        for (const x of [el, ...el.querySelectorAll('[id]')]) if (x.id && !x.id.startsWith('radix-')) stuck.push(x.id)
    }
    expect(stuck).toEqual([])
  })
})

describe('Compliance on a phone', () => {
  it('"Show all N" moves focus to the first revealed card', async () => {
    window.matchMedia = ((media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    await mount(<Compliance />)
    await press(showAll(document.getElementById('compliance')!)[0])
    expectFocusIn(document.querySelectorAll('#compliance article[id^="req-"]')[9])
  })
})

describe('Document checklist', () => {
  it('all 10 documents stay in the DOM, 6 show on a phone, the button shows the rest', async () => {
    await mount(<Process />)
    const root = block('Document checklist')
    const list = root.querySelector('h4')!.closest('.grid.grid-cols-12')!
    expect(list.children).toHaveLength(10)
    expect(onPhone(list)).toHaveLength(BATCH)
    await press(within(root).getByRole('button', { name: 'Show all 10' }))
    expect(onPhone(list)).toHaveLength(10)
  })
})

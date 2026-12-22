// @vitest-environment jsdom
// Budget card layout: jsdom has no layout engine, so classes are compiled with the repo's Tailwind and the
// winning declaration is looked up at a given viewport (and slice) width.
import fs from 'node:fs'
import path from 'node:path'
import { act, fireEvent, render, within } from '@testing-library/react'
import { compile } from 'tailwindcss'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import BudgetSummary from '@/components/BudgetSummary'
import { Nav } from '@/components/Nav'
import { SectionHeader } from '@/components/SectionHeader'
import { TooltipProvider } from '@/components/ui/tooltip'
import { setAppState } from '@/hooks/useAppState'
import { budget, lineRange, mid, moneyRange, pctText } from '@/lib/budget'
import Hero from '@/sections/Hero'

// ---------------------------------------------------------------- Tailwind lookup
type Decl = { cls: string; conds: string[]; prop: string; value: string }
const TW = path.resolve(import.meta.dirname, '..', 'node_modules', 'tailwindcss')
const THEME = fs.readFileSync(path.join(TW, 'theme.css'), 'utf8')
let build: (c: string[]) => string
const cache = new Map<string, Decl[]>()

beforeAll(async () => {
  build = (await compile(`${THEME}\n${fs.readFileSync(path.join(TW, 'utilities.css'), 'utf8')}`)).build
})

function decls(classes: string[]): Decl[] {
  const key = classes.join(' ')
  if (cache.has(key)) return cache.get(key)!
  const css = build(classes).replace(/\/\*[\s\S]*?\*\//g, '')
  const out: Decl[] = []
  const stack: string[] = []
  for (const m of css.matchAll(/([^{};]*)([{};])/g)) {
    const text = m[1].trim()
    if (m[2] === '{') stack.push(text)
    else {
      const c = text.indexOf(':')
      const sel = stack.find((x) => x.startsWith('.'))
      if (c > 0 && sel) out.push({ cls: sel.slice(1).replace(/\\/g, ''), conds: stack.filter((x) => x !== sel), prop: text.slice(0, c), value: text.slice(c + 1).trim() })
      if (m[2] === '}') stack.pop()
    }
  }
  cache.set(key, out)
  return out
}
const px = (v: string) => parseFloat(v) * (v.endsWith('rem') ? 16 : 1)
function holds(cond: string, vw: number, cw: number) {
  const m = /^@(media|container) \(width (<|>=) ([\d.]+(?:px|rem))\)$/.exec(cond)
  if (!m) return false // hover, focus, reduced motion...
  const width = m[1] === 'media' ? vw : cw
  return m[2] === '<' ? width < px(m[3]) : width >= px(m[3])
}
/** Winning declarations of a class list at viewport width `vw` inside a container `cw` px wide. */
function styles(className: string, vw: number, cw = vw): Record<string, string> {
  const own = className.split(/\s+/).filter(Boolean)
  const all = decls([...new Set(own)].sort())
  const out: Record<string, string> = {}
  for (const d of all.filter((x) => own.includes(x.cls) && x.conds.every((c) => holds(c, vw, cw)))) {
    for (const k of Object.keys(out)) if (k.startsWith(`${d.prop}-`)) delete out[k] // a later shorthand resets its longhands
    out[d.prop] = d.value
  }
  return out
}
const css = (el: Element, vw: number, cw?: number) => styles(el.getAttribute('class') ?? '', vw, cw)
const shown = (el: Element, vw: number, cw?: number) => {
  for (let e: Element | null = el; e; e = e.parentElement) if (css(e, vw, cw).display === 'none') return false
  return true
}
const fontPx = (el: Element, vw: number) => {
  const v = css(el, vw)['font-size']
  const name = /^var\((--[\w-]+)\)$/.exec(v)?.[1]
  return px(name ? new RegExp(`${name}: ([^;]+);`).exec(THEME)![1] : v)
}
const CUTS = ['text-overflow', '-webkit-line-clamp']
const cut = (el: Element, vw: number) => CUTS.some((p) => (css(el, vw)[p] ?? 'none') !== 'none')

// ---------------------------------------------------------------- DOM helpers
const D = '\u2013'
const STATES = ['TG', 'AP'] as const
const TOTALS = [
  ['recognition', 'TG', `Rs 69.89${D}272.4 crore`],
  ['recognition', 'AP', `Rs 69.89${D}272.4 crore`],
  ['full-slate', 'TG', `Rs 155.5${D}338.15 crore`],
  ['full-slate', 'AP', `Rs 205.12${D}387.78 crore`],
] as const
const SHORTS: Record<string, string> = { running: 'Running', campaign: 'Campaign', candidates: 'Candidates' }

async function mount(ui: React.ReactElement = <BudgetSummary />) {
  await act(async () => {
    render(<TooltipProvider>{ui}</TooltipProvider>)
  })
}
const click = (el: Element) => act(async () => { fireEvent.click(el) })
const root = () => document.querySelector<HTMLElement>('[aria-labelledby="budget-h"]')!
const card = () => document.querySelector('#budget-h')!.closest<HTMLElement>('.bg-card')!
const totalIn = (el: Element) => [...el.querySelectorAll('p')].find((p) => /^Rs .* crore$/.test(p.textContent!))!
const pick = (sc: string, el = card()) => click(within(el).getByRole('radio', { name: budget.scenarios.find((s) => s.id === sc)!.label }))
const segments = (el: Element = root()) => [...el.querySelectorAll<HTMLElement>('[role="group"][aria-label^="Share of the total"] > button')]
const table = (el: Element = root()) => el.querySelector('table')!
const rows = (el: Element = root()) => [...table(el).tBodies[0].rows]
const lastDialog = () => [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1)!
const expand = async (title: string) => {
  await click(within(root()).getByRole('button', { name: `Expand ${title}` }))
  return lastDialog()
}
const share = (i: number, sc: string, st: string) => {
  const m = budget.lines.map((l) => mid(lineRange(l, sc, st)!))
  return pctText(m[i], m.reduce((a, b) => a + b, 0))
}

beforeEach(() => setAppState('TG'))

it('the Tailwind lookup knows both sides of sm and of a container width', () => {
  expect(styles('p-4 max-sm:p-0', 639).padding).toBe('0px')
  expect(styles('p-4 max-sm:p-0', 640).padding).toMatch(/\* 4\)/)
  expect(styles('hidden @[6.5rem]:block', 1280, 103.9).display).toBe('none')
  expect(styles('hidden @[6.5rem]:block', 1280, 104).display).toBe('block')
})

// ---------------------------------------------------------------- AC1
describe('total (AC1)', () => {
  it.each(TOTALS)('%s / %s reads %s and cannot wrap, in the card and full screen', async (sc, st, text) => {
    setAppState(st)
    await mount()
    await pick(sc)
    const inline = totalIn(card())
    const full = totalIn(await expand('Total cost').then(async (d) => (await pick(sc, d), d)))
    for (const p of [inline, full]) {
      expect(p.textContent).toBe(text)
      expect(p.querySelector('br')).toBeNull()
      for (const vw of [320, 639, 640, 1024, 1920]) expect(css(p, vw)['white-space'], `${vw}`).toBe('nowrap')
      // cqi needs a size container above it, or it falls back to the viewport.
      expect(p.parentElement!.closest('.\\@container')).not.toBeNull()
    }
  })
})

// ---------------------------------------------------------------- AC2
describe('split bar labels (AC2)', () => {
  it.each(TOTALS)('%s / %s: short name + share, full name and share in the accessible name and table', async (sc, st) => {
    setAppState(st)
    await mount()
    await pick(sc)
    expect(segments()).toHaveLength(budget.lines.length)
    segments().forEach((b, i) => {
      const l = budget.lines[i]
      const pct = share(i, sc, st)
      const label = b.textContent!.trim()
      if (SHORTS[l.id]) expect(label).toBe(`${SHORTS[l.id]} ${pct}`)
      else expect(label).toMatch(/^[A-Z][a-z]+ (<1|\d+)%$/)
      expect(b.getAttribute('aria-label')).toContain(`${l.label}: `)
      expect(b.getAttribute('aria-label')).toContain(`${pct} of the total`)
      expect(rows()[i].cells[0].textContent).toBe(l.label)
      expect(rows()[i].cells[2].textContent).toBe(pct)
    })
  })

  it('a label depends on its own slice width, not the viewport: hidden just under 6.5rem, whole from there', async () => {
    await mount()
    for (const b of segments()) {
      expect(css(b, 1280)['container-type']).toBe('inline-size')
      const span = b.querySelector('span')!
      for (const vw of [320, 640, 1920]) {
        expect(css(span, vw, 6).display).toBe('none')
        expect(css(span, vw, 103.9).display).toBe('none')
        expect(css(span, vw, 104).display).toBe('block')
        expect(css(span, vw, 104)['white-space']).toBe('nowrap')
        expect(cut(span, vw)).toBe(false)
      }
    }
  })

  it('full screen: full names, wrapping between words and never truncated', async () => {
    await mount()
    const d = await expand('Where the money goes')
    segments(d).forEach((b, i) => {
      const span = b.querySelector('span')!
      expect(span.textContent).toBe(`${budget.lines[i].label} ${share(i, 'recognition', 'TG')}`)
      expect(cut(span, 1280)).toBe(false)
      expect(css(span, 1280)['word-break']).toBeUndefined()
      expect(css(span, 1280, 103.9).display).toBe('none')
    })
  })
})

// ---------------------------------------------------------------- AC3
describe('"Not part of the operational budget" note (AC3)', () => {
  const notes = (el: Element) => [...el.querySelectorAll('p')].filter((p) => /reported cost to win power is/.test(p.textContent!))
  const before = (a: Node, b: Node) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

  it.each(budget.scenarios)('$label: once, in the left card, between the description and "How this is calculated"', async (s) => {
    await mount()
    await pick(s.id)
    expect(notes(root())).toHaveLength(1)
    const [note] = notes(card())
    expect(note.textContent).toBe(`Not part of the operational budget: the reported cost to win power is Rs 900${D}4,400 crore. This budget is not the full cost of winning.`)
    const desc = within(card()).getByText(s.description)
    expect(before(desc, note)).toBe(true)
    expect(before(note, within(card()).getByRole('button', { name: 'How this is calculated' }))).toBe(true)
    for (const vw of [320, 1280]) expect(shown(note, vw)).toBe(true)
  })

  it('once in the full-screen card, none in the full-screen split', async () => {
    await mount()
    expect(notes(await expand('Total cost'))).toHaveLength(1)
    await act(async () => { fireEvent.keyDown(lastDialog(), { key: 'Escape' }) })
    expect(notes(await expand('Where the money goes'))).toHaveLength(0)
  })
})

// ---------------------------------------------------------------- AC4
describe('state switch (AC4)', () => {
  const switches = (el: Element, vw: number) => [...el.querySelectorAll('[role="radiogroup"][aria-label="State"]')].filter((g) => shown(g, vw))

  it('no visible or focusable state switch in the card at any width; the path switch stays', async () => {
    await mount()
    for (const vw of [320, 639, 640, 899, 900, 1920]) {
      expect(switches(root(), vw), `${vw}`).toHaveLength(0)
      expect(shown(within(card()).getByRole('radiogroup', { name: 'Scenario' }), vw)).toBe(true)
    }
  })

  it('full screen covers the nav, so it has exactly one, and it works', async () => {
    await mount()
    await pick('full-slate')
    const d = await expand('Total cost')
    expect(switches(d, 1280)).toHaveLength(1)
    await click(within(d).getByRole('radio', { name: 'Andhra Pradesh' }))
    expect(totalIn(d).textContent).toBe(TOTALS[3][2])
    expect(totalIn(card()).textContent).toBe(TOTALS[3][2])
  })

  it('the nav switch changes the total, amounts and bar, there and back, and keeps the path', async () => {
    await mount(<><Nav /><BudgetSummary /></>)
    await pick('full-slate')
    const nav = within(document.querySelector('nav')!)
    for (const [st, name] of [['AP', 'Andhra Pradesh'], ['TG', 'Telangana']] as const) {
      await click(nav.getByRole('radio', { name }))
      expect(totalIn(card()).textContent).toBe(TOTALS.find((t) => t[0] === 'full-slate' && t[1] === st)![2])
      rows().forEach((r, i) => {
        const v = budget.lines[i].by['full-slate'][st]
        expect(r.cells[1].textContent).toBe(moneyRange(v.min, v.max))
      })
      expect(segments()[0].parentElement!.getAttribute('aria-label')).toBe(`Share of the total by line, ${name}, Full slate`)
    }
  })
})

// ---------------------------------------------------------------- AC5
describe('cost lines below sm (AC5)', () => {
  it.each([320, 375, 639])('%ipx: name, share, amount and tier are all shown, uncut, in four separate places', async (vw) => {
    await mount()
    for (const st of STATES) {
      await act(async () => setAppState(st))
      rows().forEach((r, i) => {
        const l = budget.lines[i]
        const v = l.by.recognition[st]
        const [name, amount, pct, tier] = r.cells
        expect([name, amount, pct, tier].map((c) => c.textContent)).toEqual([l.label, moneyRange(v.min, v.max), share(i, 'recognition', st), `Tier ${l.trust_floor}`])
        for (const el of [r, ...r.querySelectorAll('*')]) {
          expect(shown(el, vw)).toBe(true)
          expect(cut(el, vw), `${l.id} <${el.tagName} class="${el.getAttribute('class')}">`).toBe(false)
        }
        expect(css(amount, vw)['white-space']).toBe('nowrap')
        expect(css(r, vw).display).toBe('grid')
        const at = [amount, pct, tier].map((c) => `${css(c, vw)['grid-column-start']}/${css(c, vw)['grid-row-start']}`)
        expect(at).toEqual(['1/2', '2/1', '2/2'])
        expect(css(name, vw)['grid-column-start']).toBeUndefined() // auto-placed in the free 1/1
      })
    }
  })

  it('each line is in the accessibility tree once: one table, full table roles, header kept for screen readers', async () => {
    await mount()
    expect(root().querySelectorAll('table')).toHaveLength(1)
    const t = within(root()).getByRole('table')
    expect(within(t).getAllByRole('row')).toHaveLength(budget.lines.length + 1)
    expect(within(t).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Line', 'Amount', 'Share', 'Tier'])
    for (const l of budget.lines) expect(within(root()).getAllByText(l.label, { exact: true })).toHaveLength(1)
    // display:grid/block strips native table semantics, so every row and cell must carry its role.
    rows().forEach((r) => {
      expect(r.getAttribute('role')).toBe('row')
      expect([...r.cells].map((c) => c.getAttribute('role'))).toEqual(['cell', 'cell', 'cell', 'cell'])
    })
    const head = table().tHead!
    expect(css(head, 639)).toMatchObject({ position: 'absolute', width: '1px' })
    expect(css(head, 639).display).not.toBe('none')
    expect(css(head, 640).position).toBeUndefined()
  })

  it('from sm up the table resolves to the same styles as before the change', async () => {
    await mount()
    const OLD = ['py-1 pr-2', 'px-2 py-1 text-right tabular-nums', 'px-2 py-1 text-right font-semibold tabular-nums', 'py-1 pl-2']
    for (const vw of [640, 1280]) {
      expect(css(table(), vw)).toEqual(styles('w-full text-sm', vw))
      expect(css(table().tHead!, vw)).toEqual({})
      expect(css(table().tBodies[0], vw)).toEqual({})
      expect(css(table().parentElement!.parentElement!, vw)).toEqual(styles('p-4 md:p-5 pr-12', vw))
      for (const r of rows()) {
        expect(css(r, vw)).toEqual(styles('border-b last:border-0', vw))
        ;[...r.cells].forEach((c, k) => expect(css(c, vw)).toEqual(styles(OLD[k], vw)))
        expect(css(r.querySelector('button span:not([aria-hidden])')!, vw)).toEqual(styles('font-medium line-clamp-2', vw))
      }
    }
  })

  it.each(budget.lines.map((l, i) => [l.id, i] as const))('%s: row button and bar slice open its details, inline and full screen', async (_id, i) => {
    await mount()
    const l = budget.lines[i]
    const v = l.by.recognition.TG
    const check = async (b: Element) => {
      await click(b)
      expect(lastDialog().querySelector('h2')!.textContent).toBe(l.label)
      expect(lastDialog().textContent).toContain(moneyRange(v.min, v.max))
      await act(async () => { fireEvent.keyDown(lastDialog(), { key: 'Escape' }) })
    }
    // One DOM serves both layouts: the button has to be shown on each side of sm.
    const btn = rows()[i].querySelector('button')!
    expect(shown(btn, 639) && shown(btn, 640)).toBe(true)
    await check(btn)
    await check(segments()[i])
    const d = await expand('Where the money goes')
    await check(rows(d)[i].querySelector('button')!)
  })
})

// ---------------------------------------------------------------- AC6
describe('eyebrow labels (AC6)', () => {
  const plainEyebrow = (el: Element) => {
    const t = el.textContent!
    expect(t).toMatch(/^[A-Z][^A-Z]*$/)
    for (const vw of [320, 1280]) {
      expect(css(el, vw)['text-transform']).toBeUndefined()
      expect(css(el, vw)['letter-spacing']).toBeUndefined()
      expect(fontPx(el, vw)).toBeGreaterThanOrEqual(14)
    }
  }

  it('Hero and budget card', async () => {
    await mount(<Hero />)
    const answer = [...document.querySelectorAll('#top p')].find((p) => p.textContent === 'The answer')!
    const h3 = [...root().querySelectorAll('h3')].find((h) => h.textContent === 'Not part of the operational budget')!
    ;[document.querySelector('#budget-h')!, answer, h3].forEach(plainEyebrow)
    expect([...document.querySelectorAll('#top *')].filter((e) => css(e, 1280)['text-transform'] === 'uppercase')).toEqual([])
  })

  it('SectionHeader: plain eyebrow; none rendered when missing or empty', () => {
    const { container, rerender } = render(<SectionHeader id="x" eyebrow="What it costs" title="T" />)
    plainEyebrow(container.querySelector('header > p')!)
    for (const e of [undefined, '']) {
      rerender(<SectionHeader id="x" eyebrow={e} title="T" />)
      expect(container.querySelector('header')!.firstElementChild!.tagName).toBe('H2')
    }
  })
})

// ---------------------------------------------------------------- AC8
it('Hero keeps its ids and download buttons (AC8)', async () => {
  await mount(<Hero />)
  expect(document.querySelectorAll('#top')).toHaveLength(1)
  expect(document.querySelectorAll('#budget-h')).toHaveLength(1)
  const links = [...document.querySelectorAll<HTMLAnchorElement>('#top a[download]')]
  expect(links.map((a) => a.getAttribute('href'))).toEqual(['./Party-Dossier-TG-AP.pdf', './Party-Pitch-TG-AP.pdf'])
  expect(links.map((a) => a.textContent)).toEqual([expect.stringMatching(/^Download the PDF dossier \([\d.]+ MB\)$/), expect.stringMatching(/^Pitch deck \(PDF, \d+ slides\)$/)])
})

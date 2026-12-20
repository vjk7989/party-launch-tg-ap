// @vitest-environment jsdom
// Requirement verification status: reqStatus() with its boolean fallback, ComplianceCard badge colour/label,
// and the "Still open" list inside the Details expander. Real data plus fixtures for every branch.
import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ComplianceCard } from '@/components/ComplianceCard'
import requirementsJson from '@/data/requirements.json'
import { REQ_STATUS_LABEL, reqStatus, requirements, type Requirement } from '@/lib/data'
import { req } from './fixtures'

type Status = 'verified' | 'verified-open' | 'unverified'
const RAW = requirementsJson as unknown as (Requirement & { status?: Status; open_questions?: string[] })[]

const BADGE_TEXT: Record<Status, string> = {
  verified: 'Verified',
  'verified-open': 'Verified, open questions',
  unverified: 'Unverified',
}

function renderCard(r: Requirement) {
  const { container } = render(<ComplianceCard req={r} />)
  return container.querySelector('article')!
}
/** The status badge: the header badge whose text is one of the three labels. */
function statusBadge(card: HTMLElement) {
  const labels = Object.values(BADGE_TEXT)
  const hits = [...card.querySelectorAll('header [data-slot="badge"], header span')].filter((e) => labels.includes((e.textContent ?? '').trim()) && e.children.length === 0)
  expect(hits).toHaveLength(1)
  return hits[0] as HTMLElement
}
const details = (card: HTMLElement) => card.querySelector<HTMLElement>('[id^="details-"]')!
const toggle = (card: HTMLElement) => card.querySelector<HTMLButtonElement>('button[aria-controls^="details-"]')!
const stillOpen = (card: HTMLElement) =>
  [...card.querySelectorAll<HTMLElement>('[role="note"]')].find((n) => n.querySelector('p')?.textContent === 'Still open') ?? null

afterEach(() => history.replaceState(null, '', '/'))

describe('reqStatus', () => {
  it('returns an explicit status unchanged, whatever the boolean says', () => {
    expect(reqStatus({ status: 'verified', verified: false })).toBe('verified')
    expect(reqStatus({ status: 'verified-open', verified: true })).toBe('verified-open')
    expect(reqStatus({ status: 'unverified', verified: true })).toBe('unverified')
  })

  it('falls back to the boolean when status is missing', () => {
    expect(reqStatus({ verified: true })).toBe('verified')
    expect(reqStatus({ verified: false })).toBe('unverified')
    expect(reqStatus({ verified: true, status: undefined })).toBe('verified')
  })

  it('treats a missing boolean (no status) as verified, per the "=== false" rule', () => {
    expect(reqStatus({} as Pick<Requirement, 'verified' | 'status'>)).toBe('verified')
  })

  it('labels: Verified / Verified, open questions / Unverified', () => {
    expect(REQ_STATUS_LABEL).toEqual(BADGE_TEXT)
  })
})

describe('real data', () => {
  it('34 requirements: 29 verified, 5 verified-open, 0 unverified; every one has an explicit status', () => {
    expect(RAW).toHaveLength(34)
    const count = { verified: 0, 'verified-open': 0, unverified: 0 } as Record<Status, number>
    for (const r of RAW) {
      expect(r.status, r.id).toBeDefined()
      count[reqStatus(r)]++
    }
    expect(count).toEqual({ verified: 29, 'verified-open': 5, unverified: 0 })
    expect(requirements.map(reqStatus).filter((s) => s === 'verified-open')).toHaveLength(5)
  })

  it('every verified-open requirement has at least one non-empty open question; verified ones have none', () => {
    for (const r of RAW) {
      const qs = (r.open_questions ?? []).filter((s) => s?.trim())
      if (r.status === 'verified-open') expect(qs.length, r.id).toBeGreaterThan(0)
      if (r.status === 'verified') expect(qs, r.id).toEqual([])
    }
  })

  it('status agrees with the legacy boolean (no "verified: false" row is shown as verified)', () => {
    for (const r of RAW) if (r.verified === false) expect(reqStatus(r), r.id).toBe('unverified')
  })

  it('professional tax is verified, fee Rs 0 to Rs 2,500, no open questions', () => {
    const r = RAW.find((x) => /professional tax/i.test(x.name))!
    expect(r).toBeDefined()
    expect(reqStatus(r)).toBe('verified')
    expect(r.fee_inr).toMatchObject({ min: 0, max: 2500 })
    const card = renderCard(r)
    expect(statusBadge(card).textContent).toBe('Verified')
    expect(statusBadge(card).className).toContain('text-ok')
    const fee = [...card.querySelectorAll('dt')].find((d) => d.textContent === 'Official fee')!.nextElementSibling!.textContent!
    expect(fee).toMatch(/^Rs 0\s*[-\u2013]\s*(Rs )?2,500$/)
    expect(stillOpen(card)).toBeNull()
  })

  it('each real card: badge text and colour follow the status; "Still open" lists exactly its open questions', () => {
    for (const r of RAW) {
      const card = renderCard(r)
      const s = reqStatus(r)
      const b = statusBadge(card)
      expect(b.textContent, r.id).toBe(BADGE_TEXT[s])
      expect(b.className.includes('text-ok'), r.id).toBe(s === 'verified')
      expect(b.className.includes('text-warn'), r.id).toBe(s !== 'verified')
      const qs = (r.open_questions ?? []).filter((x) => x?.trim())
      const note = stillOpen(card)
      if (qs.length) expect([...note!.querySelectorAll('li')].map((li) => li.textContent), r.id).toEqual(qs)
      else expect(note, r.id).toBeNull()
      card.parentElement!.remove()
    }
  })
})

describe('ComplianceCard status branches (fixtures)', () => {
  it('verified: ok-coloured "Verified" badge, no "Still open"', () => {
    const card = renderCard(req('req:t-verified', { status: 'verified' } as Partial<Requirement>))
    const b = statusBadge(card)
    expect(b.textContent).toBe('Verified')
    expect(b.className).toContain('text-ok')
    expect(b.className).not.toContain('text-warn')
    expect(stillOpen(card)).toBeNull()
  })

  it('verified-open: warning "Verified, open questions" badge; "Still open" list sits in the Details expander', () => {
    const qs = ['Is form X still required after 2024?', 'Which office accepts it in AP?']
    const card = renderCard(req('req:t-open', { status: 'verified-open', open_questions: qs } as Partial<Requirement>))
    const b = statusBadge(card)
    expect(b.textContent).toBe('Verified, open questions')
    expect(b.className).toContain('text-warn')
    const note = stillOpen(card)!
    expect(note).not.toBeNull()
    expect(details(card).contains(note)).toBe(true)
    expect(details(card).hidden).toBe(true)
    expect(toggle(card).getAttribute('aria-expanded')).toBe('false')
    act(() => {
      fireEvent.click(toggle(card))
    })
    expect(details(card).hidden).toBe(false)
    expect(toggle(card).getAttribute('aria-expanded')).toBe('true')
    expect([...note.querySelectorAll('li')].map((li) => li.textContent)).toEqual(qs)
  })

  it('unverified: warning "Unverified" badge', () => {
    const card = renderCard(req('req:t-unverified', { status: 'unverified', verified: false } as Partial<Requirement>))
    const b = statusBadge(card)
    expect(b.textContent).toBe('Unverified')
    expect(b.className).toContain('text-warn')
  })

  it('fallback: no status + verified:true -> "Verified"; no status + verified:false -> "Unverified"', () => {
    const a = renderCard(req('req:t-fb-true', { verified: true }))
    expect(statusBadge(a).textContent).toBe('Verified')
    expect(statusBadge(a).className).toContain('text-ok')
    const b = renderCard(req('req:t-fb-false', { verified: false }))
    expect(statusBadge(b).textContent).toBe('Unverified')
    expect(statusBadge(b).className).toContain('text-warn')
  })

  it('status wins over a contradicting boolean', () => {
    const card = renderCard(req('req:t-contra', { verified: false, status: 'verified' } as Partial<Requirement>))
    expect(statusBadge(card).textContent).toBe('Verified')
  })

  it('open_questions: empty, whitespace-only and missing entries render no "Still open" block', () => {
    for (const oq of [[], ['', '   '], undefined]) {
      const card = renderCard(req(`req:t-oq-${String(oq?.length)}`, { status: 'verified-open', open_questions: oq } as Partial<Requirement>))
      expect(stillOpen(card)).toBeNull()
      expect(statusBadge(card).textContent).toBe('Verified, open questions')
      card.parentElement!.remove()
    }
  })

  it('blank entries are dropped from a mixed open_questions list', () => {
    const card = renderCard(req('req:t-mixed', { status: 'verified-open', open_questions: ['', 'Real question?', '  '] } as Partial<Requirement>))
    expect([...stillOpen(card)!.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['Real question?'])
  })

  it('open questions on a "verified" requirement are still listed (data drift stays visible)', () => {
    const card = renderCard(req('req:t-drift', { status: 'verified', open_questions: ['Left over?'] } as Partial<Requirement>))
    expect(statusBadge(card).textContent).toBe('Verified')
    expect(stillOpen(card)).not.toBeNull()
  })

  it('a #req-<id> deep link opens Details so "Still open" is visible on arrival', () => {
    history.replaceState(null, '', '/#req-t-deeplink')
    const card = renderCard(req('req:t-deeplink', { status: 'verified-open', open_questions: ['Q?'] } as Partial<Requirement>))
    expect(details(card).hidden).toBe(false)
    expect(stillOpen(card)).not.toBeNull()
  })
})

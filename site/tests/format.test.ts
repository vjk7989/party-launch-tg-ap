// Edge cases for formatFactValue / formatDate (lib/data.ts) and a sweep over every real fact.
import { describe, expect, it } from 'vitest'
import { facts, formatDate, formatFactValue, formatINR, formatINRRange, formatMoney, getFact } from '@/lib/data'

const fv = (value: string, unit?: string) => formatFactValue({ value, unit })

describe('formatFactValue: money', () => {
  it('INR crore -> "Rs 1,35,000 crore" (Indian grouping, no "INR")', () => {
    expect(fv('135000', 'INR crore')).toBe('Rs 1,35,000 crore')
  })
  it('INR per vote range -> "Rs 2,000–4,000 per vote" with an en dash', () => {
    expect(fv('2000-4000', 'INR per vote')).toBe('Rs 2,000\u20134,000 per vote')
  })
  it('ranges tolerate spaces, commas and a leading ~', () => {
    expect(fv('2,000 - 4,000', 'INR per vote')).toBe('Rs 2,000\u20134,000 per vote')
    expect(fv('~5', 'INR crore')).toBe('Rs ~5 crore')
  })
  it('INR lakh -> "Rs N lakh"', () => {
    expect(fv('12', 'INR lakh')).toBe('Rs 12 lakh')
  })
  it('bare INR -> "Rs N" with no trailing unit', () => {
    expect(fv('25000', 'INR')).toBe('Rs 25,000')
  })
  it('INR/year and "INR per month" become "per year"/"per month"', () => {
    expect(fv('10000', 'INR/year')).toBe('Rs 10,000 per year')
    expect(fv('500', 'INR per month')).toBe('Rs 500 per month')
  })
  it('decimals keep up to 2 fraction digits', () => {
    expect(fv('10106.20', 'INR crore')).toBe('Rs 10,106.2 crore')
  })
  it('non-numeric INR values print alone (unit not appended)', () => {
    expect(fv('Rs 1-5 lakh per seat', 'INR/text')).toBe('Rs 1-5 lakh per seat')
  })
  it('real fixtures: WS5-008 and WS7-027', () => {
    expect(formatFactValue(getFact('WS5-008')!)).toBe('Rs 1,35,000 crore')
    expect(formatFactValue(getFact('WS7-027')!)).toBe('Rs 2,000\u20134,000 per vote')
  })
})

describe('formatFactValue: dates', () => {
  it('ISO date -> "11 Nov 2026"', () => {
    expect(fv('2026-11-11', 'date')).toBe('11 Nov 2026')
    expect(formatFactValue(getFact('WS7-046')!)).toBe('11 Nov 2026')
  })
  it('"date reported" unit is formatted too and the unit is never printed', () => {
    expect(fv('2025-01-05', 'date reported')).toBe('5 Jan 2025')
  })
  it('non-ISO date text passes through without the unit', () => {
    expect(fv('within 30 days', 'date')).toBe('within 30 days')
  })
})

describe('formatDate boundaries', () => {
  it('month 01 and 12 format; 00 and 13 pass through', () => {
    expect(formatDate('2026-01-01')).toBe('1 Jan 2026')
    expect(formatDate('2026-12-31')).toBe('31 Dec 2026')
    expect(formatDate('2026-00-10')).toBe('2026-00-10')
    expect(formatDate('2026-13-10')).toBe('2026-13-10')
  })
  it('partial / timestamped / empty strings pass through', () => {
    expect(formatDate('2026-11')).toBe('2026-11')
    expect(formatDate('2026-11-11T00:00:00Z')).toBe('2026-11-11T00:00:00Z')
    expect(formatDate('')).toBe('')
  })
})

describe('formatFactValue: percent', () => {
  it('"2.5" percent -> "2.5%"', () => {
    expect(fv('2.5', 'percent')).toBe('2.5%')
    expect(fv('2.5', '%')).toBe('2.5%')
  })
  it('qualified percent keeps the qualifier once', () => {
    expect(fv('6', 'percent of valid votes')).toBe('6% of valid votes')
    expect(fv('30-40', '% of task time AI-replaceable')).toBe('30\u201340% of task time AI-replaceable')
  })
  it('value already containing "percent" is not doubled', () => {
    const out = fv('6 percent', 'percent')
    expect(out).not.toMatch(/percent percent/)
    expect(out).toBe('6 percent')
  })
})

describe('formatFactValue: descriptive units and empties', () => {
  it.each(['text', 'rule', 'condition', 'date', 'dates'])('unit "%s" is never printed', (unit) => {
    expect(fv('Must file within 30 days', unit)).toBe('Must file within 30 days')
    expect(fv('7', unit)).toBe('7')
  })
  it('"n/a" (any case) -> empty string', () => {
    expect(fv('n/a', 'opinion')).toBe('')
    expect(fv('N/A', 'INR crore')).toBe('')
    expect(fv('  n/a  ', 'text')).toBe('')
    expect(formatFactValue(getFact('WS7-047')!)).toBe('')
  })
  it('empty / whitespace / null-ish value -> empty string', () => {
    expect(fv('', 'INR crore')).toBe('')
    expect(fv('   ', 'percent')).toBe('')
    expect(formatFactValue({ value: undefined as unknown as string, unit: 'INR' })).toBe('')
    expect(formatFactValue({ value: null as unknown as string })).toBe('')
  })
  it('missing / empty unit prints just the number', () => {
    expect(fv('1500')).toBe('1,500')
    expect(fv('1500', '')).toBe('1,500')
    expect(fv('1500', '   ')).toBe('1,500')
  })
  it('other units are appended once', () => {
    expect(fv('119', 'seats')).toBe('119 seats')
    expect(fv('0', 'seats')).toBe('0 seats')
  })
})

describe('formatFactValue over every fact in facts.json', () => {
  const BAD: [string, RegExp][] = [
    ['percent percent', /percent percent/i],
    [' INR crore', / INR crore/],
    [' INR lakh', / INR lakh/],
    ['n/a', /\bn\/a\b/i],
    ['undefined', /undefined/],
    ['NaN', /NaN/],
  ]
  const TRAILING = ['text', 'date', 'rule', 'condition']
  it('has facts to check', () => expect(facts.length).toBeGreaterThan(0))
  it('no output contains a forbidden fragment', () => {
    const hits: string[] = []
    for (const f of facts) {
      const out = formatFactValue(f)
      expect(typeof out).toBe('string')
      for (const [name, re] of BAD) if (re.test(out)) hits.push(`${f.id} [${name}]: ${JSON.stringify(f.value)} ${JSON.stringify(f.unit)} -> ${out}`)
      // A descriptive unit is a leak only if the formatter appended it (the value's own wording may end in "rule").
      for (const w of TRAILING) if (out.endsWith(` ${w}`) && !(f.value ?? '').trim().endsWith(` ${w}`)) hits.push(`${f.id} [trailing ${w}]: ${JSON.stringify(f.value)} ${JSON.stringify(f.unit)} -> ${out}`)
    }
    expect(hits).toEqual([])
  })
  it('n/a and empty values give exactly ""', () => {
    const bad = facts.filter((f) => !(f.value ?? '').trim() || /^n\/a$/i.test((f.value ?? '').trim())).filter((f) => formatFactValue(f) !== '')
    expect(bad.map((f) => f.id)).toEqual([])
  })
  it('every ISO-dated "date" fact is formatted as D Mon YYYY', () => {
    const dated = facts.filter((f) => f.unit === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(f.value))
    for (const f of dated) expect(formatFactValue(f), f.id).toMatch(/^\d{1,2} [A-Z][a-z]{2} \d{4}$/)
  })
})

describe('formatINR / formatINRRange unchanged', () => {
  it('formatINR scales to lakh/crore', () => {
    expect(formatINR(50000)).toBe('Rs 50,000')
    expect(formatINR(1e5)).toBe('Rs 1 lakh')
    expect(formatINR(250000)).toBe('Rs 2.5 lakh')
    expect(formatINR(1e7)).toBe('Rs 1 crore')
    expect(formatINR(9e9)).toBe('Rs 900 crore')
  })
  it('formatINRRange collapses same-unit ranges and keeps mixed ones', () => {
    expect(formatINRRange(3e5, 3e5)).toBe('Rs 3 lakh')
    expect(formatINRRange(3e5, 12e5)).toBe('Rs 3-12 lakh')
    expect(formatINRRange(2e8, 9e8)).toBe('Rs 20-90 crore')
    expect(formatINRRange(1e5, 5e7)).toBe('Rs 1 lakh - Rs 5 crore')
  })
  it('formatMoney null -> "n/a"', () => {
    expect(formatMoney(null as never)).toBe('n/a')
  })
})

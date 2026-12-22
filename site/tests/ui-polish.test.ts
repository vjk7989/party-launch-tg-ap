// Site polish: no transition-all, and form-field borders reach WCAG 1.4.11 (3:1) computed from the index.css tokens.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = path.resolve(import.meta.dirname, '..', 'src')
const read = (f: string) => fs.readFileSync(path.join(SRC, f), 'utf8')
const CSS = read('index.css')

describe('transition-all', () => {
  for (const f of ['accordion', 'badge', 'button', 'progress', 'switch', 'tabs'].map((x) => `components/ui/${x}.tsx`).concat('components/PhaseLadder.tsx')) {
    it(`${f} names its transitioned properties`, () => {
      const s = read(f)
      expect(s).not.toMatch(/\btransition-all\b|transition-\[all\]/)
      expect(s).toMatch(/\btransition-/)
    })
  }
})

type RGB = [number, number, number]
function rgb(hsl: string): RGB {
  const [h, s, l] = /hsl\(([\d.]+) ([\d.]+)% ([\d.]+)%\)/.exec(hsl)!.slice(1).map(Number)
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return [f(0), f(8), f(4)]
}
const lum = (c: RGB) => {
  const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: RGB, b: RGB) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
/** Token value in the first rule after `selector`. */
const token = (selector: string, name: string) => {
  const at = CSS.indexOf(selector)
  expect(at, selector).toBeGreaterThan(-1)
  return rgb(new RegExp(`--${name}: ([^;]+);`).exec(CSS.slice(at, CSS.indexOf('}', at)))![1])
}

describe('form field borders', () => {
  it('the contrast helper is right at its known ends', () => {
    expect(contrast(rgb('hsl(0 0% 0%)'), rgb('hsl(0 0% 100%)'))).toBeCloseTo(21, 5)
    expect(contrast(rgb('hsl(0 0% 50%)'), rgb('hsl(0 0% 50%)'))).toBe(1)
  })

  for (const [theme, selector] of [
    ['light', ':root {'],
    ['dark (.dark / data-theme)', '.dark, :root[data-theme=dark] {'],
    ['dark (OS preference)', ':root:not([data-theme=light]) {'],
  ]) {
    for (const bg of ['background', 'card']) {
      it(`${theme}: --input on --${bg} is at least 3:1`, () => {
        expect(contrast(token(selector, 'input'), token(selector, bg))).toBeGreaterThanOrEqual(3)
      })
    }
  }

  for (const f of ['components/ui/input.tsx', 'components/ui/select.tsx', 'components/ui/textarea.tsx', 'components/SourceRegister.tsx']) {
    it(`${f} draws its field border with the --input token`, () => {
      expect(read(f)).toMatch(/\bborder border-input(?![/\w-])/)
    })
  }

  it('every native select in the source register uses the shared field style', () => {
    const s = read('components/SourceRegister.tsx')
    expect(s.match(/<select /g)!.length).toBe(s.match(/<select className=\{sel\}/g)!.length)
  })
})

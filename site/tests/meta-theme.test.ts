// @vitest-environment jsdom
// Sub-task T: index.html meta/OG tags, no-flash theme script, theme tokens in index.css,
// og.png/favicon assets, and scripts/sync-data.mjs outputs.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, describe, expect, it } from 'vitest'

const SITE = path.resolve(import.meta.dirname, '..')
const HTML = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8')
const CSS = fs.readFileSync(path.join(SITE, 'src', 'index.css'), 'utf8')
const TITLE = 'Starting a political party in Telangana and Andhra Pradesh: what it takes'
const OG_IMAGE = 'https://vjk7989.github.io/party-launch-tg-ap/og.png'

const doc = new DOMParser().parseFromString(HTML, 'text/html')
const meta = (attr: 'name' | 'property', key: string) => [...doc.querySelectorAll(`meta[${attr}="${key}"]`)]
const content = (attr: 'name' | 'property', key: string) => meta(attr, key)[0]?.getAttribute('content') ?? null

describe('index.html head metadata', () => {
  it('title is exactly the agreed string', () => {
    expect(doc.querySelectorAll('title')).toHaveLength(1)
    expect(doc.title).toBe(TITLE)
  })

  it('meta description present, non-empty, <=160 chars', () => {
    const d = content('name', 'description')
    expect(d).toBeTruthy()
    expect(d!.trim().length).toBeGreaterThan(0)
    expect(d!.length).toBeLessThanOrEqual(160)
  })

  it('og:title / og:description present and non-empty', () => {
    expect(content('property', 'og:title')?.trim()).toBeTruthy()
    expect(content('property', 'og:description')?.trim()).toBeTruthy()
    expect(content('property', 'og:description')!.length).toBeLessThanOrEqual(200)
  })

  it('og:image is the absolute GitHub Pages URL', () => {
    const img = content('property', 'og:image')
    expect(img).toBe(OG_IMAGE)
    expect(new URL(img!).protocol).toBe('https:')
  })

  it('og:url is absolute https and og:type=website', () => {
    const u = content('property', 'og:url')
    expect(u).toBeTruthy()
    expect(() => new URL(u!)).not.toThrow()
    expect(new URL(u!).protocol).toBe('https:')
    expect(content('property', 'og:type')).toBe('website')
  })

  it('twitter:card=summary_large_image', () => {
    expect(content('name', 'twitter:card')).toBe('summary_large_image')
  })

  it('each OG/twitter key appears exactly once (no conflicting duplicates)', () => {
    for (const k of ['og:title', 'og:description', 'og:image', 'og:url', 'og:type']) expect(meta('property', k)).toHaveLength(1)
    expect(meta('name', 'twitter:card')).toHaveLength(1)
    expect(meta('name', 'description')).toHaveLength(1)
  })

  it('<link rel=icon> points to favicon.svg which exists in public/', () => {
    const link = doc.querySelector('link[rel~="icon"]')
    expect(link).not.toBeNull()
    const href = link!.getAttribute('href')!
    expect(href).toMatch(/favicon\.svg$/)
    // href is relative to the site root (public/ is served at root); strip ./ or leading /
    const rel = href.replace(/^\.?\//, '')
    expect(fs.existsSync(path.join(SITE, 'public', rel))).toBe(true)
  })

  it('two theme-color metas, one for light and one for dark media', () => {
    const tc = meta('name', 'theme-color')
    expect(tc).toHaveLength(2)
    const medias = tc.map((m) => m.getAttribute('media') ?? '')
    expect(medias.some((m) => /prefers-color-scheme:\s*light/.test(m))).toBe(true)
    expect(medias.some((m) => /prefers-color-scheme:\s*dark/.test(m))).toBe(true)
    for (const m of tc) expect(m.getAttribute('content')).toMatch(/^#[0-9a-f]{3,8}$/i)
    expect(tc[0].getAttribute('content')).not.toBe(tc[1].getAttribute('content'))
  })
})

describe('no-flash theme script', () => {
  const inline = [...doc.head.querySelectorAll('script:not([src])')].map((s) => s.textContent ?? '')
  const code = inline.find((c) => c.includes('kp-theme'))!

  it('is an inline classic script in <head>, placed before the stylesheet link', () => {
    expect(code).toBeTruthy()
    const s = [...doc.head.querySelectorAll('script:not([src])')].find((x) => x.textContent?.includes('kp-theme'))!
    expect(s.getAttribute('type')).toBeNull()
    const sheet = doc.head.querySelector('link[rel="stylesheet"]')
    if (sheet) expect(s.compareDocumentPosition(sheet) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  const runWith = (storage: { getItem: (k: string) => string | null }) => {
    // Shadow the global localStorage with a stub; document is the real jsdom document.
    new Function('localStorage', code)(storage)
  }
  const store = (v: string | null) => ({ getItem: (k: string) => (k === 'kp-theme' ? v : null) })

  afterEach(() => {
    delete document.documentElement.dataset.theme
  })

  it('kp-theme="dark" -> data-theme="dark"', () => {
    runWith(store('dark'))
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('kp-theme="light" -> data-theme="light"', () => {
    runWith(store('light'))
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it.each([[null], [''], ['Dark'], ['DARK'], [' dark'], ['system'], ['"dark"'], ['undefined']])('kp-theme=%j -> no data-theme', (v) => {
    runWith(store(v))
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
  })

  it('also works against the real jsdom localStorage', () => {
    localStorage.setItem('kp-theme', 'dark')
    try {
      new Function(code)()
      expect(document.documentElement.dataset.theme).toBe('dark')
    } finally {
      localStorage.removeItem('kp-theme')
    }
  })

  it('localStorage.getItem throwing (privacy mode) does not throw and sets nothing', () => {
    expect(() =>
      runWith({
        getItem: () => {
          throw new DOMException('denied', 'SecurityError')
        },
      }),
    ).not.toThrow()
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
  })

  it('localStorage itself undefined/null does not throw', () => {
    expect(() => new Function('localStorage', code)(undefined)).not.toThrow()
    expect(() => new Function('localStorage', code)(null)).not.toThrow()
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
  })
})

// ---- CSS token parsing ----
/** Return the body of the first `{...}` block whose selector (text before `{`) matches `sel`, honoring nesting. */
function block(src: string, sel: RegExp, from = 0): { body: string; end: number } | null {
  const re = new RegExp(sel.source, 'g')
  re.lastIndex = from
  const m = re.exec(src)
  if (!m) return null
  const open = src.indexOf('{', m.index + m[0].length - 1)
  let depth = 0
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}' && --depth === 0) return { body: src.slice(open + 1, i), end: i + 1 }
  }
  throw new Error(`unbalanced block for ${sel}`)
}
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '')
const props = (body: string) => new Set([...stripComments(body).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))
const diff = (a: Set<string>, b: Set<string>) => [...a].filter((x) => !b.has(x)).sort()

describe('index.css theme tokens', () => {
  const css = stripComments(CSS)
  const light = block(css, /(^|\n)\s*:root\s*\{/)
  const darkClass = block(css, /(^|\n)\s*\.dark\s*,\s*:root\[data-theme=["']?dark["']?\]\s*\{/)
  const media = block(css, /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{(?=\s*:root)/)
  const darkMedia = media ? block(media.body, /:root[^{]*\{/) : null

  it('all three token blocks are found', () => {
    expect(light).not.toBeNull()
    expect(darkClass).not.toBeNull()
    expect(media).not.toBeNull()
    expect(darkMedia).not.toBeNull()
  })

  it('OS dark block does not override an explicit data-theme=light choice', () => {
    expect(media!.body).toMatch(/:root:not\(\[data-theme=["']?light["']?\]\)/)
  })

  it('light set is non-trivial and includes the core shadcn tokens', () => {
    const l = props(light!.body)
    expect(l.size).toBeGreaterThan(10)
    for (const k of ['--background', '--foreground', '--primary', '--card', '--ring', '--border']) expect(l).toContain(k)
  })

  // Tokens a dark block may legitimately omit: theme-invariant (--radius) or derived purely from other
  // themed tokens via var() (e.g. --ai-N: color-mix(... var(--primary) ...)), which re-resolve per theme.
  // Hard-coded colors (hsl/#hex) defined only in light would leak light values into dark mode.
  const lightDecls = () =>
    Object.fromEntries([...stripComments(light!.body).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
  const inheritable = (k: string, v: string) => k === '--radius' || (/var\(--/.test(v) && !/(hsl|rgb|oklch|#[0-9a-f]{3})/i.test(v.replace(/color-mix\([^,]*,/, '')))
  const checkDark = (body: string) => {
    const l = props(light!.body)
    const d = props(body)
    const lv = lightDecls()
    return {
      missingHardCoded: diff(l, d).filter((k) => !inheritable(k, lv[k])),
      extraInDark: diff(d, l),
    }
  }

  it('.dark/[data-theme=dark] defines the same custom properties as :root (light), modulo var()-derived/invariant tokens', () => {
    expect(checkDark(darkClass!.body)).toEqual({ missingHardCoded: [], extraInDark: [] })
  })

  it('prefers-color-scheme dark block defines the same custom properties as :root (light), modulo var()-derived/invariant tokens', () => {
    expect(checkDark(darkMedia!.body)).toEqual({ missingHardCoded: [], extraInDark: [] })
  })

  it('the two duplicated dark blocks have identical keys AND identical values (no drift)', () => {
    const decls = (b: string) =>
      Object.fromEntries([...stripComments(b).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim().replace(/\s+/g, ' ')]))
    expect(decls(darkMedia!.body)).toEqual(decls(darkClass!.body))
  })

  it('both dark blocks set color-scheme: dark; light sets color-scheme: light', () => {
    expect(light!.body).toMatch(/color-scheme:\s*light/)
    expect(darkClass!.body).toMatch(/color-scheme:\s*dark/)
    expect(darkMedia!.body).toMatch(/color-scheme:\s*dark/)
  })

  it('[id] scroll-margin-top uses var(--nav-h ...)', () => {
    expect(css).toMatch(/\[id\]\s*\{[^}]*scroll-margin-top:\s*[^;]*var\(--nav-h\b/)
  })

  it('smooth scroll and transitions live only inside prefers-reduced-motion: no-preference', () => {
    const np = block(css, /@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{/)
    expect(np).not.toBeNull()
    expect(np!.body).toMatch(/scroll-behavior:\s*smooth/)
    // No smooth scroll outside the guard.
    const outside = css.replace(np!.body, '')
    expect(outside).not.toMatch(/scroll-behavior:\s*smooth/)
  })

  it('reduce block disables smooth scroll and shortens animations/transitions', () => {
    const r = block(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{/)
    expect(r).not.toBeNull()
    expect(r!.body).toMatch(/scroll-behavior:\s*auto/)
    expect(r!.body).toMatch(/transition-duration/)
    expect(r!.body).toMatch(/animation-duration/)
  })
})

describe('static assets', () => {
  it('og.png is a 1200x630 PNG (IHDR)', () => {
    const buf = fs.readFileSync(path.join(SITE, 'public', 'og.png'))
    expect(buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true)
    expect(buf.subarray(12, 16).toString('ascii')).toBe('IHDR')
    expect(buf.readUInt32BE(16)).toBe(1200)
    expect(buf.readUInt32BE(20)).toBe(630)
  })

  it('og.png is under 5 MB (social crawler limit)', () => {
    expect(fs.statSync(path.join(SITE, 'public', 'og.png')).size).toBeLessThan(5 * 1024 * 1024)
  })

  it('favicon.svg parses as SVG and is not the Vite logo', () => {
    const src = fs.readFileSync(path.join(SITE, 'public', 'favicon.svg'), 'utf8')
    const svg = new DOMParser().parseFromString(src, 'image/svg+xml')
    expect(svg.getElementsByTagName('parsererror')).toHaveLength(0)
    expect(svg.documentElement.nodeName).toBe('svg')
    expect(svg.documentElement.getAttribute('xmlns')).toBe('http://www.w3.org/2000/svg')
    expect(svg.documentElement.getAttribute('viewBox')).toBeTruthy()
    // Vite's default logo: iconify-logos vite gradients/ids and its signature colors.
    expect(src).not.toMatch(/vite/i)
    expect(src).not.toMatch(/#41D1FF|#BD34FE|#FFEA83|#FFDD35/i)
  })
})

// ---- sync-data.mjs ----
const realFacts = JSON.parse(fs.readFileSync(path.join(SITE, 'src', 'data', 'facts.json'), 'utf8')) as { accessed?: string }[]
const realSources = JSON.parse(fs.readFileSync(path.join(SITE, 'src', 'data', 'sources.json'), 'utf8')) as unknown[]
const latest = (fs_: { accessed?: string }[]) =>
  fs_
    .map((f) => f.accessed)
    .filter(Boolean)
    .sort()
    .at(-1)

const temps: string[] = []
afterAll(() => temps.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))

/** Mirror the script's ../../kg/exports and ../../dossier layout in a temp root so the real tree is untouched. */
function sandbox(facts: unknown[], sources: unknown[], pdf: Buffer | null) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kp sync ')) // space: path-quoting edge on Windows
  temps.push(root)
  const site = path.join(root, 'site')
  fs.mkdirSync(path.join(site, 'scripts'), { recursive: true })
  fs.copyFileSync(path.join(SITE, 'scripts', 'sync-data.mjs'), path.join(site, 'scripts', 'sync-data.mjs'))
  fs.mkdirSync(path.join(root, 'kg', 'exports'), { recursive: true })
  fs.writeFileSync(path.join(root, 'kg', 'exports', 'facts.json'), JSON.stringify(facts))
  fs.writeFileSync(path.join(root, 'kg', 'exports', 'sources.json'), JSON.stringify(sources))
  fs.mkdirSync(path.join(root, 'dossier'))
  if (pdf) fs.writeFileSync(path.join(root, 'dossier', 'Party-Dossier-TG-AP.pdf'), pdf)
  fs.mkdirSync(path.join(root, 'deck'))
  fs.writeFileSync(path.join(root, 'deck', 'Party-Pitch-TG-AP.pdf'), '%PDF-1.7\n/Type /Page\n/Type /Pages\n/Type/Page\n')
  const r = spawnSync(process.execPath, [path.join(site, 'scripts', 'sync-data.mjs')], { encoding: 'utf8' })
  const metaPath = path.join(site, 'src', 'data', 'meta.json')
  return {
    status: r.status,
    out: r.stdout + r.stderr,
    site,
    meta: fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : null,
  }
}

describe('scripts/sync-data.mjs', () => {
  it('real outputs: public PDF exists and its size equals meta.pdf_bytes; counts and as_of match facts/sources', () => {
    const m = JSON.parse(fs.readFileSync(path.join(SITE, 'src', 'data', 'meta.json'), 'utf8'))
    const pdf = path.join(SITE, 'public', 'Party-Dossier-TG-AP.pdf')
    expect(fs.existsSync(pdf)).toBe(true)
    expect(fs.statSync(pdf).size).toBe(m.pdf_bytes)
    expect(m.pdf_bytes).toBeGreaterThan(0)
    const deck = path.join(SITE, 'public', 'Party-Pitch-TG-AP.pdf')
    expect(fs.statSync(deck).size).toBe(m.deck_bytes)
    expect(m.deck_pages).toBe(17)
    expect(m.as_of).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(m.as_of).toBe(latest(realFacts))
    expect(m.facts).toBe(realFacts.length)
    expect(m.sources).toBe(realSources.length)
    expect(Object.keys(m).sort()).toEqual(['archived', 'as_of', 'deck_bytes', 'deck_pages', 'facts', 'link_status', 'pdf_bytes', 'requirements', 'sources', 'tiers', 'weak_nodes'])
  })

  it('real public PDF starts with %PDF', () => {
    const head = fs.readFileSync(path.join(SITE, 'public', 'Party-Dossier-TG-AP.pdf')).subarray(0, 5).toString('latin1')
    expect(head).toBe('%PDF-')
  })

  it('sandboxed run copies the PDF and writes meta with size, max accessed, counts', () => {
    const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(1234, 7)])
    const facts = [
      { id: 'a', accessed: '2026-01-05' },
      { id: 'b', accessed: '2026-12-01' },
      { id: 'c', accessed: '2025-12-31' },
      { id: 'd' }, // missing accessed is ignored
      { id: 'e', accessed: '' }, // empty accessed is ignored
    ]
    const r = sandbox(facts, [{}, {}, {}], pdf)
    expect(r.status, r.out).toBe(0)
    const out = path.join(r.site, 'public', 'Party-Dossier-TG-AP.pdf')
    expect(fs.readFileSync(out).equals(pdf)).toBe(true)
    expect(r.meta).toMatchObject({ pdf_bytes: pdf.length, as_of: '2026-12-01', facts: 5, sources: 3, deck_pages: 2 })
    expect(fs.existsSync(path.join(r.site, 'public', 'Party-Pitch-TG-AP.pdf'))).toBe(true)
    // Exports are copied too
    expect(fs.existsSync(path.join(r.site, 'src', 'data', 'facts.json'))).toBe(true)
  })

  it('as_of picks the lexicographic max across year boundaries (YYYY-MM-DD sorts correctly)', () => {
    const r = sandbox([{ accessed: '2025-12-31' }, { accessed: '2026-01-01' }, { accessed: '2025-09-30' }], [], Buffer.from('%PDF-'))
    expect(r.status, r.out).toBe(0)
    expect(r.meta.as_of).toBe('2026-01-01')
    expect(r.meta.sources).toBe(0)
  })

  it('empty facts: counts are 0 and as_of is absent (not a bogus date)', () => {
    const r = sandbox([], [], Buffer.from('%PDF-'))
    expect(r.status, r.out).toBe(0)
    expect(r.meta.facts).toBe(0)
    expect(r.meta.as_of ?? null).toBeNull()
  })

  it('zero-byte PDF: pdf_bytes is 0', () => {
    const r = sandbox([{ accessed: '2026-02-02' }], [{}], Buffer.alloc(0))
    expect(r.status, r.out).toBe(0)
    expect(r.meta.pdf_bytes).toBe(0)
  })

  it('missing dossier PDF: script fails non-zero and writes no meta.json', () => {
    const r = sandbox([{ accessed: '2026-02-02' }], [{}], null)
    expect(r.status).not.toBe(0)
    expect(r.out).toMatch(/ENOENT|Party-Dossier/)
    expect(r.meta).toBeNull()
  })

  it('re-running is idempotent (same meta)', () => {
    const pdf = Buffer.from('%PDF-1.4 x')
    const a = sandbox([{ accessed: '2026-03-03' }], [{}], pdf)
    const second = spawnSync(process.execPath, [path.join(a.site, 'scripts', 'sync-data.mjs')], { encoding: 'utf8' })
    expect(second.status).toBe(0)
    expect(JSON.parse(fs.readFileSync(path.join(a.site, 'src', 'data', 'meta.json'), 'utf8'))).toEqual(a.meta)
  })
})

describe('.gitignore', () => {
  it('site/.gitignore ignores public/Party-Dossier-TG-AP.pdf', () => {
    const lines = fs
      .readFileSync(path.join(SITE, '.gitignore'), 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))
    expect(lines.some((l) => /^\/?public\/Party-Dossier-TG-AP\.pdf$/.test(l) || l === '*.pdf' || l === 'public/*.pdf')).toBe(true)
    // and is not re-included by a later negation
    expect(lines.some((l) => /^!.*Party-Dossier-TG-AP\.pdf$/.test(l))).toBe(false)
  })

  it('og.png and favicon.svg are NOT ignored (they must ship)', () => {
    const txt = fs.readFileSync(path.join(SITE, '.gitignore'), 'utf8')
    expect(txt).not.toMatch(/^\/?public\/?$|og\.png|favicon\.svg|^\*\.png$|^\*\.svg$/m)
  })
})

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { Search } from 'lucide-react'
import { RoleNode, GROUP_META } from '@/components/RoleNode'
import { RolePanel } from '@/components/RolePanel'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { getRole, roleTree, roles, rolePath, slug, type RoleGroup, type RoleNodeTree } from '@/lib/data'

type Filter = 'all' | RoleGroup

const MQ = '(min-width: 768px)'
function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(query).matches,
    () => true,
  )
}

// Classic CSS tree connectors (borders on pseudo-elements, so it reflows). Dashed = backend professional staff.
const CSS = `
.otree ul{display:flex;justify-content:center;padding:20px 0 0;margin:0;list-style:none;position:relative}
.otree>ul{padding-top:0}
.otree li{position:relative;display:flex;flex-direction:column;align-items:center;padding:20px 8px 0}
.otree>ul>li{padding-top:0}
.otree li::before,.otree li::after{content:'';position:absolute;top:0;right:50%;width:50%;height:20px;border-top:2px solid var(--otree-line)}
.otree li::after{right:auto;left:50%;border-left:2px solid var(--otree-line)}
.otree li:only-child::before,.otree li:only-child::after{display:none}
.otree li:only-child{padding-top:0}
.otree li:first-child::before,.otree li:last-child::after{border:0 none}
.otree li:last-child::before{border-right:2px solid var(--otree-line);border-radius:0 10px 0 0}
.otree li:first-child::after{border-radius:10px 0 0 0}
.otree li[data-dashed]::before,.otree li[data-dashed]::after{border-style:dashed}
.otree ul ul::before{content:'';position:absolute;top:0;left:50%;height:20px;border-left:2px solid var(--otree-line)}
.otree ul[data-dashed]::before{border-left-style:dashed}
.otree{--otree-line:color-mix(in oklab,var(--foreground) 35%,transparent)}
`

function descendants(n: RoleNodeTree, out: string[] = []) {
  out.push(n.role.id)
  n.children.forEach((c) => descendants(c, out))
  return out
}

export function OrgTree() {
  const desktop = useMedia(MQ)
  const wide = useMedia('(min-width: 1024px)')
  const root = useMemo(() => roleTree(), [])
  const [heat, setHeat] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [selected, setSelected] = useState<string | null>(null)
  const [focusId, setFocusId] = useState<string>(root.role.id)
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    if (typeof window === 'undefined' || window.matchMedia(MQ).matches) return new Set()
    const s = new Set<string>()
    const walk = (n: RoleNodeTree, d: number) => {
      if (d >= 1 && n.children.length) s.add(n.role.id)
      n.children.forEach((c) => walk(c, d + 1))
    }
    walk(root, 0)
    return s
  })

  const q = query.trim().toLowerCase()
  const filtering = q !== '' || filter !== 'all'
  const matches = useCallback(
    (id: string) => {
      const r = getRole(id)!
      return (!q || r.name.toLowerCase().includes(q)) && (filter === 'all' || r.group === filter)
    },
    [q, filter],
  )
  // ids shown: matches, or ancestors of matches. Without filters: all.
  const shown = useMemo(() => {
    const s = new Set<string>()
    const walk = (n: RoleNodeTree): boolean => {
      const kids = n.children.map(walk).some(Boolean)
      const ok = !filtering || matches(n.role.id) || kids
      if (ok) s.add(n.role.id)
      return ok
    }
    walk(root)
    return s
  }, [root, filtering, matches])

  const isOpen = (n: RoleNodeTree) => n.children.length > 0 && (filtering || !collapsed.has(n.role.id))
  const flat = useMemo(() => {
    const out: { n: RoleNodeTree; parent: string | null }[] = []
    const walk = (n: RoleNodeTree, parent: string | null) => {
      if (!shown.has(n.role.id)) return
      out.push({ n, parent })
      if (n.children.length && (filtering || !collapsed.has(n.role.id))) n.children.forEach((c) => walk(c, n.role.id))
    }
    walk(root, null)
    return out
  }, [root, shown, collapsed, filtering])

  const toggle = useCallback((id: string) => {
    setCollapsed((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const focusNode = (id: string) => {
    setFocusId(id)
    document.getElementById(slug(id))?.focus()
  }

  // Deep link #role-x: expand ancestors, pin the role (useHashTarget focuses the node).
  useEffect(() => {
    const run = () => {
      const h = decodeURIComponent(location.hash.slice(1))
      if (!h.startsWith('role-')) return
      const role = roles.find((r) => slug(r.id) === h)
      if (!role) return
      setQuery('')
      setFilter('all')
      setCollapsed((s) => {
        const next = new Set(s)
        rolePath(role.id).forEach((p) => next.delete(p.id))
        return next
      })
      setSelected(role.id)
      setFocusId(role.id)
    }
    run()
    window.addEventListener('hashchange', run)
    return () => window.removeEventListener('hashchange', run)
  }, [])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      if (selected) {
        setSelected(null)
        e.stopPropagation()
      }
      return
    }
    const el = (e.target as HTMLElement).closest<HTMLElement>('[role="treeitem"]')
    if (!el) return
    const id = el.dataset.roleId!
    const i = flat.findIndex((x) => x.n.role.id === id)
    if (i < 0) return
    const cur = flat[i]
    let go: string | null | undefined
    switch (e.key) {
      case 'ArrowDown': go = flat[i + 1]?.n.role.id; break
      case 'ArrowUp': go = flat[i - 1]?.n.role.id; break
      case 'Home': go = flat[0].n.role.id; break
      case 'End': go = flat[flat.length - 1].n.role.id; break
      case 'ArrowRight':
        if (cur.n.children.length && !isOpen(cur.n)) toggle(id)
        else go = flat[i + 1]?.parent === id ? flat[i + 1].n.role.id : undefined
        break
      case 'ArrowLeft':
        if (isOpen(cur.n) && !filtering) toggle(id)
        else go = cur.parent
        break
      case 'Enter':
      case ' ':
        setSelected(id)
        break
      default:
        return
    }
    e.preventDefault()
    if (go) focusNode(go)
  }

  const scrollRef = useRef<HTMLDivElement>(null)
  const rootKey = flat.length === 0 ? '' : `${desktop}|${filter}|${q}`
  useLayoutEffect(() => {
    const sc = scrollRef.current
    const el = sc?.querySelector<HTMLElement>(`[data-role-id="${root.role.id}"]`)
    if (!sc || !el) return
    const sr = sc.getBoundingClientRect()
    const er = el.getBoundingClientRect()
    sc.scrollLeft = Math.max(0, sc.scrollLeft + er.left - sr.left - (sr.width - er.width) / 2)
  }, [rootKey, root])

  const role = selected ? getRole(selected) ?? null : null

  const renderNode = (n: RoleNodeTree, level: number) => (
    <RoleNode
      role={n.role}
      level={level}
      heat={heat}
      selected={selected === n.role.id}
      tabbable={focusId === n.role.id}
      expanded={n.children.length ? isOpen(n) : undefined}
      desktop={desktop}
      dimmed={filtering && !matches(n.role.id)}
      onSelect={setSelected}
      onToggle={toggle}
      onFocusItem={setFocusId}
    />
  )

  const kidsOf = (n: RoleNodeTree) => (isOpen(n) ? n.children.filter((c) => shown.has(c.role.id)) : [])

  const renderDesktop = (n: RoleNodeTree, level: number) => {
    const kids = kidsOf(n)
    return (
      <li key={n.role.id} role="none" data-dashed={n.role.group === 'grp:backend' ? '' : undefined}>
        {renderNode(n, level)}
        {kids.length > 0 && (
          <ul role="group" data-dashed={kids.every((k) => k.role.group === 'grp:backend') ? '' : undefined}>
            {kids.map((k) => renderDesktop(k, level + 1))}
          </ul>
        )}
      </li>
    )
  }

  const renderMobile = (n: RoleNodeTree, level: number) => {
    const kids = kidsOf(n)
    return (
      <li key={n.role.id} role="none">
        {renderNode(n, level)}
        {kids.length > 0 && (
          <ul role="group" className="ml-4 mt-2 space-y-2 border-l-2 pl-3" style={{ borderStyle: kids.every((k) => k.role.group === 'grp:backend') ? 'dashed' : 'solid' }}>
            {kids.map((k) => renderMobile(k, level + 1))}
          </ul>
        )}
      </li>
    )
  }

  const total = useMemo(() => descendants(root).length, [root])

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4 lg:flex-row lg:items-center lg:justify-between">
        <label className="relative block lg:w-64">
          <span className="sr-only">Search roles</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search roles" className="h-11 rounded-xl pl-9" />
        </label>
        <ToggleGroup
          type="single"
          variant="outline"
          value={filter}
          onValueChange={(v) => setFilter((v || 'all') as Filter)}
          aria-label="Show branch"
          className="flex-wrap justify-start"
        >
          <ToggleGroupItem value="all" className="h-11 rounded-xl px-3">All</ToggleGroupItem>
          {(Object.keys(GROUP_META) as RoleGroup[]).map((g) => (
            <ToggleGroupItem key={g} value={g} className="h-11 rounded-xl px-3">
              {g === 'grp:state' ? 'Wings' : GROUP_META[g].label.split(' ')[0]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
          <Switch checked={heat} onCheckedChange={setHeat} aria-label="AI heat" />
          AI heat
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl bg-muted/50 px-4 py-3 text-xs" aria-label="Legend" role="group">
        {(Object.keys(GROUP_META) as RoleGroup[]).map((g) => (
          <span key={g} className="inline-flex items-center gap-1.5">
            <span className="h-4 w-1 rounded" style={{ background: GROUP_META[g].color }} aria-hidden />
            {GROUP_META[g].label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="w-6 border-t-2 border-foreground/40" aria-hidden /> reports to
          <span className="ml-1 w-6 border-t-2 border-dashed border-foreground/40" aria-hidden /> professional staff (report to Campaign manager, then President)
        </span>
        {heat && (
          <span className="inline-flex items-center gap-1.5">
            AI heat (midpoint):
            {['0-20', '20-40', '40-60', '60-80', '80-100'].map((l, i) => (
              <span key={l} className="inline-flex items-center gap-1 tabular-nums">
                <span className="size-4 rounded border" style={{ background: `var(--ai-${i + 1})` }} aria-hidden />
                {l}%
              </span>
            ))}
          </span>
        )}
        <span className="text-muted-foreground">"Estimate" = illustrative expert judgement, share of tasks, not jobs.</span>
      </div>

      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1 rounded-2xl border bg-card p-4" onKeyDown={onKeyDown}>
          <p className="mb-3 text-xs text-muted-foreground">{shown.size} of {total} roles shown. Arrow keys move, Enter pins details, Esc closes.</p>
          {flat.length === 0 ? (
            <p className="text-sm text-muted-foreground">No role matches.</p>
          ) : desktop ? (
            <div ref={scrollRef} className="overflow-x-auto pb-6">
              <style>{CSS}</style>
              <div className="otree mx-auto w-max min-w-full">
                <ul role="tree" aria-label="Party organisation chart">
                  {renderDesktop(root, 1)}
                </ul>
              </div>
            </div>
          ) : (
            <ul role="tree" aria-label="Party organisation chart">
              {renderMobile(root, 1)}
            </ul>
          )}
        </div>
        {wide && <RolePanel role={role} desktop onClose={() => setSelected(null)} />}
      </div>
      {!wide && <RolePanel role={role} desktop={false} onClose={() => setSelected(null)} />}
    </div>
  )
}

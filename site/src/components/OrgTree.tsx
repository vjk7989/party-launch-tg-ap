import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { Search } from 'lucide-react'
import { RolePanel } from '@/components/RolePanel'
import { RoleNode, roleTeamLabel, TeamDot, teamId, teamShort, type Stage } from '@/components/RoleNode'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { getRole, roleTree, roles, rolePath, safeDecodeHash, slug, type RoleNodeTree } from '@/lib/data'
import teamsJson from '@/data/teams.json'

const teams = teamsJson as unknown as { id: string; label: string }[]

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

/** Ids of nodes with children deeper than `openLevels` (root is level 1). */
function collapsedBeyond(root: RoleNodeTree, openLevels: number) {
  const s = new Set<string>()
  const walk = (n: RoleNodeTree, level: number) => {
    if (level > openLevels && n.children.length) s.add(n.role.id)
    n.children.forEach((c) => walk(c, level + 1))
  }
  walk(root, 1)
  return s
}

export interface OrgTreeProps {
  stage?: Stage
  /** Search text. When omitted, OrgTree renders its own search box. */
  query?: string
  /** Pinned role id. When omitted, selection is kept internally. */
  selectedId?: string | null
  onSelect?: (id: string | null) => void
  /** Full-screen copy: render no element ids / data-role-id, so the inline tree keeps the only ones. */
  noIds?: boolean
}

export function OrgTree({ stage = 'launch', query: queryProp, selectedId, onSelect, noIds = false }: OrgTreeProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const nodeEl = (id: string) => rootRef.current?.querySelector<HTMLElement>(`[data-tree-node="${id}"]`) ?? null
  const wide = useMedia('(min-width: 1024px)')
  const root = useMemo(() => roleTree(), [])
  const [ownQuery, setOwnQuery] = useState('')
  const query = queryProp ?? ownQuery
  const [team, setTeam] = useState<string | null>(null)
  const [ownSelected, setOwnSelected] = useState<string | null>(null)
  const selected = selectedId !== undefined ? selectedId : ownSelected
  const select = useCallback(
    (id: string | null) => {
      setOwnSelected(id)
      onSelect?.(id)
    },
    [onSelect],
  )
  const [focusId, setFocusId] = useState<string>(root.role.id)
  const [collapsed, setCollapsed] = useState<Set<string>>(() =>
    collapsedBeyond(root, typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches ? 2 : 1),
  )

  const q = query.trim().toLowerCase()
  const filtering = q !== '' || team !== null
  const matches = useCallback(
    (id: string) => {
      const r = getRole(id)!
      return (!q || r.name.toLowerCase().includes(q) || roleTeamLabel(r).toLowerCase().includes(q)) && (!team || teamId(r) === team)
    },
    [q, team],
  )
  // Shown: matches plus their ancestors (which stay, dimmed, and are forced open). Without filters: all.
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

  const isOpen = useCallback((n: RoleNodeTree) => n.children.length > 0 && (filtering || !collapsed.has(n.role.id)), [filtering, collapsed])
  const flat = useMemo(() => {
    const out: { n: RoleNodeTree; parent: string | null }[] = []
    const walk = (n: RoleNodeTree, parent: string | null) => {
      if (!shown.has(n.role.id)) return
      out.push({ n, parent })
      if (isOpen(n)) n.children.forEach((c) => walk(c, n.role.id))
    }
    walk(root, null)
    return out
  }, [root, shown, isOpen])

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
    nodeEl(id)?.focus()
  }

  // Deep link #role-x: clear filters, expand ancestors, pin, focus once rendered.
  const pendingFocus = useRef<string | null>(null)
  useEffect(() => {
    const run = () => {
      const h = safeDecodeHash()
      if (!h || !h.startsWith('role-')) return
      const role = roles.find((r) => slug(r.id) === h)
      if (!role) return
      setOwnQuery('')
      setTeam(null)
      setCollapsed((s) => {
        const next = new Set(s)
        rolePath(role.id).forEach((p) => next.delete(p.id))
        return next
      })
      select(role.id)
      setFocusId(role.id)
      pendingFocus.current = role.id
    }
    run()
    window.addEventListener('hashchange', run)
    return () => window.removeEventListener('hashchange', run)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const id = pendingFocus.current
    if (!id) return
    const el = nodeEl(id)
    if (!el) return
    pendingFocus.current = null
    el.scrollIntoView({ block: 'center' })
    el.focus({ preventScroll: true })
  })

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      if (selected) {
        select(null)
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
        select(id)
        break
      default:
        return
    }
    e.preventDefault()
    if (go) focusNode(go)
  }

  const role = selected ? getRole(selected) ?? null : null
  const total = roles.length
  const closePanel = useCallback(() => select(null), [select])

  const renderNode = (n: RoleNodeTree, level: number) => {
    const kids = isOpen(n) ? n.children.filter((c) => shown.has(c.role.id)) : []
    return (
      <li key={n.role.id} role="none">
        <RoleNode
          role={n.role}
          level={level}
          stage={stage}
          selected={selected === n.role.id}
          tabbable={focusId === n.role.id}
          expanded={n.children.length ? isOpen(n) : undefined}
          dimmed={filtering && !matches(n.role.id)}
          onSelect={select}
          onToggle={toggle}
          onFocusItem={setFocusId}
          noId={noIds}
        />
        {kids.length > 0 && (
          <ul
            role="group"
            className="ml-5 mt-1.5 space-y-1.5 border-l-2 pl-2 sm:pl-3"
            style={{ borderStyle: kids.every((k) => k.role.group === 'grp:backend') ? 'dashed' : 'solid' }}
          >
            {kids.map((k) => renderNode(k, level + 1))}
          </ul>
        )}
      </li>
    )
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border bg-card p-3">
        {queryProp === undefined && (
          <label className="relative block sm:max-w-xs">
            <span className="sr-only">Search roles</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={ownQuery} onChange={(e) => setOwnQuery(e.target.value)} placeholder="Search roles" className="h-11 rounded-xl pl-9" />
          </label>
        )}
        <div role="group" aria-label="Filter by team" className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {teams.map((t) => {
            const on = team === t.id
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                onClick={() => setTeam(on ? null : t.id)}
                className={cn(
                  'inline-flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors duration-150 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none',
                  on && 'border-primary bg-accent',
                )}
              >
                <TeamDot id={t.id} />
                {teamShort(t.label)}
              </button>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {shown.size} of {total} roles shown. Arrow keys move, Enter pins details, Esc closes. Dashed rail: professional staff, reporting via the Campaign manager.
          </p>
          <div className="flex gap-2">
            <Button variant="outline" className="min-h-11 rounded-xl" onClick={() => setCollapsed(new Set())}>Expand all</Button>
            <Button
              variant="outline"
              className="min-h-11 rounded-xl"
              onClick={() => setCollapsed(collapsedBeyond(root, 1))}
            >
              Collapse all
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
        <div ref={rootRef} className="min-w-0 rounded-2xl border bg-card p-3 sm:p-4" onKeyDown={onKeyDown}>
          {flat.length === 0 ? (
            <p className="text-sm text-muted-foreground">No role matches.</p>
          ) : (
            <ul role="tree" aria-label="Party organisation chart">
              {renderNode(root, 1)}
            </ul>
          )}
        </div>
        {wide && <RolePanel role={role} desktop stage={stage} showHierarchyLink={false} onClose={closePanel} />}
      </div>
      {!wide && <RolePanel role={role} desktop={false} stage={stage} showHierarchyLink={false} onClose={closePanel} />}
    </div>
  )
}

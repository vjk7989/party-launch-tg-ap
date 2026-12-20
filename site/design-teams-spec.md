# Organisation section: design spec (Teams + Hierarchy)

Fixes audit P1-4, P1-5, P1-6. No new dependencies. Colour from tokens only; tiles `rounded-2xl`, feature tile `rounded-3xl`.

## 1. Information architecture

One control bar under the section header (`rounded-2xl border bg-card p-3`, sticky `top-16`):

- **View** segmented control (`ToggleGroup`, tab semantics): `Teams` (default) | `Hierarchy`.
- **Stage** segmented control: `Lean` | `Launch` (default) | `Election`. Drives every headcount and payroll figure in both views.
- Search input (filters role lists and the tree).

Drill path: **team tile -> team sheet (role list) -> role row -> RolePanel** (responsibilities, AI meter, automate / augment / human, tools, cost, FactChips). RolePanel is the only role-detail surface. Its "Show in hierarchy" link sets `#role-<slug>`; any `#role-*` hash switches to Hierarchy, expands ancestors and pins the role. View state lives in `Organisation.tsx`.

## 2. Teams view

12-column `BentoGrid`, `gap-4`. Pass explicit spans; the `sm` preset gives 3+3+2 at 768.

| Tile | 375 | 768 | 1440 |
|---|---|---|---|
| A. Summary (feature) | 12 | 4 | 3 |
| B. Staffing by stage | 12 | 8 | 6 |
| C. Most + least AI-exposed, ONE tile | 12 | 12 | 3 |
| D. Team tiles x8 | 12 | 6 each | 3 each |

1440 rows: A+B+C, then 4+4. No single-tile row at any width.

- **A**: 66 roles, "in 8 teams", total headcount for the selected stage.
- **B** (the missing backend team table): rows = 8 teams; columns = Lean / Launch / Election headcount, then monthly payroll for the selected stage; totals footer. Selected stage column `bg-accent`. Below 640px: stacked cards. FactChip per row.
- **C**: two stacked rows (role name, range, compact meter, FactChip), one Estimate badge.
- **D** (a `<button>`, min-height 220px, left-aligned): 4px left rule in team colour + lucide icon; short label (text before " - "); `N roles`; headcount for selected stage with muted lean / launch / election triplet; payroll; compact AI meter with team average; "Top automatable" = 3 most frequent `ai.automate` strings as chips; chevron. Hover: `shadow-hover`, `-translate-y-0.5`, 150ms.

**Team sheet** (shadcn `Sheet`): right, 480px from md; bottom, 85vh below. Label, description, FactChips, staffing line, then role rows ordered by reporting depth (name, headcount, compact meter, range). A row swaps the sheet to RolePanel with "Back to <team>". Esc closes; focus returns to the tile.

**Nulls**: payroll = sum of non-null `monthly_cost_inr[stage]`. Partial: amount plus muted "n of m roles costed". All null: muted pill "Not sourced" (never 0 or a dash). Null headcount: "Headcount not set", excluded from totals; totals row notes "excludes n roles".

## 3. Hierarchy view

**Recommendation: collapsible indented outline at every width** (the existing `renderMobile` branch). Delete the centred CSS-connector tree and its `w-max` scroller.

Why: 66 nodes with fan-outs of 8+ cannot fit 800px as a top-down chart; scroll-with-arrows still hides three quarters of it; Miller columns lose sibling context and fail at 375. An outline is full-width by construction, wraps names, keeps the current keyboard model, and prints.

- lg: `grid-cols-[minmax(0,1fr)_400px]`; outline left, RolePanel `sticky top-32` right. Below lg, RolePanel opens in the Sheet.
- Default open: depth 1-2 at md+, depth 1 below. "Expand all" / "Collapse all" buttons.
- Node row (min-height 44px, `rounded-xl`): chevron, name (wraps, never truncates), team dot + short label, headcount for stage, right-aligned 64px AI mini-bar + range. Indent 20px per level with 2px `border-l`; dashed for professional staff.
- Replace the four branch chips with **eight team chips** (wrap; scroll-snap strip below 640px). Non-matching ancestors stay, dimmed to 55%.
- Keep: HoverCard preview on hover/focus, click / Enter pins RolePanel, Esc unpins, deep links. Remove the "AI heat" switch; the mini-bar is always on.

## 4. AI share presentation

One meter everywhere (`AIShareMeter` + `variant="compact"`): track `bg-border`, band min..max, midpoint tick in `--foreground`, numeric range always printed beside it. Band colour by midpoint bin `--ai-1..5`; redefine these as opaque mixes with `--card` (not `transparent`), and give bins 1-2 a 1px `--primary` outline.

Add eight `--team-*` tokens (light about 38% lightness, dark about 68%; hues: front-end 259, back-end 190, technical 215, marketing 325, sales 32, analysis 158, legal 4, finance 85). Always paired with a text label.

Legend strip under the control bar: five bins, Estimate badge, and: "AI share estimates task time, not jobs: each role's tasks are mapped to published AI-exposure studies and adjusted by judgement; team figures average the role midpoints."

## 5. Accessibility and motion

- View tabs: arrow keys, `aria-selected`, `role="tabpanel"`. Stage: radio group labelled "Staffing stage"; totals in `aria-live="polite"`.
- Tree keeps `tree` / `treeitem`, `aria-expanded`, `aria-level`, arrows / Home / End / Enter / Esc.
- Focus ring 2px `--ring`, 2px offset, on every tile, row, chip. Targets 44px minimum.
- Meters: `role="meter"`, `aria-valuetext` "x to y percent, estimate".
- Motion 150-200ms ease-out (shadow, transform, `grid-template-rows`). Reduced motion: no transforms or height animation.

## Acceptance criteria

1. At 375 / 768 / 1440, both themes: page `scrollWidth <= innerWidth`; nothing inside `#organisation` has `scrollWidth > clientWidth` except the chip strip below 640px.
2. No role or team name truncated or clipped in either view.
3. No single-tile bento row at 768 or 1440.
4. 8 team tiles; role counts sum to 66.
5. Staffing tile lists lean / launch / election headcount for 8 teams plus totals; changing Stage updates every headcount and payroll figure.
6. All-null cost shows "Not sourced"; partial shows "n of m roles costed"; "0" payroll and "NaN" never render.
7. Tile -> sheet -> role -> RolePanel works by keyboard alone; Esc returns focus to the tile.
8. `#role-<slug>` opens Hierarchy, ancestors expanded, role pinned.
9. Every AI figure has a numeric range and an Estimate badge in view; every team tile and RolePanel has a FactChip.
10. Text contrast >= 4.5:1; meter band vs track >= 3:1; light and dark.
11. Reduced motion: no transform or height transition runs.
12. Build and lint pass; no new dependencies.

## Implementation split

- **A (Teams)**: `src/index.css`, `src/lib/data.ts`, `src/components/AIShareMeter.tsx`, new `src/components/TeamsView.tsx` (tiles, staffing tile, sheet), `src/sections/Organisation.tsx`.
- **B (Hierarchy)**: `src/components/OrgTree.tsx`, `src/components/RoleNode.tsx`, `src/components/RolePanel.tsx`.

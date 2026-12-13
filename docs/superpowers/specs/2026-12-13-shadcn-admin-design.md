# shadcn-svelte admin (branded)

**Date:** 2026-12-13
**Status:** implemented — visual direction revised in
`2026-12-13-shadcn-admin-style-revision.md` (neutral shadcn-admin palette,
plain groups, toolbar/table, ⌘K).
**Scope:** `/admin` only. Storefront, API, D1, R2 untouched.

## Intent

Replace the hand-rolled Tailwind admin chrome with a **branded shadcn-svelte
dashboard shell** and a small set of shared page patterns. Desktop follows
shadcn-svelte's `dashboard-01` + `sidebar-07` blocks; phone widths use the same
shell (the sidebar becomes a Sheet) with card-based lists, filter sheets and
sticky form footers. The admin wears the Cahaya Bahari brand, pinned to the
Aqua Fresh palette. The public storefront keeps its five-theme design.

Why: every admin page currently repeats its own header, filter card, table,
pagination and form chrome. Nine list pages and their forms each carry ~150–250
lines of bespoke markup, so a visual change means touching every file. A shared
kit makes the admin consistent now and cheap to extend later, and finally gives
the phone experience a deliberate shape instead of a squeezed desktop table.

The first vertical slice is **Admin → Products** (list, new, edit), because it
exercises the full pattern: page header, filter bar/sheet, sortable table,
pagination, image preview, create/edit forms, image upload/reorder, delete
confirmation, RBAC and i18n. Once products reads well on desktop and phone, the
remaining pages migrate onto the same kit.

## Decisions made with the user

- Use **shadcn-svelte** as the component base (`dashboard-01` / `sidebar-07` as
  the structural reference, branded).
- **Admin only.** The public storefront keeps its current design.
- **Wear Cahaya Bahari**, not Ant Design's own identity. Admin pins the **Aqua
  Fresh** palette and does not follow a visitor's stored storefront theme.
- **Patterns first, then pages.** Build the shell + kit, then migrate pages onto
  it.
- **Products first** to validate the kit.
- Drop the earlier Ant Design Pro / Ant Design Mobile framing entirely.

## Goals

- Admin shell: inset collapsible sidebar, slim header with breadcrumb, grouped
  navigation filtered by role, user footer with profile/logout, language toggle.
- A small admin kit: page header, filter bar (inline + mobile sheet), table card,
  responsive record list, pagination, form card, empty state, status badge,
  confirm dialog, toasts.
- Products list/new/edit fully rebuilt on the kit with **identical behaviour**:
  URL-driven filters (1s text debounce), server sort, page + page size, create,
  edit, image upload/reorder/delete, RBAC gate, EN/ID copy.
- Phone at 360–430 px: sidebar as a Sheet, no horizontal table scrolling, cards
  per record, filters in a bottom sheet, forms single-column with a sticky
  footer.
- After products, every remaining admin page can migrate without inventing new
  page chrome.

## Non-goals

- Storefront redesign, public theme changes, dark mode, RTL.
- Backend, API contract, D1 schema, R2, auth/RBAC semantics.
- i18n copy changes, pagination semantics, URL parameter semantics.
- New product features (no bulk edit, no new sort/filter capabilities).
- Charts, metrics dashboard, global command search, PWA/offline.
- Replacing TanStack Query, `adminSession` or `admin-pagination`.

## Anti-goals

- A permanently half-migrated admin where the shell is shadcn but page bodies
  keep the old bespoke controls. The migration must finish.
- Two filter/table/form systems living side by side at the end.
- Losing deep-linkable filter/sort/page state or browser back/forward.
- Loading all product rows client-side to satisfy a generic data table.
- An admin that changes colour per visitor because it inherits the storefront
  theme picker.

## Constraints

- **SvelteKit 2 + Svelte 5 runes**, Tailwind 4, `adapter-cloudflare`. Admin is
  client-gated (Bearer token in `localStorage`), so it has no SEO value.
- **shadcn-svelte is already configured**: `components.json` style `nova`,
  registry `https://shadcn-svelte.com/registry`; `cn` comes from the `cn`
  package. Installed today: badge, button, input, checkbox, popover, calendar,
  range-calendar, separator.
- **Tokens live in `src/app.css`** (`@theme inline` + `[data-theme]`). The
  shadcn map is partial: `accent`, `sidebar-*`, `radius`, `ring`-adjacent pieces
  to be completed.
- **Locale routing**: admin URLs go through `localize()` / reroute; every label
  comes from `$lib/locale.svelte.ts`.
- **Server-driven data**: products are paginated, sorted and filtered by the
  API. Never fetch all rows.
- **No test framework.** Verification is `pnpm --filter web check`,
  `pnpm --filter web build`, and manual browser checks against local D1/R2.

## Approaches considered

**A. Patterns first, then pages (chosen).** Build the shell plus a compact admin
kit, then migrate pages onto it, starting with products to prove the kit. One
place to change; consistent end state; no duplicated page chrome. Costs a little
before the first visible page changes.
**B. One slice at a time.** Rebuild products with raw shadcn pieces, extract the
kit afterwards, then roll out. Faster first screenshot, but the kit would be
rewritten after the second slice. Rejected.
**C. In-place restyle.** Keep each page's markup and swap classes/components per
page. Fastest per page, but repeats layout code and drifts. Rejected.

**Data table sub-choice.** Use the shadcn table primitives inside a shared
`TableCard` shell, with the page owning its columns and cells. Do **not** adopt
TanStack Table: its client-side sorting/filtering/selection models duplicate
what the API and URL already do. Rejected as unnecessary complexity.
**Form sub-choice.** Stack labels above controls (shadcn convention) in a
single column, dropping the current 180 px label-left row. Rejected keeping the
horizontal `Field` layout: it is the AntD-ish part we are leaving behind.

## How it works

### Shell

- **Theme pinning**: admin routes force `data-theme="aqua-fresh"` on `<html>`
  while mounted, then restore the visitor's saved storefront theme on leaving.
  `app.html`'s pre-paint script branches on `/admin` so a direct load or reload
  never flashes the storefront theme. `localStorage` is never rewritten. This
  is required because Sheet, DropdownMenu, Select, AlertDialog, Tooltip,
  Popover and Sonner portal into `document.body`; a wrapper element cannot
  reach them.
  - Rejected: a `<div data-theme="aqua-fresh">` wrapper (does not reach
    portals) and per-component portal targets (fragile, touches every overlay).
- `Sidebar.Provider` (collapsible to icons) → `Sidebar.Root` (`variant="inset"`)
  → `Sidebar.Inset`.
- **Sidebar header**: fish mark + "Cahaya Bahari" + "Admin" lockup, linking to
  `/admin/products`.
- **Sidebar content**: the existing four groups — Store, Content, Leads, System
  — as collapsible `Sidebar.Group` + `Sidebar.Menu` sections with lucide group
  icons. Items keep the current role filter (`adminSession.can(...)`) and active
  state. Group expansion persists (new storage key; the old key's inverted
  semantics must not be reused).
- **Sidebar footer**: `NavUser` with initials avatar, email, and a dropdown
  (Profile, View site, Logout).
- **Header**: `Sidebar.Trigger`, vertical separator, breadcrumb (group → page;
  deepest segment on edit pages), then language toggle on the right. No global
  search yet.
- **Content**: muted canvas, full-width main with `px-4 py-6 lg:px-6`; each page
  opens with `AdminPageHeader`.
- **Mobile**: shadcn's sidebar becomes a Sheet opened from the header trigger.
  No bottom tab bar. Header stays at the top; content stacks.
- **Login**: centered `Card` with brand mark (shadcn `login-03` pattern), same
  form logic and redirects. It stays outside the shell.

### Admin kit

Keep the kit small; pages own their data and columns.

- `AdminPageHeader` — title, optional description, `actions` snippet.
- `AdminFilterBar` — desktop: card with inline fields, active-filter count,
  Reset; phone: a "Filters (n)" button opening a `Sheet` with the same fields
  and Apply/Reset. Children render once in whichever branch is mounted.
- `TableCard` — Card + header/toolbar slot + table area + optional footer;
  built on shadcn `Table` primitives.
- `MobileRecordList` — `records` + `card` snippet; rendered only below `md`,
  while the table shows at `md+`.
- `AdminPagination` — total, page, page count, page size; shows range and
  page-size select on desktop, compact prev/next on phone.
- `AdminFormCard` — Card with optional sections and a footer (Save/Cancel);
  footer sticks above the safe area on phone.
- `StatusBadge` — maps `active` / `draft` (and review statuses later) to brand
  badge classes.
- `ConfirmDialog` — AlertDialog wrapper for destructive confirms with busy
  state.
- `EmptyState` — icon, title, description, optional action.
- `Toaster` — sonner mounted once in the admin layout; success/error toasts.

### Products slice

- **List**: page header + "New product"; filter bar (name, SKU, category,
  status) with the existing 1 s debounce, Reset and active count; table card
  with sortable Name / Price / Status / Updated headers, image thumb (opens the
  existing lightbox), name + SKU + category, price in `id-ID`, status badge,
  updated timestamp, and a row action menu (Edit, Delete → AlertDialog).
  Pagination footer. Phone: cards with the same information, filter button
  opens the sheet, compact pagination.
- **New / Edit**: `AdminFormCard` with stacked fields (images, name, slug
  preview, category, description, price, SKU, status), the existing
  `AdminImageGrid` behaviour untouched, inline error alert, toast on success,
  and the same post-save navigation (create → list or edit when images
  uploaded; edit → list, following a slug change). Cancel returns to the list.
- **Preserved**: auth refresh, TanStack Query keys/prefetch, URL state, RBAC
  gate, API payloads, i18n strings.

### Tokens and brand

- Pin admin to Aqua Fresh (`--brand #3b8587`, `--accent-soft #fdeeea`,
  `--fdisplay` Plus Jakarta Sans, `--bg` white).
- **Keep storefront tokens untouched.** `--accent` stays the coral
  (`#f29a8f`) and `--muted` stays the text grey (`#5f7377`); do not repoint
  either to shadcn meanings. Generated shadcn components are adapted to the
  site's tokens at install time, which is already the repo convention
  (`hover:bg-band`, `bg-accent-soft`), instead of renaming site utilities and
  editing ~30 storefront files. Concretely: shadcn `bg-muted` surfaces become
  `bg-band`, `bg-accent` hover states become `bg-band` or `bg-accent-soft`.
- Additive tokens only: complete `--color-sidebar`, `--sidebar-foreground`,
  `--sidebar-primary`, `--sidebar-primary-foreground`, `--sidebar-accent`,
  `--sidebar-accent-foreground`, `--sidebar-border`, `--sidebar-ring`,
  `--radius`, plus an admin-only `--admin-bg` pale canvas (Aqua Fresh `--bg` is
  pure white). Sidebar is a light brand-tinted surface, not a solid teal slab.
- `--color-muted-foreground` already maps to `--muted`; keep it.
- No chart tokens: no charts in scope.
- The only storefront-adjacent edits are the theme-pinning wiring in `app.html`
  and the root layout; rendered storefront output must stay identical.

### Components to add (shadcn-svelte CLI)

`sidebar`, `breadcrumb`, `card`, `table`, `sheet`, `dropdown-menu`, `select`,
`label`, `textarea`, `alert-dialog`, `sonner`, `avatar`, `tooltip`, `skeleton`,
`scroll-area`, `collapsible`. Reuse existing `badge`, `button`, `input`,
`checkbox`, `popover`, `separator`. Exact additions confirmed during
implementation; unused ones are dropped.

### Rollout

1. **Foundation** — add components, complete tokens, build shell + kit +
   login card. Existing pages keep working inside the new shell (temporarily
   mixed look is accepted only during rollout).
2. **Products** — list/new/edit on the kit; QA desktop + phone.
3. **Store group** — categories, featured, reviews list/new/edit/bulk.
4. **Content** — menus, content.
5. **Leads** — list, detail.
6. **System** — users, roles, permissions.
7. **Sweep** — delete `AdminFilters` and dead chrome, final responsive pass,
   confirm no page keeps bespoke header/table/form markup.

## What's left to the builder

- Final kit prop shapes and whether `MobileRecordList` shares cell snippets with
  the table row.
- Exact sidebar token values within the Aqua Fresh palette; sidebar collapse
  persistence mechanism.
- `AdminFilterBar` breakpoint handling (conditional mount by `matchMedia` versus
  duplicated markup).
- Native `<select>` versus shadcn `Select` for category/status filters (native
  is acceptable if it keeps keyboard and mobile behaviour simple).
- Whether `AdminImageGrid` gets restyled now or keeps its current markup until
  its own pass.
- Whether any dashboard landing page is added (not in scope; default admin
  landing stays `/admin/users` / `/admin/products`).

## Calls made during review

- **Token collisions** (`accent`, `muted`): protect the storefront; adapt
  generated components to site tokens rather than remap the tokens. No
  storefront file changes beyond theme pinning.
- **Theme pinning**: force `data-theme` on `<html>` while in admin, restore the
  saved storefront theme on exit, branch in `app.html` to avoid flash. A
  wrapper cannot brand portaled overlays.

## Verification

- `pnpm --filter web check` → 0 errors; `pnpm --filter web build` succeeds.
- Browser at 1440 / 1024 / 768 / 390 / 360 px: sidebar inset/collapse/sheet,
  group open/close, active item, breadcrumb, language switch, logout.
- Products: each filter, 1 s debounce, each sort column, page size, prev/next,
  deep-link + back/forward, empty and error states, RBAC (staff/viewer),
  delete confirm, create with images, edit + reorder + delete image, toasts.
- EN and ID copy on every touched screen.
- No horizontal overflow on a 360 px viewport.
- Visit admin with a non-Aqua storefront theme saved, then return to the
  storefront: admin stays branded and the storefront theme is restored, with no
  flash on reload.
- Storefront pages unchanged (spot-check home, products, product detail).

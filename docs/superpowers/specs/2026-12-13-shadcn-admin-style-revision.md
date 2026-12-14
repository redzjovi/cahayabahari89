# shadcn-admin style revision (admin)

**Date:** 2026-12-13
**Supersedes:** the visual direction in `2026-12-13-shadcn-admin-design.md` (shell/kit/page styling), for admin only.

## Why

The user asked the admin to look like [satnaing/shadcn-admin](https://github.com/satnaing/shadcn-admin) — all of it: left menu, menu, page and filter — and to include the ⌘K command palette. This overrides the earlier “wear Cahaya Bahari” decision and the collapsible group labels for admin.

## What changed

- **Theme:** new `[data-theme="admin"]` using satnaing's neutral oklch palette (white surface, blue-black ink/primary, neutral muted/border, `0.625rem` radius) and the system font stack. The five storefront brand themes are untouched; admin pins `admin` and restores the saved storefront theme on exit.
- **Left menu:** plain group labels (`Store`, `Content`, `Inquiries`, `System`) with always-visible icon items, matching shadcn-admin's `General` / `Pages` groups. The brand header is a TeamSwitcher-style dropdown (black logo tile, name + subtitle, chevron). Active item is neutral `bg-sidebar-accent`.
- **Header:** `h-16`, outline sidebar trigger, `h-6` separator, breadcrumb, search button (`⌘K`) and language toggle.
- **Command palette:** `AdminCommandPalette` with every nav item grouped by section, plus Profile and Back to site; opens from the header or Ctrl/Cmd+K.
- **Page:** `mx-auto max-w-7xl px-4 py-6`; title `text-2xl font-bold tracking-tight`.
- **Filter/table:** toolbar above a `rounded-md border` table — search input, SKU input, faceted Category/Status dropdowns (`PlusCircle`, active badge), Reset, and a Columns visibility menu. Table scrolls horizontally inside its border on phones; the previous card list, filter card and bottom-sheet filter are removed. Pagination follows shadcn-admin (rows-per-page, numbered pages, first/last).
- **Review fixes folded in:** products nav/list gate on `products.read` with writes on `products.write`; new-product form no longer leaks to non-writers; URL is the source of truth with pushState/back-forward sync; failed DELETE shows the product name and error inside the dialog; “All statuses” sends `status=all`; form labels wrap their controls; create without a category omits the key; create/edit invalidates the products queries; admin path check uses a path segment; nested `<main>` removed; storefront theme initialises on load and restores after admin.

## Files of note

- `apps/web/src/app.css`, `src/app.html`, `src/lib/theme.svelte.ts`
- `src/lib/components/admin/{AdminSidebar,AdminUserMenu,AdminCommandPalette,AdminFacetedFilter,AdminPagination,AdminConfirmDialog,AdminFormField}.svelte`
- `src/routes/admin/+layout.svelte`, `src/routes/admin/products/{+page.svelte,new/+page.svelte,[slug]/edit/+page.svelte}`
- `src/lib/components/ui/{command,dialog,kbd,input-group}/` (added; generated components adapted to `bg-band`)

## Follow-up (same day)

- Category filter is multi-select (`cat=slug1,slug2`; the public product endpoint accepts a comma-separated list and resolves active categories).
- Price column header is “Price” / “Harga” (no `Rp`); form labels keep “Price (Rp)”.
- Updated column renders `YYYY-MM-DD HH:mm`.
- Admin borders now use `--line` (`[data-theme="admin"] *`), matching shadcn-admin’s `* { border-color: var(--border) }`; table borders were previously `currentColor`.
- Bulk delete: checkbox column (write users only), select-all-current-page with indeterminate state, “N selected” bar, confirmation dialog, sequential deletes, partial-failure retry.
- Products list is full width (`px-4 py-6 lg:px-8`), no `max-w-7xl`.

## All-pages rollout

Every admin list page now uses the same shadcn-admin pattern: `AdminTableToolbar`
(search inputs, faceted filters, Reset + X), the bordered table, the numbered
pagination, and the fixed bottom-center `AdminBulkActions` bar. Forms use the
stacked `Field` / `AdminFormCard` treatment and neutral cards. The legacy
`AdminFilters` component and the single-select/multi-select dropdown variants
were removed.

Bulk actions by page:

- Products, categories, permissions, roles, menus — Delete selected (sequential
  single deletes; partial failures stay selected and are listed).
- Users — Suspend / Reactivate selected (PATCH status).
- Reviews — Approve / Hide / Delete selected through `/api/admin/reviews/bulk`.
- Leads — Export selected to CSV (no delete endpoint).
- Featured and Content have no row tables, so no bulk bar.

The faceted filter is a Popover + Command: selected labels as badges on desktop,
a count on phones, a searchable option list, and a **Clear filters** item. Menus
keep drag reorder alongside the checkbox column.

## Table/form refinements

- Numeric and price columns are right-aligned (products price, category product
  counts, role user counts, review ratings).
- Single-select filters (products/categories/users status, menus location,
  reviews visibility) render a plain option list with Clear filters — no search
  input and no checkbox squares. Multi-select filters keep the searchable
  Command list.
- Every list page has the View/Columns dropdown with per-page column visibility
  (`AdminViewOptions`); table colspans follow the visible columns.
- Users new/edit role checkboxes and roles new/edit permission checkboxes are a
  single vertical list.
- New/edit forms are left-aligned (no `mx-auto`) and the old 196px footer indent
  is gone.
- The shadcn `Breadcrumb` component remains in the shell header; the custom
  “← list” back links were removed from forms so there is one breadcrumb.

## More filters and form headers

- Menus: added a Visibility filter (`all | visible | hidden`) beside Location.
- Products: the Updated column is hidden by default in the View menu.
- Every new/edit page now uses `AdminPageHeader` with the parent list title as
  `h1` (same 24px/700 styles as the list) and the action as the description
  (“New category”, “Edit: slug”). Reviews bulk and lead detail follow the same
  rule.
- Leads: added Company and Message text filters and a Created date-range picker;
  API supports `company`, `message`, `from`, `to`.
- Users: added a multi-select Role filter and a Created date-range picker; API
  supports comma-separated `role` slugs plus `from`, `to`.
- Roles: added Slug/Name filters, a multi-select Permissions filter
  (`?permissions=a,b`), and server sorting on Slug, Name, Users and
  Permissions. The Permissions column shows four chips plus `+N`; `+N` expands
  the row and Collapse shrinks it.
- Multi-value query params are plural: `roles` (users), `sources` and `ratings`
  (reviews), `permissions` (roles), and `cats` (admin products). The public
  `/api/products?cat=` single-category filter is unchanged for the storefront.

## Verification

- `pnpm --filter web check` → 0 errors, 0 warnings; `pnpm --filter web build` → success.
- Browser: 1440 and 390 screenshots of the shell, table, toolbar, mobile nav sheet, command palette; Ctrl+K opens the palette and filters/selects; viewer sees the list with no New/actions; failed DELETE keeps the dialog open with a readable error; create-without-category succeeds; `status=all` shows drafts; back/forward restores filter/sort state; theme pins to `admin` and restores the storefront theme.

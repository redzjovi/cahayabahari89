# Branded shadcn Admin — Foundation + Products Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the branded shadcn-svelte admin shell and page kit, then migrate Admin → Products (list, new, edit) onto it without changing behaviour.

**Architecture:** One admin shell (`Sidebar.Provider` + inset sidebar + slim header) replaces the hand-rolled chrome. A small kit (`AdminPageHeader`, `AdminFilterBar`, `AdminTableCard`, `AdminRecordList`, `AdminPagination`, `AdminFormCard`, dialogs, toasts) gives every page the same structure. Products is the first page migrated so the kit is proven before the remaining pages follow in a second plan.

**Tech Stack:** SvelteKit 2, Svelte 5 runes, Tailwind 4, shadcn-svelte (style `nova`, bits-ui), TanStack Query, Cloudflare adapter.

**Spec:** `docs/superpowers/specs/2026-12-13-shadcn-admin-design.md`

## Global Constraints

- **Admin only.** Storefront pages and rendered output must stay identical. The only storefront-adjacent edits are `app.html` and the root/admin layout theme wiring.
- **Pin Aqua Fresh** (`#3b8587`) via `data-theme` on `<html>` while in `/admin`; restore the visitor's saved storefront theme on exit; never rewrite `localStorage`.
- **Do not repoint `--accent` (coral) or `--muted` (text grey).** Adapt generated shadcn components to site tokens: `bg-muted` → `bg-band`, `bg-accent` hover → `bg-band`/`bg-accent-soft`.
- **Keep server-driven behaviour:** URL-driven filters with the 1 s text debounce, server sort, `page`/`limit`, TanStack Query keys/prefetch, RBAC gates, EN/ID strings via `$lib/locale.svelte.ts`.
- **No test framework.** Each task verifies with `pnpm --filter web check` (0 errors) and `pnpm --filter web build` (success), plus the named browser assertions. Treat the browser assertion as the failing test: check it before the change where possible.
- **Locale links** always go through `localize()` / `page.url.pathname` handling already in the admin.
- **Components:** use shadcn-svelte parts from `$lib/components/ui`; admin-only composites live in `$lib/components/admin`. Icon imports use `@lucide/svelte/icons/<name>`.
- **Commit per task** with the message given in the task.

## Review Focus

1. A visitor with `soft-coastal` saved visits `/admin` then returns to the storefront — admin stays branded, portaled Sheet/menu/dialog/toast are branded, and the storefront theme returns without a reload flash. (Task 2, Task 12)
2. A deep link with `?name=&status=&page=&limit=&sort=` loads the right rows, and browser back/forward after filtering and paging restores the same view. (Task 9)
3. A `viewer` opens `/admin/products` — nav shows the item but the page must not crash or expose write actions; a direct product URL without `products.write` shows no-access. (Task 9, Task 12)
4. At 360 px nothing scrolls sideways; the sidebar opens as a sheet, filters open as a bottom sheet, and form actions remain reachable. (Task 10, Task 12)
5. A slow API or a failed DELETE shows a loading state and a readable error, keeps the current filters/rows, and does not close the dialog on failure. (Task 9, Task 10, Task 11)

---

### Task 1: Install shadcn components and admin tokens

**Files:**
- Modify: `apps/web/package.json` (CLI adds `svelte-sonner` and any primitives)
- Create: `apps/web/src/lib/components/ui/{sidebar,breadcrumb,card,table,sheet,dropdown-menu,select,label,textarea,alert-dialog,sonner,avatar,tooltip,skeleton,scroll-area,collapsible}/…`
- Modify: `apps/web/src/app.css`

**Interfaces:**
- Produces: imports used by every later task, e.g. `$lib/components/ui/sidebar`, `$lib/components/ui/card`, `$lib/components/ui/table`, `$lib/components/ui/sonner`.
- Produces: CSS variables `--admin-bg`, `--sidebar-*`, `--radius`; Tailwind colors `bg-sidebar`, `bg-admin`, `text-sidebar-foreground`, `border-sidebar-border`.

- [ ] **Step 1: Run the shadcn-svelte CLI from `apps/web`**

```bash
cd apps/web
pnpm dlx shadcn-svelte@latest add sidebar breadcrumb card table sheet dropdown-menu select label textarea alert-dialog sonner avatar tooltip skeleton scroll-area collapsible
```

Accept defaults; do not overwrite existing components. Expected: new folders under `src/lib/components/ui/`, and `svelte-sonner` added to `apps/web/package.json`.

- [ ] **Step 2: Add the admin token layer to `app.css`**

Inside the `@theme inline` block add:

```css
--color-sidebar: var(--sidebar);
--color-sidebar-foreground: var(--sidebar-foreground);
--color-sidebar-primary: var(--sidebar-primary);
--color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
--color-sidebar-accent: var(--sidebar-accent);
--color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
--color-sidebar-border: var(--sidebar-border);
--color-sidebar-ring: var(--sidebar-ring);
--color-admin: var(--admin-bg);
```

After the theme blocks add:

```css
/* Admin-only surfaces. Admin pins aqua-fresh on <html>. */
[data-theme="aqua-fresh"] {
	--admin-bg: #f4f9f8;
	--sidebar: #f7fbfa;
	--sidebar-foreground: var(--ink);
	--sidebar-primary: var(--brand);
	--sidebar-primary-foreground: var(--brand-ink);
	--sidebar-accent: var(--band);
	--sidebar-accent-foreground: var(--ink);
	--sidebar-border: var(--line);
	--sidebar-ring: var(--brand);
	--radius: 0.75rem;
}
```

- [ ] **Step 3: Adapt generated components to site tokens**

In the generated files replace surface hover/neutral uses: `bg-muted` and `bg-muted/50` → `bg-band` / `bg-band/60`; `bg-accent` used as a hover/focus surface → `bg-band`; keep `bg-sidebar*`, `bg-popover`, `bg-card`, `bg-background`, and `text-muted-foreground`. Do not touch `--color-accent` or `--color-muted` in `app.css`.

- [ ] **Step 4: Typecheck and build**

Run: `pnpm --filter web check` → expected 0 errors.
Run: `pnpm --filter web build` → expected success.

- [ ] **Step 5: Browser check**

Load `/en` and `/en/products`: storefront unchanged. Load `/en/admin/products` (old shell still): still renders.

- [ ] **Step 6: Commit**

```bash
git add apps/web/package.json pnpm-lock.yaml apps/web/src/app.css apps/web/src/lib/components/ui
git commit -m "feat(admin): add shadcn components and admin tokens"
```

---

### Task 2: Pin the admin theme

**Files:**
- Modify: `apps/web/src/app.html:13-30`
- Modify: `apps/web/src/routes/admin/+layout.svelte` (`onMount`/`onDestroy`)
- Uses: `src/lib/theme.svelte.ts` (`theme.init()`)

**Interfaces:**
- Produces: while `/admin` is mounted, `document.documentElement.dataset.theme === 'aqua-fresh'`; on exit, the stored storefront theme is restored.

- [ ] **Step 1: Branch the pre-paint script**

Replace the theme part of the `app.html` script with:

```js
var isAdmin = location.pathname.indexOf('/admin') !== -1;
if (isAdmin) {
	document.documentElement.dataset.theme = 'aqua-fresh';
} else {
	var t = localStorage.getItem('cb89-theme');
	if (t === 'fresh-ocean' || t === 'salmon-premium' || t === 'aqua-fresh' || t === 'arctic-fresh' || t === 'soft-coastal') {
		document.documentElement.dataset.theme = t;
	}
}
```

- [ ] **Step 2: Pin and restore in the admin layout**

Import `theme` from `$lib/theme.svelte` and `onDestroy` from `svelte`. In the existing `onMount` callback, before the auth work, set `document.documentElement.dataset.theme = 'aqua-fresh'`. Add:

```ts
onDestroy(() => {
	if (browser) theme.init();
});
```

`theme.init()` re-applies the stored theme, or leaves the aqua default when none is stored.

- [ ] **Step 3: Verify the failure mode first**

In the browser, set `localStorage.setItem('cb89-theme','soft-coastal')`, open `/en` (warm theme), then navigate to `/en/admin/products` and back. Expected after the change: admin is Aqua Fresh and the storefront returns to soft-coastal. Before the change: admin follows soft-coastal.

- [ ] **Step 4: Typecheck and build**

Run: `pnpm --filter web check && pnpm --filter web build`.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/app.html apps/web/src/routes/admin/+layout.svelte
git commit -m "feat(admin): pin admin to the brand theme"
```

---

### Task 3: Admin shell

**Files:**
- Create: `apps/web/src/lib/components/admin/nav.ts`
- Create: `apps/web/src/lib/components/admin/AdminSidebar.svelte`
- Create: `apps/web/src/lib/components/admin/AdminUserMenu.svelte`
- Create: `apps/web/src/lib/components/admin/AdminBreadcrumbs.svelte`
- Modify: `apps/web/src/routes/admin/+layout.svelte:133-234`

**Interfaces:**
- Produces in `nav.ts`:
  - `type AdminNavItem = { href: string; label: () => string }`
  - `type AdminNavGroup = { key: 'store' | 'content' | 'leads' | 'system'; title: () => string; icon: Component; items: AdminNavItem[] }`
  - `adminNavGroups(): AdminNavGroup[]` — same four groups, same `adminSession.can(...)` filters as today.
  - `activeAdminHref(pathname: string, locale: Locale): string`
  - `adminBreadcrumb(pathname: string, locale: Locale): { group: string; item: string; leaf: string } | null` — `leaf` is `t().admin.newItem` for `/new`, `t().admin.editItem` for `/edit`, otherwise `''`.
- Produces: `AdminSidebar`, `AdminUserMenu`, `AdminBreadcrumbs` with no props (they read stores/routes).

- [ ] **Step 1: Extract the nav model**

Move the current `groups` / `flatItems` / `activeInternal` logic from the layout into `nav.ts`. Keep hrefs and role checks exactly as they are: products, featured, categories, reviews; menus, content; leads; users, roles, permissions. Group icons: `Package`, `FileText`, `Inbox`, `Settings` from `@lucide/svelte/icons/*`.

- [ ] **Step 2: Build `AdminSidebar.svelte`**

Use `Sidebar.Header` (fish mark + "Cahaya Bahari" + "Admin", linking to `localize('/admin/products', locale.current)`), `Sidebar.Content` with one `Collapsible.Root` + `Sidebar.Group` per group, and `Sidebar.Footer` with `<AdminUserMenu />`. Collapsed-group state lives in `localStorage` key `cb89-admin-groups` as `Record<string, boolean>` (true = collapsed), mirroring today. The active group auto-opens on route change. Items use `Sidebar.MenuButton isActive={...}` with the `child` snippet rendering a localised `<a>`.

- [ ] **Step 3: Build `AdminUserMenu.svelte`**

`Sidebar.MenuButton` as the `DropdownMenu.Trigger` child, with an `Avatar` (initials from the email) and truncated email. Items: Profile (`/admin/profile`), Back to site (`localize('/', locale.current)`), separator, Sign out (`adminSession.logout()`). Use existing `t().admin.profileTitle`, `backToSite`, `logout`.

- [ ] **Step 4: Build `AdminBreadcrumbs.svelte`**

`Breadcrumb.Root/List` with: an "Admin" link to `/admin/products`, the group label (hidden below `md`), the item label linking to its list route, and `leaf` when present as `Breadcrumb.Page`. Read `page.url.pathname` and `locale.current`.

- [ ] **Step 5: Replace the authed layout chrome**

In the authed branch render:

```svelte
<Sidebar.Provider style="--sidebar-width: 17rem; --header-height: 3.5rem">
	<AdminSidebar />
	<Sidebar.Inset>
		<header class="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background/95 px-4 backdrop-blur">
			<Sidebar.Trigger class="-ms-1" />
			<Separator orientation="vertical" class="me-1 h-4" />
			<AdminBreadcrumbs />
			<div class="ms-auto"><LangToggle /></div>
		</header>
		<main class="min-w-0 flex-1 bg-admin">
			<QueryClientProvider client={queryClient}>
				{@render children()}
			</QueryClientProvider>
		</main>
	</Sidebar.Inset>
</Sidebar.Provider>
<Toaster position="top-right" richColors />
```

Delete the old sidebar, mobile top row, backdrop and drawer markup. Keep the login branch, `!checked` and `!authed` branches, the auth `onMount` logic and `QueryClientProvider`.

- [ ] **Step 6: Verify desktop and phone**

At 1440: sidebar inset, collapse to icons, groups open/close and persist, active item, breadcrumb, language, logout. At 390: trigger opens the sheet, links close it, no horizontal scroll.

- [ ] **Step 7: Typecheck, build, commit**

Run: `pnpm --filter web check && pnpm --filter web build`.

```bash
git add apps/web/src/lib/components/admin apps/web/src/routes/admin/+layout.svelte
git commit -m "feat(admin): replace admin chrome with shadcn shell"
```

---

### Task 4: Login on the shadcn card

**Files:**
- Modify: `apps/web/src/routes/admin/login/+page.svelte:46-92`

**Interfaces:**
- Consumes: `Card`, `Input`, `Label`, `Button` from Task 1.
- Produces: unchanged login behaviour and redirects.

- [ ] **Step 1: Rebuild the login markup**

Center a `Card.Root class="w-full max-w-sm"` in a `min-h-svh bg-admin p-6` wrapper. `Card.Header` carries the fish mark, `t().admin.loginTitle`, `t().admin.loginSub`. `Card.Content` holds the form: `Label` + `Input type="email"`, password `Input` with the existing show/hide toggle, inline error block, and a full-width `Button type="submit"` with the busy label. Keep every handler, binding and redirect from the current file.

- [ ] **Step 2: Verify**

Desktop and 390 px: card centered, password toggle works, wrong credentials show `badCredentials`, valid login lands on `/admin/users` (or the existing redirect).

- [ ] **Step 3: Typecheck, build, commit**

Run: `pnpm --filter web check && pnpm --filter web build`.

```bash
git add apps/web/src/routes/admin/login/+page.svelte
git commit -m "feat(admin): rebuild login with shadcn card"
```

---

### Task 5: Kit — page header, empty state, status badge, pagination

**Files:**
- Create: `apps/web/src/lib/components/admin/AdminPageHeader.svelte`
- Create: `apps/web/src/lib/components/admin/AdminEmptyState.svelte`
- Create: `apps/web/src/lib/components/admin/AdminStatusBadge.svelte`
- Create: `apps/web/src/lib/components/admin/AdminPagination.svelte`

**Interfaces:**
- `AdminPageHeader`: `{ title: string; description?: string; children?: Snippet }` (`children` = actions).
- `AdminEmptyState`: `{ icon?: Snippet; title: string; description?: string; children?: Snippet }`.
- `AdminStatusBadge`: `{ status: 'active' | 'draft'; label: string }`.
- `AdminPagination`: `{ total: number; page: number; pageCount: number; pageSize: number; onPage: (page: number) => void; onPageSize: (size: number) => void }`. Uses `PAGE_SIZES` from `$lib/admin-pagination`; compact prev/next on phone.

- [ ] **Step 1: Implement the four components**

`AdminPageHeader`: title `text-2xl font-semibold tracking-tight`, muted description, actions right-aligned, stacks below `sm`.
`AdminEmptyState`: dashed `rounded-xl border` block, centered icon/title/description/action.
`AdminStatusBadge`: `Badge` with `bg-emerald-500/10 text-emerald-700` for active, `bg-destructive/10 text-destructive` for draft.
`AdminPagination`: `(page - 1) * pageSize + 1`–`Math.min(page * pageSize, total)` of `total`; page-size `Select`; `Button` prev/next with `t().admin.prev` / `t().admin.next` / `t().admin.page` / `t().admin.of` / `t().admin.perPage`.

- [ ] **Step 2: Typecheck and build**

Run: `pnpm --filter web check && pnpm --filter web build`. All four files are checked even before use.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/lib/components/admin/AdminPageHeader.svelte apps/web/src/lib/components/admin/AdminEmptyState.svelte apps/web/src/lib/components/admin/AdminStatusBadge.svelte apps/web/src/lib/components/admin/AdminPagination.svelte
git commit -m "feat(admin): add page header, empty state, status and pagination kit"
```

---

### Task 6: Kit — filter bar with mobile sheet

**Files:**
- Create: `apps/web/src/lib/components/admin/AdminFilterBar.svelte`

**Interfaces:**
- `{ activeCount?: number; onReset: () => void; onApply?: () => void; children: Snippet }`.
- Desktop (`lg+`): `Card` with a header row (`t().katalog.filters`, active count, `t().admin.resetFilters`) and a 4-column field grid.
- Phone: `Button variant="outline"` labelled `Filters (n)` opens a `Sheet side="bottom"` with the same fields, `Reset` and `Apply`. `onApply` flushes pending text debounce then closes.

- [ ] **Step 1: Implement responsive mounting**

Use `matchMedia('(min-width: 1024px)')` in `onMount` with a cleanup listener; render `children` in exactly one branch so bindings are not duplicated. Sheet content: `max-h-[85svh] overflow-y-auto`, fields stacked, footer buttons full-width.

- [ ] **Step 2: Typecheck and build**

Run: `pnpm --filter web check && pnpm --filter web build`.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/lib/components/admin/AdminFilterBar.svelte
git commit -m "feat(admin): add responsive filter bar kit"
```

---

### Task 7: Kit — table card, record list, confirm dialog, toaster

**Files:**
- Create: `apps/web/src/lib/components/admin/AdminTableCard.svelte`
- Create: `apps/web/src/lib/components/admin/AdminRecordList.svelte`
- Create: `apps/web/src/lib/components/admin/AdminConfirmDialog.svelte`
- Modify: `apps/web/src/routes/admin/+layout.svelte` (Toaster)

**Interfaces:**
- `AdminTableCard`: `{ toolbar?: Snippet; footer?: Snippet; children: Snippet }`; `Card` + optional toolbar row + `overflow-x-auto` body.
- `AdminRecordList`: `<script lang="ts" generics="T extends { id: number }">`; props `{ items: T[]; children: Snippet<[T]> }`; `md:hidden` grid of cards.
- `AdminConfirmDialog`: `{ open: boolean; title: string; description?: string; confirmLabel: string; cancelLabel: string; busy?: boolean; onConfirm: () => void; onOpenChange: (open: boolean) => void }`; `AlertDialog` with destructive action; ignores close while busy.
- Toaster: `<Toaster position="top-right" richColors />` already added by Task 3; confirm it is present exactly once.

- [ ] **Step 1: Implement the components**

Table card: `Card.Root` with `Card.Content class="p-0"`; toolbar slot above. Record list renders `{@render children(item)}` per item. Confirm dialog uses `AlertDialog.Root {open} onOpenChange`, `AlertDialog.Content`, action button `variant="destructive"` busy label.

- [ ] **Step 2: Typecheck and build**

Run: `pnpm --filter web check && pnpm --filter web build`.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/lib/components/admin/AdminTableCard.svelte apps/web/src/lib/components/admin/AdminRecordList.svelte apps/web/src/lib/components/admin/AdminConfirmDialog.svelte apps/web/src/routes/admin/+layout.svelte
git commit -m "feat(admin): add table, record list and confirm kit"
```

---

### Task 8: Kit — form card and stacked fields

**Files:**
- Create: `apps/web/src/lib/components/admin/AdminFormCard.svelte`
- Create: `apps/web/src/lib/components/admin/AdminFormField.svelte`

**Interfaces:**
- `AdminFormField`: `{ label: string; required?: boolean; hint?: string; children: Snippet }`; stacked `Label` + hint + control, destructive asterisk.
- `AdminFormCard`: `{ children: Snippet; footer: Snippet }`; `Card` body with vertical sections and a footer that is `sticky bottom-0` on phone, right-aligned on `sm+`.

- [ ] **Step 1: Implement both components**

Use `Label`, `Input`-compatible children, `flex flex-col-reverse gap-2 border-t bg-card/95 p-4 backdrop-blur sm:flex-row sm:justify-end` for the footer (reverse puts the primary action on top on phones).

- [ ] **Step 2: Typecheck and build**

Run: `pnpm --filter web check && pnpm --filter web build`.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/lib/components/admin/AdminFormCard.svelte apps/web/src/lib/components/admin/AdminFormField.svelte
git commit -m "feat(admin): add form card kit"
```

---

### Task 9: Products list on the kit

**Files:**
- Modify: `apps/web/src/routes/admin/products/+page.svelte:283-442` (markup/imports only; keep the script logic)
- Uses: Tasks 5–8, `Table`, `DropdownMenu`, `Button`, `Input`, `Badge`, `AlertDialog`, `toast` from `svelte-sonner`

**Interfaces:**
- Consumes: `AdminPageHeader`, `AdminFilterBar`, `AdminTableCard`, `AdminRecordList`, `AdminPagination`, `AdminEmptyState`, `AdminStatusBadge`, `AdminConfirmDialog`.
- Produces: unchanged URL/query behaviour; `confirming: ProductRow | null` dialog state and `deleting = $state(false)` busy flag.

- [ ] **Step 1: Write the browser assertions first**

Run the dev server and confirm today's behaviour you must preserve: deep link `/en/admin/products?name=salmon&status=active&page=2&limit=10&sort=price_asc`; back/forward after a filter change; delete confirm; `viewer` sees no write actions. Record the exact URLs and outcomes.

- [ ] **Step 2: Replace the page header and filter block**

`AdminPageHeader` with `t().admin.productsTitle`, the new-product `Button` (link to `/admin/products/new`), `AdminFilterBar` with the four existing fields (native `<select>` for category/status, `Input` for name/SKU), `activeCount`, `onReset={resetFilters}`, `onApply={applyFilters}`.

- [ ] **Step 3: Replace the table**

`AdminTableCard` → `Table.Root` with sortable Name / Price / Status / Updated heads (keep `aria-sort`, `toggleSort`, `sortLabel`, `sortIndicator`). Row: image thumb button (existing `preview.open`), name link, SKU/category line, price `id-ID`, `AdminStatusBadge`, updated timestamp, and a `DropdownMenu` action (Edit → `goto`, Delete → opens `AdminConfirmDialog`). Empty state uses `AdminEmptyState`.

- [ ] **Step 4: Add the phone view**

`AdminRecordList items={items}` rendering a card per product: image, name, status, price, SKU/category/updated, `DropdownMenu` actions. Table is `hidden md:block`; list is `md:hidden`.

- [ ] **Step 5: Replace pagination and delete flow**

`AdminPagination` wired to `setPage` / `setPageSize`. `AdminConfirmDialog` uses `t().admin.confirmDeleteProduct`, `yesDelete`, `cancel`; set `deleting = true` during `remove`, pass `busy={deleting}`, close only on success. Use `toast.success(t().admin.saved)` on success; keep the inline error alert on failure.

- [ ] **Step 6: Verify the review-focus cases**

Deep link and back/forward; each filter, sort and page size; delete success and failure (offline/throttled); `viewer`/staff views; 360 px cards and filter sheet; EN/ID.

- [ ] **Step 7: Typecheck, build, commit**

Run: `pnpm --filter web check && pnpm --filter web build`.

```bash
git add apps/web/src/routes/admin/products/+page.svelte
git commit -m "feat(admin): migrate product list to shadcn kit"
```

---

### Task 10: Product create on the kit

**Files:**
- Modify: `apps/web/src/routes/admin/products/new/+page.svelte:132-187`

**Interfaces:**
- Consumes: `AdminFormCard`, `AdminFormField`, `Button`, `Input`, `Textarea`; keeps `AdminImageGrid`, `slugify`, all save/upload logic.

- [ ] **Step 1: Replace the page chrome**

Back link (ghost `Button` with `ArrowLeft`) + `AdminPageHeader title={t().admin.newProduct}`; form in `AdminFormCard`. Fields: images (`AdminImageGrid`, unchanged props), name, slug preview, category, description, price, SKU, status — each in `AdminFormField`, stacked. Footer: primary Create/Saving/Uploading `Button type="submit"` and Cancel link to `/admin/products`.

- [ ] **Step 2: Verify**

Create without images → toast + list; create with images → edit page; invalid name shows the existing error; 390 px footer visible; tab order sane.

- [ ] **Step 3: Typecheck, build, commit**

Run: `pnpm --filter web check && pnpm --filter web build`.

```bash
git add apps/web/src/routes/admin/products/new/+page.svelte
git commit -m "feat(admin): migrate product create to shadcn kit"
```

---

### Task 11: Product edit on the kit

**Files:**
- Modify: `apps/web/src/routes/admin/products/[slug]/edit/+page.svelte:222-277`

**Interfaces:**
- Same kit as Task 10; keeps `load()`, image delete/reorder, rename navigation.

- [ ] **Step 1: Replace the page chrome**

Back link + `AdminPageHeader title="{t().admin.editItem}: {slug}"`; loading and 404 states on `AdminEmptyState` (or a `Card` message); form in `AdminFormCard` with the same eight fields; footer Save/Cancel with the existing busy labels.

- [ ] **Step 2: Verify**

Edit fields save; rename follows the new URL; reorder images; delete an image; upload a staged image; cancel returns to the list; failure keeps staged files and shows the error.

- [ ] **Step 3: Typecheck, build, commit**

Run: `pnpm --filter web check && pnpm --filter web build`.

```bash
git add apps/web/src/routes/admin/products/\[slug\]/edit/+page.svelte
git commit -m "feat(admin): migrate product edit to shadcn kit"
```

---

### Task 12: Products-phase QA

**Files:**
- Modify only files with defects found.

- [ ] **Step 1: Run the full verification matrix**

`pnpm --filter web check` (0 errors) and `pnpm --filter web build` (success). In the browser at 1440 / 1024 / 768 / 390 / 360 px:
shell collapse/sheet, groups, breadcrumb, language, logout; product list filters/sort/pagination/deep-link/back-forward/delete; create and edit flows; EN and ID; staff and viewer; throttled API for loading/keep-previous/error; theme pin with `soft-coastal` saved and storefront restored; storefront home/products/detail spot-check; no console errors.

- [ ] **Step 2: Fix and re-run**

Fix every defect, re-run the matrix, and commit only the touched files:

```bash
git commit -am "fix(admin): products phase QA fixes"
```

- [ ] **Step 3: Report**

Write the results into the handoff: pass/fail per matrix row, screenshots if useful, and any follow-up for the remaining pages. Do not start the remaining page migrations in this plan.

---

## Phases after this plan (second plan)

The spec's rollout continues on the same kit, one group per plan/PR: **Store** (categories, featured, reviews list/new/edit/bulk), **Content** (menus, content), **Leads** (list, detail), **System** (users, roles, permissions), then delete `AdminFilters` and the old chrome. Do not start these until products has been reviewed on desktop and phone.

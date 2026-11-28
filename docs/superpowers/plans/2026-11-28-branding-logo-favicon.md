# Logo + Favicon in Admin Content Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let an admin replace the site's full logo lockup and favicon from Content → Home, with no deploy.

**Architecture:** Store two URLs as `page_sections` rows under a global `brand` page (`brand.logo_url`, `brand.favicon_url`). Reuse the existing content image upload/delete and page upsert endpoints. The root layout loads the URLs for the header and `<link rel="icon">`, falling back to today's fish + typed name and a bundled 512×512 PNG.

**Tech Stack:** SvelteKit 2 / Svelte 5, Tailwind 4, Hono 4, Drizzle + D1, Cloudflare R2.

**Spec:** `docs/superpowers/specs/2026-11-28-branding-logo-favicon-design.md`

> **Post-implementation change:** the cropped favicon is not committed. It lives
> in `~/Downloads/cahayabahari89-favicon.png`, and the bundled
> `src/lib/assets/favicon.svg` remains the default. Task 2 Step 1 and the
> `DEFAULT_FAVICON` line in Step 3 are superseded.

## Global Constraints

- No schema migration. Use `page_sections` with `page = 'brand'`, `locale = 'id'`, keys `brand.logo_url` and `brand.favicon_url`.
- Reuse existing endpoints: `POST`/`DELETE /api/admin/content/images`, `PUT /api/admin/pages/brand`, `GET /api/pages/brand`.
- Branding is global: it must render outside the Content screen's ID/EN toggle and save immediately on upload/remove.
- RBAC stays `content.manage`; no new permission.
- Uploads remain jpeg/png/webp/avif, max 5 MB. No SVG upload support.
- Public footer stays unchanged. Logo applies to the header only.
- Header image class: `h-8 w-auto md:h-10 mix-blend-multiply`; alt text is `Cahaya Bahari 89`.
- Run `pnpm --filter web check` and `pnpm --filter web build` before each commit.

## Review Focus

- **Logo URL that 404s** (R2 object deleted behind the row): header must fall back to the fish + typed name, not show a broken-image icon. Task 2 pins this with an `onerror` fallback.
- **No DB / missing `platform.env.DB`**: the layout's early return must still provide `brand`, or `data.brand` is undefined. Task 2 pins this.
- **ID/EN toggle**: switching language must not hide the branding card, change its values, or write a per-language logo. Task 3 pins this by keeping brand state outside `activeLocale`.
- **Remove then save**: clearing must write `imageUrl: null` so the row is emptied, not left stale. Task 3 pins this.
- **White content in the logo**: `mix-blend-mode: multiply` makes white areas transparent. A white wordmark would vanish; the admin hint must say transparent PNG/SVG is best. Task 3 pins the copy.

---

### Task 1: Allow the `brand` page in the content API

**Files:**
- Modify: `apps/web/src/lib/server/controllers/ContentController.ts` (`const PAGES`)
- Modify: `apps/web/src/lib/server/controllers/admin/ContentImageController.ts` (`const PAGES`)
- Modify: `apps/web/src/lib/server/requests/content.ts` (`contentPageSchema`)

**Interfaces:**
- Produces: `GET /api/pages/brand?locale=id|en`; `POST /api/admin/content/images` accepting `page=brand` and `key=logo_url|favicon_url`; `PUT /api/admin/pages/brand` accepting `{ locale: 'id', sections: [...] }`.

- [ ] **Step 1: Add `brand` to the allowed pages in all three places**

`ContentController.ts` and `ContentImageController.ts` both have:

```ts
const PAGES = ['home', 'about', 'contact', 'site'] as const;
```

Change both to:

```ts
const PAGES = ['home', 'about', 'contact', 'site', 'brand'] as const;
```

`requests/content.ts` has:

```ts
export const contentPageSchema = z.enum(['home', 'about', 'contact', 'site']);
```

Change to:

```ts
export const contentPageSchema = z.enum(['home', 'about', 'contact', 'site', 'brand']);
```

- [ ] **Step 2: Typecheck**

Run: `pnpm --filter web check`
Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/lib/server/controllers/ContentController.ts \
  apps/web/src/lib/server/controllers/admin/ContentImageController.ts \
  apps/web/src/lib/server/requests/content.ts
git commit -m "feat(content): allow global brand page for logo and favicon"
```

---

### Task 2: Default favicon asset + public header/favicon

**Files:**
- Create: `apps/web/static/favicon.png`
- Modify: `apps/web/src/routes/+layout.server.ts`
- Modify: `apps/web/src/routes/+layout.svelte`

**Interfaces:**
- Consumes: `GET /api/pages/brand`-shaped data via `loadSections(d1, 'brand', 'id')` from Task 1.
- Produces: layout data `brand: { logoUrl: string; faviconUrl: string }` (empty strings mean fallback).

- [ ] **Step 1: Generate the default favicon from the supplied logo**

Source: `/home/zorin/Downloads/WhatsApp Image 2026-11-28 at 11.58.38.jpeg` (626×575). The fish occupies `354x370+139+62`; the wordmark starts below it.

```bash
convert "/home/zorin/Downloads/WhatsApp Image 2026-11-28 at 11.58.38.jpeg" \
  -crop 354x370+139+62 +repage \
  -fuzz 14% -transparent white \
  -background none -gravity center -extent 370x370 \
  -resize 512x512 \
  apps/web/static/favicon.png
```

Verify: `identify apps/web/static/favicon.png` prints `512x512` and the fish has a transparent background.

- [ ] **Step 2: Load brand URLs in the root layout**

In `+layout.server.ts`, include a `brand` load in the existing `Promise.all`:

```ts
const [header, social, sections, contact, brandSections] = await Promise.all([
  loadMenus(d1, 'header', locale),
  loadMenus(d1, 'social', locale),
  loadSections(d1, 'site', locale),
  loadSections(d1, 'contact', locale),
  loadSections(d1, 'brand', 'id')
]);
const brand = {
  logoUrl: brandSections['brand.logo_url']?.imageUrl?.trim() || '',
  faviconUrl: brandSections['brand.favicon_url']?.imageUrl?.trim() || ''
};
return { locale, menus: { header, social }, sections, waNumber, brand };
```

Update the no-DB early return so `brand` is always present:

```ts
return {
  locale,
  menus: { header: [], social: [] },
  sections: {},
  waNumber: WA_FALLBACK,
  brand: { logoUrl: '', faviconUrl: '' }
};
```

- [ ] **Step 3: Use the URLs in `+layout.svelte`**

Remove `import favicon from '$lib/assets/favicon.svg';`. Add a constant and derived values:

```ts
const DEFAULT_FAVICON = '/favicon.png';
const brandLogo = $derived((data.brand?.logoUrl ?? '').trim());
const faviconHref = $derived((data.brand?.faviconUrl ?? '').trim() || DEFAULT_FAVICON);
let logoFailed = $state(false);
$effect(() => {
  brandLogo;
  logoFailed = false;
});
```

Replace the head link:

```svelte
<link rel="icon" href={faviconHref} />
```

In the header brand anchor, replace the unconditional `FishMark` + text with:

```svelte
{#if brandLogo && !logoFailed}
  <img
    src={brandLogo}
    alt="Cahaya Bahari 89"
    class="h-8 w-auto md:h-10 mix-blend-multiply"
    onerror={() => (logoFailed = true)}
  />
{:else}
  <FishMark cls="h-5 w-5 text-accent-strong md:h-7 md:w-7" />
  Cahaya Bahari 89
{/if}
```

Leave the footer markup untouched.

- [ ] **Step 4: Typecheck and build**

Run: `pnpm --filter web check`
Expected: 0 errors.

Run: `pnpm --filter web build`
Expected: build completes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/static/favicon.png apps/web/src/routes/+layout.server.ts apps/web/src/routes/+layout.svelte
git commit -m "feat(brand): render uploaded logo and favicon with fallbacks"
```

---

### Task 3: Branding card on Content → Home

**Files:**
- Modify: `apps/web/src/lib/locale.svelte.ts` (EN and ID `admin` dictionaries)
- Modify: `apps/web/src/routes/admin/content/+page.svelte`

**Interfaces:**
- Consumes: Task 1 endpoints; Task 2 layout is independent.
- Produces: `brand: { logoUrl: string; faviconUrl: string }` state inside the Content page; `uploadBrand(kind, files)` and `removeBrand(kind)`.

- [ ] **Step 1: Add admin copy (EN and ID)**

Add these keys to the `admin` object in both dictionaries (EN values shown; ID in parentheses):

```ts
brandingTitle: 'Branding',            // 'Branding'
brandingNote: 'Logo and favicon apply to both languages and save immediately.', // 'Logo dan favicon berlaku untuk kedua bahasa dan langsung tersimpan.'
logoLabel: 'Logo',                    // 'Logo'
faviconLabel: 'Favicon',              // 'Favicon'
logoHint: 'Full lockup. Transparent PNG/SVG is best; a white background is blended away.', // 'Logo utuh. PNG/SVG transparan paling baik; latar putih otomatis menyatu.'
faviconHint: 'Square PNG, 512×512 recommended.', // 'PNG persegi, disarankan 512×512.'
```

- [ ] **Step 2: Add brand state and load it with the page**

In the Content page script, add:

```ts
let brand = $state<{ logoUrl: string; faviconUrl: string }>({ logoUrl: '', faviconUrl: '' });
let brandBusy = $state<'logo' | 'favicon' | null>(null);
```

In `load()`, fetch brand sections alongside the two locale fetches:

```ts
const [idRes, enRes, brandRes] = await Promise.all([
  adminSession.api(`/api/pages/${activePage}?locale=id`),
  adminSession.api(`/api/pages/${activePage}?locale=en`),
  adminSession.api('/api/pages/brand?locale=id')
]);
```

After parsing `idSecs` / `enSecs`, parse `brandRes` into the state:

```ts
const brandSecs = ((await brandRes.json()) as { data: { sections: Sec[] } }).data.sections;
const byKey = new Map(brandSecs.map((s) => [s.key, s]));
brand = {
  logoUrl: byKey.get('brand.logo_url')?.imageUrl ?? '',
  faviconUrl: byKey.get('brand.favicon_url')?.imageUrl ?? ''
};
```

Keep brand state independent of `activeLocale` and `activePage` changes.

- [ ] **Step 3: Persist brand changes immediately**

Add one helper that writes both keys (so removing one never drops the other):

```ts
async function persistBrand(next: { logoUrl: string; faviconUrl: string }) {
  const res = await adminSession.api('/api/admin/pages/brand', {
    method: 'PUT',
    body: JSON.stringify({
      locale: 'id',
      sections: [
        { key: 'brand.logo_url', heading: null, body: null, imageUrl: next.logoUrl || null, sort: 0 },
        { key: 'brand.favicon_url', heading: null, body: null, imageUrl: next.faviconUrl || null, sort: 1 }
      ]
    })
  });
  if (!res.ok) throw new Error('brand save failed');
  brand = next;
}
```

- [ ] **Step 4: Add upload and remove handlers**

Signatures:

```ts
async function uploadBrand(kind: 'logo' | 'favicon', files: FileList | null): Promise<void>
async function removeBrand(kind: 'logo' | 'favicon'): Promise<void>
```

Behavior:

- `uploadBrand` ignores an empty selection or a busy slot; sets `brandBusy = kind`; posts `FormData` (`page=brand`, `key=kind === 'logo' ? 'logo_url' : 'favicon_url'`, `file`) to `/api/admin/content/images` with `authorization: adminSession.authHeader()` (same shape as the existing `uploadImage`). On success, call `persistBrand` with the returned URL merged into the current state, set `notice = t().admin.saved`, and clear `brandBusy` in `finally`.
- `removeBrand` deletes the R2 object through the existing `r2KeyFromUrl` + `DELETE /api/admin/content/images?key=...` (best effort), then calls `persistBrand` with that key set to `''`, sets `notice`, and clears `brandBusy` in `finally`.
- Both use `error = t().admin.uploadFailed` on failure; they must not touch `rows` or the main Save button.

- [ ] **Step 5: Render the card on the Home tab only**

Inside the `canView` branch, after the page/locale tab bar, add — guarded by `{#if activePage === 'home'}` — a card titled `t().admin.brandingTitle` with `t().admin.brandingNote`. It sits outside any `activeLocale` conditional.

Two labeled slots:

- **Logo:** preview `<img>` with `class="h-10 w-auto mix-blend-multiply"` on a `bg-bg` panel when `brand.logoUrl` is set; file input `accept="image/jpeg,image/png,image/webp,image/avif"` styled like the existing upload label; Remove button when set; hint `t().admin.logoHint`.
- **Favicon:** preview at 64×64 and 16×16 when `brand.faviconUrl` is set; same input/remove pattern; hint `t().admin.faviconHint`.

Disable both inputs/buttons while `brandBusy` is non-null.

- [ ] **Step 6: Typecheck**

Run: `pnpm --filter web check`
Expected: 0 errors.

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/lib/locale.svelte.ts apps/web/src/routes/admin/content/+page.svelte
git commit -m "feat(admin): add logo and favicon controls to content home"
```

---

### Task 4: End-to-end verification

**Files:** none expected; fix anything found and amend the owning task's commit.

- [ ] **Step 1: Full checks**

```bash
pnpm --filter web check
pnpm --filter web build
```

Expected: 0 errors, build succeeds.

- [ ] **Step 2: Exercise it locally**

Start `pnpm dev`, then:

1. Open `/id/admin/login` and sign in with the admin credentials from `apps/web/.dev.vars`.
2. Go to Content → Home. Confirm the Branding card is visible on ID and still visible after switching to EN.
3. Upload the supplied logo JPEG and `apps/web/static/favicon.png`.
4. Confirm the success notice appears without pressing the page's Save button.
5. Open the public site in a new tab: header shows the lockup (white background blended away) and the browser tab shows the fish favicon.
6. Reload the admin page; both previews are still populated.
7. Remove both; confirm the header returns to the fish + typed name and the tab returns to the bundled fish favicon.
8. Check a narrow viewport: the logo stays within the header and does not push the nav off-screen.

- [ ] **Step 3: Verify persistence at the API level**

With the dev server running and an admin token:

```bash
curl -s "localhost:5173/api/pages/brand?locale=id" -H "authorization: Bearer $TOKEN"
```

Expected: `sections` contains `brand.logo_url` and `brand.favicon_url` with the saved URLs (or null after removal).

- [ ] **Step 4: Commit any fixes and report**

```bash
git status --short
git add -A
git commit -m "fix(brand): address verification findings"
```

Only commit if Step 2 or 3 found something. Report the commands run and their results.

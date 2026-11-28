# Branding: editable logo + favicon

**Date:** 2026-11-28
**Status:** proposed

## Intent

Let an admin change the site logo and favicon without a code deploy. The logo is a
full lockup (fish mark + "CAHAYA BAHARI 89") that replaces the header's built-in
fish SVG plus typed name. The favicon replaces the bundled icon.

## Decisions made with the user

- One logo, global for both EN and ID.
- Uploaded file is the whole lockup, not just the fish symbol.
- Header shows the whole lockup. Today's white fish + typed name remain the
  fallback when no logo is uploaded.
- The supplied file has a white background; the header uses
  `mix-blend-mode: multiply` so the white disappears against the light page.
- Footer keeps today's white fish + typed name. A dark/light logo variant is a
  non-goal for now.
- Favicon is a separate upload. The cropped fish PNG is kept in `~/Downloads`
  for optional upload; no new icon file is committed — the bundled
  `src/lib/assets/favicon.svg` remains the default.
- Inputs live inside the existing **Admin → Content** screen, on the **Home**
  tab. No new admin page or nav item.
- RBAC: `content.manage`, same as the Content screen.

## Goals

- Logo and favicon upload/preview/remove on Content → Home.
- Public header and `<link rel="icon">` pick up saved values.
- Absent rows fall back to the current look with no deploy.

## Non-goals

- Dark-footer logo variant or per-theme logos.
- Per-language logos.
- In-browser cropping, background removal, or SVG sanitising.
- Auto-generating a favicon from the uploaded logo.
- Multiple favicon sizes / PWA manifest.

## Constraints

- `page_sections` already accepts arbitrary page/key values, so no schema
  migration is needed.
- Reuse the existing R2 upload path: jpeg/png/webp/avif, max 5 MB, served from
  `/api/images/...` when `IMAGES_URL` is unset.
- No image processing in the Worker runtime.
- Admin URLs go through the existing `reroute` ([EN/ID] `/admin/content` →
  `/admin/content`).
- The Content screen has an ID/EN toggle, but branding is global. The branding
  block must sit outside that toggle and say so.

## Approaches considered

**A. Branding block in the existing Content → Home tab (chosen).** Store the two
URLs under `page_sections` page `brand`; render a global block above the Home
rows. No new page or nav item, and it matches where the user expects to find it.

**B. Dedicated `settings` table.** Cleaner model for future site settings, but
needs a migration, a new controller, routes, and validation for two fields.
Storage can move there later without changing the UI.

**C. Dedicated Branding page.** Isolates global settings nicely, but adds a nav
item and a second place to look; the user asked for Content → Home.

A was chosen for the placement the user asked for. B remains the natural upgrade
path if site-wide settings grow.

## How it works

### Data

`page_sections` rows with `page = 'brand'`, `locale = 'id'`, `key` =
`brand.logo_url` or `brand.favicon_url`, value in `image_url`. No seed: missing
rows mean "use the fallback". Storing under a separate `brand` page keeps the
values out of the per-locale `home` rows.

### API

- Add `'brand'` to the allowed pages in `ContentController`,
  `ContentImageController`, and `contentPageSchema`.
- Reuse `POST /api/admin/content/images` with `page=brand` and
  `key=logo_url|favicon_url`; R2 key becomes `cms/brand/<key>/<uuid>.<ext>`.
- Reuse `DELETE /api/admin/content/images?key=...` on remove.
- Reuse `PUT /api/admin/pages/brand` to persist both URLs (`locale: 'id'`).
- Reuse `GET /api/pages/brand` to load current values.

### Server load

`src/routes/+layout.server.ts` also loads `loadSections(d1, 'brand', 'id')`
(global, locale-independent) and returns `brand: { logoUrl, faviconUrl }`.

### Public UI (`src/routes/+layout.svelte`)

- Favicon: `href = data.brand.faviconUrl || '/favicon.png'`.
- Header: when `logoUrl` is set, render `<img src={logoUrl} alt="Cahaya Bahari 89">`
  with `h-8 w-auto md:h-10` and `mix-blend-mode: multiply`, replacing
  `FishMark` + the typed name. Otherwise render today's markup unchanged.
- Footer: unchanged.

### Admin UI (`src/routes/admin/content/+page.svelte`)

- A "Branding" card appears above the Home rows when `activePage === 'home'`,
  outside the ID/EN toggle, with a note that it applies to both languages.
- Two slots: Logo and Favicon. Each has preview, upload, remove.
- Uploads go to the existing content image endpoint with `page=brand`.
- Branding saves **immediately** on upload/remove via one
  `PUT /api/admin/pages/brand` call carrying both URLs. The page's main Save
  button continues to handle text/image rows only, so the ID/EN toggle can't
  desync branding.
- Logo preview sits on the light panel with the same multiply blend as the
  header. Favicon preview shows a small square plus a 16×16 read.
- Copy hints: logo works best as a transparent PNG/SVG, white background is
  handled; favicon should be a square PNG (512×512 recommended).

### Default favicon

No icon file is committed. The bundled `src/lib/assets/favicon.svg` stays the
default. The cropped fish PNG (512×512, transparent) lives at
`~/Downloads/cahayabahari89-favicon.png` so an admin can upload it through
Content → Home if wanted.

## Verification

- `pnpm --filter web check` — 0 errors.
- `pnpm --filter web build` — succeeds.
- Manual: open `/admin/content` → Home, upload logo + favicon (they persist
  without pressing Save), reload the public site — header shows the lockup, tab
  shows the new icon. Remove → both fall back. Switching ID/EN does not change
  or hide the branding card.

## Left to the builder

- Exact header image height on small screens and whether a max-width is needed.
- Crop padding around the fish so it reads at 16×16.
- Whether to delete the now-unused `favicon.svg`.

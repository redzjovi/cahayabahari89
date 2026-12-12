<script lang="ts">
	import { t, locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { adminSession } from '$lib/admin-session.svelte';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { PAGE_SIZES, readIntParam, readStringParam, buildSearch, gotoSamePage } from '$lib/admin-pagination';
	import { preview } from '$lib/preview.svelte';
	import { createQuery, keepPreviousData, useQueryClient } from '@tanstack/svelte-query';
	import { fetchJson } from '$lib/queries/fetcher';
	import { qk } from '$lib/queries/keys';
	import AdminFilters from '$lib/components/AdminFilters.svelte';

	type ProductRow = {
		id: number; slug: string; sku: string | null; name: string; description: string | null;
		price: number; categoryId: number | null; status: string;
		image?: { id: number; url: string } | null;
		createdAt?: string | null; updatedAt?: string | null;
	};
	type CatRow = { id: number; slug: string; name: string };

	let errorMsg = $state('');
	let notice = $state('');
	let fName = $state('');
	let fSku = $state('');
	let fNameDebounced = $state('');
	let fSkuDebounced = $state('');
	let fCat = $state('');
	let fStatus = $state('all');
	let confirming: string | null = $state(null);
	let authed = $state(false);

	type SortKey = 'name' | 'updated' | 'price' | 'status';
	const SORT_API: Record<SortKey, { asc: string; desc: string; default: 'asc' | 'desc' }> = {
		name: { asc: 'name_asc', desc: 'name_desc', default: 'asc' },
		updated: { asc: 'updated_asc', desc: 'updated_desc', default: 'desc' },
		price: { asc: 'price_asc', desc: 'price_desc', default: 'asc' },
		status: { asc: 'status_asc', desc: 'status_desc', default: 'asc' }
	};
	const SORT_FROM_API: Record<string, { key: SortKey; dir: 'asc' | 'desc' }> = {};
	for (const [k, v] of Object.entries(SORT_API)) {
		SORT_FROM_API[v.asc] = { key: k as SortKey, dir: 'asc' };
		SORT_FROM_API[v.desc] = { key: k as SortKey, dir: 'desc' };
	}
	const DEFAULT_SORT: SortKey = 'updated';

	let sortKey = $state<SortKey>(DEFAULT_SORT);
	let sortDir = $state<'asc' | 'desc'>('desc');
	let currentPage = $state(1);
	let pageSize = $state<10 | 25 | 50 | 100>(10);

	const canView = $derived(adminSession.can('products.write'));

	function currentSortApi(): string {
		const m = SORT_API[sortKey];
		return sortDir === 'asc' ? m.asc : m.desc;
	}

	function currentSearchHref(): string {
		return buildSearch({
			page: currentPage,
			limit: pageSize,
			sort: currentSortApi(),
			name: fNameDebounced,
			sku: fSkuDebounced,
			cat: fCat,
			status: fStatus
		});
	}

	const queryClient = useQueryClient();

	const params = $derived({
		page: currentPage,
		limit: pageSize,
		sort: currentSortApi(),
		name: fNameDebounced,
		sku: fSkuDebounced,
		cat: fCat,
		status: fStatus
	});

	const productsQuery = createQuery(() => ({
		queryKey: qk.products(params),
		enabled: authed && canView,
		placeholderData: keepPreviousData,
		staleTime: 30_000,
		gcTime: 10 * 60_000,
		queryFn: async ({ signal }) => {
			const p = new URLSearchParams();
			p.set('page', String(params.page));
			p.set('limit', String(params.limit));
			p.set('sort', params.sort as string);
			if (params.name) p.set('name', params.name as string);
			if (params.sku) p.set('sku', params.sku as string);
			if (params.cat) p.set('cat', params.cat as string);
			if (params.status !== 'all') p.set('status', params.status as string);
			// products are public endpoint but reuse adminFetch for consistent auth header
			return fetchJson<{ data: ProductRow[]; meta: { total: number } }>(`/api/products?${p.toString()}`, { signal });
		}
	}));

	const catsQuery = createQuery(() => ({
		queryKey: qk.categoriesList(),
		enabled: authed && canView,
		staleTime: 5 * 60_000,
		gcTime: 15 * 60_000,
		queryFn: async ({ signal }) => fetchJson<{ data: CatRow[] }>(`/api/categories?page=1&limit=100`, { signal })
	}));

	const items = $derived(productsQuery.data?.data ?? []);
	const total = $derived(productsQuery.data?.meta.total ?? 0);
	const pageCount = $derived(Math.max(1, Math.ceil(total / pageSize)));
	const cats = $derived(catsQuery.data?.data ?? []);
	const loading = $derived(productsQuery.isPending);
	const isFetching = $derived(productsQuery.isFetching || catsQuery.isFetching);
	const queryError = $derived(productsQuery.error || catsQuery.error ? t().admin.loadFail : '');
	const displayError = $derived(errorMsg || queryError);
	const activeFilterCount = $derived((fName.trim() ? 1 : 0) + (fSku.trim() ? 1 : 0) + (fCat ? 1 : 0) + (fStatus !== 'all' ? 1 : 0));

	$effect(() => {
		if (!productsQuery.isPending && items.length === 0 && currentPage > 1 && total > 0) {
			currentPage = 1;
			void gotoSamePage(currentSearchHref());
		}
	});

	$effect(() => {
		if (currentPage < pageCount && authed && canView) {
			const next = { ...params, page: currentPage + 1 };
			queryClient.prefetchQuery({
				queryKey: qk.products(next),
				staleTime: 30_000,
				queryFn: async ({ signal }) => {
					const p = new URLSearchParams();
					p.set('page', String(next.page));
					p.set('limit', String(next.limit));
					p.set('sort', next.sort as string);
					if (next.name) p.set('name', next.name as string);
					if (next.sku) p.set('sku', next.sku as string);
					if (next.cat) p.set('cat', next.cat as string);
					if (next.status !== 'all') p.set('status', next.status as string);
					return fetchJson<{ data: ProductRow[]; meta: { total: number } }>(`/api/products?${p.toString()}`, { signal });
				}
			});
		}
	});

	onMount(async () => {
		adminSession.init();
		if (adminSession.user) authed = true;
		else authed = await adminSession.refresh();
		if (!authed) return;
		const nameParam = readStringParam('name');
		if (nameParam) fName = nameParam;
		const skuParam = readStringParam('sku');
		if (skuParam) fSku = skuParam;
		fNameDebounced = fName.trim();
		fSkuDebounced = fSku.trim();
		const catParam = readStringParam('cat');
		if (catParam) fCat = catParam;
		const statusParam = readStringParam('status', ['active', 'draft']);
		if (statusParam) fStatus = statusParam;
		const sortParam = readStringParam('sort');
		const mapped = sortParam ? SORT_FROM_API[sortParam] : null;
		if (mapped) {
			sortKey = mapped.key;
			sortDir = mapped.dir;
		}
		currentPage = readIntParam('page', 1);
		pageSize = (readIntParam('limit', 10, [...PAGE_SIZES]) as 10 | 25 | 50 | 100);
	});

	function apiError(json: unknown): string {
		const j = json as { message?: string; errors?: Record<string, string | string[]> };
		const e = j.message ?? Object.values(j.errors ?? {}).flat().join(' ') ?? '';
		if (e.includes('already exists')) return t().admin.duplicate;
		if (e.includes('unknown')) return t().admin.unknownRef;
		return e || t().admin.loadFail;
	}

	async function remove(slug: string) {
		errorMsg = '';
		notice = '';
		try {
			const res = await adminSession.api(`/api/admin/products/${slug}`, { method: 'DELETE' });
			if (!res.ok) {
				errorMsg = apiError(await res.json());
				confirming = null;
				return;
			}
			notice = t().admin.saved;
			confirming = null;
			queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
			queryClient.invalidateQueries({ queryKey: ['products'] });
		} catch {
			errorMsg = t().admin.loadFail;
		}
	}

	function toggleSort(key: SortKey) {
		if (sortKey === key) {
			sortDir = sortDir === 'asc' ? 'desc' : 'asc';
		} else {
			sortKey = key;
			sortDir = SORT_API[key].default;
		}
		currentPage = 1;
		void (async () => {
			await gotoSamePage(currentSearchHref());
		})();
	}

	function ariaSort(key: SortKey): 'ascending' | 'descending' | 'none' {
		if (sortKey !== key) return 'none';
		return sortDir === 'asc' ? 'ascending' : 'descending';
	}

	function sortLabel(key: SortKey, col: string): string {
		const raw = sortKey === key
			? (sortDir === 'asc' ? t().admin.sortedAsc : t().admin.sortedDesc)
			: t().admin.sortBy;
		return raw.replace('{col}', col);
	}

	function sortIndicator(key: SortKey): string {
		if (sortKey !== key) return '↕';
		return sortDir === 'asc' ? '▲' : '▼';
	}

	function formatDateTime(value: string | null): string {
		if (!value) return '—';
		const iso = value.includes('T') ? value : value.replace(' ', 'T') + 'Z';
		const d = new Date(iso);
		if (Number.isNaN(d.getTime())) return value;
		return d.toLocaleString(locale.current === 'id' ? 'id-ID' : 'en-US', {
			year: 'numeric',
			month: 'short',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	async function setPage(p: number) {
		const next = Math.max(1, Math.min(pageCount, p));
		if (next === currentPage) return;
		currentPage = next;
		await gotoSamePage(currentSearchHref());
	}

	async function setPageSize(s: number) {
		pageSize = (s as 10 | 25 | 50 | 100);
		currentPage = 1;
		await gotoSamePage(currentSearchHref());
	}

	async function applyFilters() {
		if (textDebounce) { clearTimeout(textDebounce); textDebounce = null; }
		fNameDebounced = fName.trim();
		fSkuDebounced = fSku.trim();
		currentPage = 1;
		await gotoSamePage(currentSearchHref());
	}

	function resetFilters() {
		fName = '';
		fSku = '';
		fNameDebounced = '';
		fSkuDebounced = '';
		fCat = '';
		fStatus = 'all';
		void applyFilters();
	}

	let textDebounce: ReturnType<typeof setTimeout> | null = null;
	function onSearchInput() {
		if (textDebounce) clearTimeout(textDebounce);
		textDebounce = setTimeout(() => void applyFilters(), 1000);
	}
</script>

<svelte:head><title>{t().admin.productsTitle} — Admin</title></svelte:head>

<section class="px-4 py-10 lg:px-8">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="font-display text-3xl font-bold">{t().admin.productsTitle}</h1>
		<button type="button" onclick={() => goto(localize('/admin/products/new', locale.current))} class="rounded-full bg-brand px-5 py-2 font-bold text-brand-ink transition hover:brightness-110">
			+ {t().admin.newItem}
		</button>
	</div>

	{#if displayError}<p class="mt-4 rounded-lg bg-red-500/10 p-3 text-sm font-medium text-red-500">{displayError}</p>{/if}
	{#if notice}<p class="mt-4 rounded-lg bg-emerald-500/10 p-3 text-sm font-medium text-emerald-600">{notice}</p>{/if}
	{#if isFetching && !loading}<p class="mt-2 text-xs text-muted">Updating…</p>{/if}

	{#if !canView}
		<p class="mt-6 rounded-card border border-line p-6 text-muted">{t().admin.noAccess}</p>
	{:else}
		<AdminFilters activeCount={activeFilterCount} columns={4} onReset={resetFilters}>
			<label class="w-full min-w-0">
				<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.productName}</span>
				<input bind:value={fName} oninput={onSearchInput} placeholder={t().admin.productName} class="h-9 w-full rounded-lg border px-3 text-sm" />
			</label>
			<label class="w-full min-w-0">
				<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.sku}</span>
				<input bind:value={fSku} oninput={onSearchInput} placeholder={t().admin.sku} class="h-9 w-full rounded-lg border px-3 text-sm" />
			</label>
			<label class="w-full min-w-0">
				<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.categoryCol}</span>
				<select bind:value={fCat} onchange={() => applyFilters()} class="h-9 w-full rounded-lg border border-line bg-surface px-3 text-sm font-bold text-ink">
					<option value="">{t().admin.allCategories}</option>
					{#each cats as c}<option value={c.slug}>{c.name}</option>{/each}
				</select>
			</label>
			<label class="w-full min-w-0">
				<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.statusCol}</span>
				<select bind:value={fStatus} onchange={() => applyFilters()} class="h-9 w-full rounded-lg border border-line bg-surface px-3 text-sm font-bold text-ink">
					<option value="all">{t().admin.statusAll}</option>
					<option value="active">{t().admin.active}</option>
					<option value="draft">{t().admin.draft}</option>
				</select>
			</label>
		</AdminFilters>

		{#if loading}
			<p class="mt-6 text-muted">…</p>
		{:else if items.length === 0}
			<p class="mt-6 rounded-card border border-dashed border-line p-6 text-center text-muted">{t().admin.noResults}</p>
		{:else}
			<div class="mt-4 overflow-x-auto rounded-card border border-line bg-surface shadow-card">
				<table class="w-full min-w-[640px] text-left text-sm">
					<thead>
						<tr class="border-b border-line text-xs uppercase tracking-wider text-muted">
							<th class="px-4 py-3" aria-sort={ariaSort('name')}>
								<button
									type="button"
									onclick={() => toggleSort('name')}
									aria-label={sortLabel('name', t().admin.productName)}
									class="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider transition hover:text-ink {sortKey === 'name' ? 'text-ink' : ''}"
								>
									<span>{t().admin.productName}</span>
									<span class="text-[10px] {sortKey === 'name' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('name')}</span>
								</button>
							</th>
							<th class="px-4 py-3" aria-sort={ariaSort('price')}>
								<button
									type="button"
									onclick={() => toggleSort('price')}
									aria-label={sortLabel('price', t().admin.priceIdr)}
									class="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider transition hover:text-ink {sortKey === 'price' ? 'text-ink' : ''}"
								>
									<span>{t().admin.priceIdr}</span>
									<span class="text-[10px] {sortKey === 'price' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('price')}</span>
								</button>
							</th>
							<th class="px-4 py-3" aria-sort={ariaSort('status')}>
								<button
									type="button"
									onclick={() => toggleSort('status')}
									aria-label={sortLabel('status', t().admin.statusCol)}
									class="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider transition hover:text-ink {sortKey === 'status' ? 'text-ink' : ''}"
								>
									<span>{t().admin.statusCol}</span>
									<span class="text-[10px] {sortKey === 'status' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('status')}</span>
								</button>
							</th>
							<th class="px-4 py-3" aria-sort={ariaSort('updated')}>
								<button
									type="button"
									onclick={() => toggleSort('updated')}
									aria-label={sortLabel('updated', t().admin.updatedCol)}
									class="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider transition hover:text-ink {sortKey === 'updated' ? 'text-ink' : ''}"
								>
									<span>{t().admin.updatedCol}</span>
									<span class="text-[10px] {sortKey === 'updated' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('updated')}</span>
								</button>
							</th>
							<th class="px-4 py-3">{t().admin.actions}</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-line">
						{#each items as p}
							<tr>
								<td class="px-4 py-2.5">
									<span class="flex items-center gap-3">
										{#if p.image?.url}
											<button type="button" onclick={() => preview.open(p.image!.url, p.name)} aria-label={p.name} class="shrink-0 rounded-lg transition hover:opacity-90">
												<img src={p.image.url} alt="" class="h-10 w-14 rounded-lg border border-line object-cover" loading="lazy" />
											</button>
										{:else}
											<span class="flex h-10 w-14 shrink-0 items-center justify-center rounded-lg border border-line bg-accent-soft text-[10px] font-bold text-accent-strong" aria-hidden="true">—</span>
										{/if}
										<span class="min-w-0">
											<a href={localize(`/products/${p.slug}`, locale.current)} target="_blank" rel="noreferrer" class="block truncate font-semibold transition hover:text-brand" title={p.name}>{p.name}</a>
											<span class="block truncate font-mono text-xs font-normal text-muted">SKU: {p.sku ?? '—'}</span>
											<span class="block truncate text-xs font-normal text-muted">{t().admin.categoryCol}: {cats.find((c) => c.id === p.categoryId)?.name ?? '—'}</span>
										</span>
									</span>
								</td>
								<td class="px-4 py-2.5 font-bold">{p.price.toLocaleString('id-ID')}</td>
								<td class="px-4 py-2.5">
									<span class="rounded-full px-2.5 py-0.5 text-xs font-bold {p.status === 'active' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-red-500/10 text-red-500'}">
										{p.status === 'active' ? t().admin.active : t().admin.draft}
									</span>
								</td>
								<td class="px-4 py-2.5 text-xs text-muted">
									{formatDateTime(p.updatedAt ?? p.createdAt ?? null)}
								</td>
								<td class="px-4 py-2.5">
									<div class="flex gap-1.5">
										<a href={localize(`/admin/products/${p.slug}/edit`, locale.current)} class="rounded-full border border-line px-3 py-1 text-xs font-bold hover:border-brand">{t().admin.editItem}</a>
										{#if confirming === p.slug}
											<button type="button" onclick={() => remove(p.slug)} class="rounded-full bg-red-500 px-3 py-1 text-xs font-bold text-white">{t().admin.yesDelete}</button>
											<button type="button" onclick={() => (confirming = null)} class="rounded-full border border-line px-3 py-1 text-xs font-bold">{t().admin.cancel}</button>
										{:else}
											<button type="button" onclick={() => (confirming = p.slug)} class="rounded-full border border-line px-3 py-1 text-xs font-bold hover:border-brand">{t().admin.delete}</button>
										{/if}
									</div>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<div class="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted">
				<span>{items.length} / {total}</span>
				<span class="ml-auto flex items-center gap-2">
					<label class="flex items-center gap-1.5">
						<span>{t().admin.perPage}</span>
						<select value={pageSize} onchange={(e) => setPageSize(Number((e.currentTarget as HTMLSelectElement).value))} class="rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-bold text-ink">
							{#each PAGE_SIZES as s}<option value={s}>{s}</option>{/each}
						</select>
					</label>
					<button type="button" onclick={() => setPage(currentPage - 1)} disabled={currentPage <= 1} class="rounded-full border border-line bg-surface px-3 py-1 text-xs font-bold transition hover:border-brand disabled:cursor-not-allowed disabled:opacity-40">{t().admin.prev}</button>
					<span>{t().admin.page} {currentPage} {t().admin.of} {pageCount}</span>
					<button type="button" onclick={() => setPage(currentPage + 1)} disabled={currentPage >= pageCount} class="rounded-full border border-line bg-surface px-3 py-1 text-xs font-bold transition hover:border-brand disabled:cursor-not-allowed disabled:opacity-40">{t().admin.next}</button>
				</span>
			</div>
		{/if}
	{/if}
</section>

<script lang="ts">
	import { t, locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { adminSession } from '$lib/admin-session.svelte';
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { createQuery, keepPreviousData, useQueryClient } from '@tanstack/svelte-query';
	import { fetchJson } from '$lib/queries/fetcher';
	import { qk } from '$lib/queries/keys';
	import { buildSearch, readIntParam, readStringParam } from '$lib/admin-pagination';
	import MultiCombobox from '$lib/components/MultiCombobox.svelte';
	import DateRangePicker from '$lib/components/DateRangePicker.svelte';

	type ReviewRow = {
		id: number;
		productId: number;
		productName: string;
		productSlug: string;
		authorName: string;
		rating: number;
		body: string;
		locale: string;
		source: 'manual' | 'shopee' | 'tokopedia';
		sourceUrl: string | null;
		reviewedAt: string | null;
		status: 'draft' | 'approved';
		createdAt: string | null;
		updatedAt: string | null;
	};

	type SortKey = 'product' | 'rating' | 'source' | 'reviewed' | 'status';
	type SortDir = 'asc' | 'desc';

	const SORT_API: Record<SortKey, { asc: string; desc: string; default: SortDir }> = {
		product: { asc: 'product_asc', desc: 'product_desc', default: 'asc' },
		rating: { asc: 'rating_asc', desc: 'rating_desc', default: 'desc' },
		source: { asc: 'source_asc', desc: 'source_desc', default: 'asc' },
		reviewed: { asc: 'reviewed_asc', desc: 'reviewed_desc', default: 'desc' },
		status: { asc: 'status_asc', desc: 'status_desc', default: 'asc' }
	};
	const SORT_FROM_API: Record<string, { key: SortKey; dir: SortDir }> = {};
	(Object.keys(SORT_API) as SortKey[]).forEach((key) => {
		const v = SORT_API[key];
		SORT_FROM_API[v.asc] = { key, dir: 'asc' };
		SORT_FROM_API[v.desc] = { key, dir: 'desc' };
	});

	const SOURCE_VALUES = ['manual', 'shopee', 'tokopedia'] as const;
	type SourceValue = (typeof SOURCE_VALUES)[number];
	const RATING_VALUES = ['1', '2', '3', '4', '5'] as const;

	let authed = $state(false);
	let status = $state<'all' | 'draft' | 'approved'>('all');
	let sources = $state<SourceValue[]>([]);
	let ratings = $state<number[]>([]);
	let author = $state('');
	let bodyText = $state('');
	let authorDebounced = $state('');
	let bodyDebounced = $state('');
	let from = $state('');
	let to = $state('');

	let productFilterId = $state(0);
	let productFilterLabel = $state('');
	let pfQuery = $state('');
	let pfResults = $state<{ id: number; name: string }[]>([]);
	let pfSearching = $state(false);

	let sortKey = $state<SortKey>('reviewed');
	let sortDir = $state<SortDir>('desc');
	let currentPage = $state(1);
	let errorMsg = $state('');
	let notice = $state('');
	let confirming = $state<number | null>(null);
	let busyId = $state<number | null>(null);
	let filtersOpen = $state(false);

	const pageSize = 20;
	const canView = $derived(adminSession.can('reviews.read'));
	const canWrite = $derived(adminSession.can('reviews.write'));
	const dateInvalid = $derived(!!from && !!to && from > to);
	const activeFilterCount = $derived(
		(productFilterId ? 1 : 0) +
			sources.length +
			ratings.length +
			(author.trim() ? 1 : 0) +
			(bodyText.trim() ? 1 : 0) +
			(from || to ? 1 : 0) +
			(status !== 'all' ? 1 : 0)
	);
	const queryClient = useQueryClient();

	const ratingOptions = $derived([5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n}★` })));
	const sourceOptions = $derived([
		{ value: 'manual', label: t().admin.sourceManual },
		{ value: 'shopee', label: t().admin.sourceShopee },
		{ value: 'tokopedia', label: t().admin.sourceTokopedia }
	]);

	const params = $derived({
		page: currentPage,
		limit: pageSize,
		status,
		source: sources.join(','),
		rating: ratings.join(','),
		productId: productFilterId || undefined,
		author: authorDebounced,
		body: bodyDebounced,
		from,
		to,
		sort: SORT_API[sortKey][sortDir]
	});

	const reviewsQuery = createQuery(() => ({
		queryKey: qk.reviews(params),
		enabled: authed && canView && !dateInvalid,
		placeholderData: keepPreviousData,
		staleTime: 20_000,
		queryFn: async ({ signal }) => {
			const p = new URLSearchParams();
			p.set('page', String(params.page));
			p.set('limit', String(params.limit));
			p.set('status', params.status);
			p.set('sort', params.sort);
			if (params.source) p.set('source', params.source);
			if (params.rating) p.set('rating', params.rating);
			if (params.productId) p.set('productId', String(params.productId));
			if (params.author) p.set('author', params.author);
			if (params.body) p.set('body', params.body);
			if (params.from) p.set('from', params.from);
			if (params.to) p.set('to', params.to);
			return fetchJson<{ data: ReviewRow[]; meta: { total: number } }>(`/api/admin/reviews?${p.toString()}`, { signal });
		}
	}));

	const items = $derived(reviewsQuery.data?.data ?? []);
	const total = $derived(reviewsQuery.data?.meta.total ?? 0);
	const pageCount = $derived(Math.max(1, Math.ceil(total / pageSize)));
	const loading = $derived(reviewsQuery.isPending && !dateInvalid);
	const isFetching = $derived(reviewsQuery.isFetching);
	const queryError = $derived(reviewsQuery.error && !dateInvalid ? t().admin.loadFail : '');
	const displayError = $derived(errorMsg || queryError);

	function readList(name: string, allowed: readonly string[]): string[] {
		const raw = readStringParam(name);
		if (!raw) return [];
		return [...new Set(raw.split(',').map((v) => v.trim()).filter((v) => allowed.includes(v)))];
	}

	function isValidDate(value: string): boolean {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
		const [y, m, d] = value.split('-').map(Number);
		const date = new Date(Date.UTC(y, m - 1, d));
		return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
	}

	function readDate(name: string): string {
		const raw = readStringParam(name);
		return raw && isValidDate(raw) ? raw : '';
	}

	/** The URL is the source of truth: re-hydrate on mount, back/forward,
	 * and any same-route navigation (e.g. clicking "Reviews" in the sidebar). */
	function hydrateFromUrl() {
		const s = readStringParam('status', ['all', 'draft', 'approved']);
		status = (s as 'all' | 'draft' | 'approved') ?? 'all';
		sources = readList('source', SOURCE_VALUES) as SourceValue[];
		ratings = readList('rating', RATING_VALUES).map(Number);
		author = readStringParam('author') ?? '';
		authorDebounced = author.trim();
		bodyText = readStringParam('body') ?? '';
		bodyDebounced = bodyText.trim();
		from = readDate('from');
		to = readDate('to');
		// End-only ranges are not supported; drop a stale `to`.
		if (!from) to = '';

		const pid = readIntParam('productId', 0);
		if (pid !== productFilterId) {
			productFilterId = pid;
			productFilterLabel = '';
		}

		const sortParam = readStringParam('sort');
		const mapped = sortParam ? SORT_FROM_API[sortParam] : null;
		sortKey = mapped?.key ?? 'reviewed';
		sortDir = mapped?.dir ?? 'desc';
		currentPage = readIntParam('page', 1);
	}

	let lastHref = '';
	$effect(() => {
		const href = page.url.href;
		if (href === lastHref) return;
		lastHref = href;
		hydrateFromUrl();
	});

	// Fill the product chip label after a URL refresh (we only carry the id).
	$effect(() => {
		if (productFilterId && !productFilterLabel && items.length) {
			const hit = items.find((r) => r.productId === productFilterId);
			if (hit) productFilterLabel = hit.productName;
		}
	});

	// Never strand the table on a page that no longer exists.
	$effect(() => {
		if (!loading && !dateInvalid && items.length === 0 && currentPage > 1 && total > 0) {
			currentPage = 1;
			applyFilters(false, true);
		}
	});

	onMount(async () => {
		adminSession.init();
		if (adminSession.user) authed = true;
		else authed = await adminSession.refresh();
	});

	function applyFilters(resetPage = true, replace = false) {
		if (textDebounce) {
			clearTimeout(textDebounce);
			textDebounce = null;
		}
		if (pfDebounce) {
			clearTimeout(pfDebounce);
			pfDebounce = null;
		}
		authorDebounced = author.trim();
		bodyDebounced = bodyText.trim();
		if (resetPage) currentPage = 1;
		void goto(
			buildSearch({
				status: status === 'all' ? undefined : status,
				source: sources.join(',') || undefined,
				rating: ratings.join(',') || undefined,
				productId: productFilterId || undefined,
				author: author.trim() || undefined,
				body: bodyText.trim() || undefined,
				from: from || undefined,
				to: to || undefined,
				sort: SORT_API[sortKey][sortDir],
				page: currentPage,
				limit: pageSize
			}),
			{ noScroll: true, keepFocus: true, replaceState: replace }
		);
	}

	let textDebounce: ReturnType<typeof setTimeout> | null = null;
	function onTextInput() {
		if (textDebounce) clearTimeout(textDebounce);
		textDebounce = setTimeout(() => applyFilters(true, true), 1000);
	}

	let pfDebounce: ReturnType<typeof setTimeout> | null = null;
	function onProductFilterInput() {
		if (pfDebounce) clearTimeout(pfDebounce);
		pfDebounce = setTimeout(() => void searchProductFilter(), 300);
	}

	async function searchProductFilter() {
		const term = pfQuery.trim();
		if (!term) {
			pfResults = [];
			return;
		}
		pfSearching = true;
		try {
			const data = await fetchJson<{ data: { id: number; name: string }[] }>(
				`/api/products?q=${encodeURIComponent(term)}&limit=8&status=all`
			);
			pfResults = data.data;
		} catch {
			pfResults = [];
		} finally {
			pfSearching = false;
		}
	}

	function pickProductFilter(p: { id: number; name: string }) {
		productFilterId = p.id;
		productFilterLabel = p.name;
		pfQuery = '';
		pfResults = [];
		applyFilters();
	}

	function clearProductFilter() {
		productFilterId = 0;
		productFilterLabel = '';
		applyFilters();
	}

	function resetFilters() {
		status = 'all';
		sources = [];
		ratings = [];
		author = '';
		bodyText = '';
		authorDebounced = '';
		bodyDebounced = '';
		from = '';
		to = '';
		productFilterId = 0;
		productFilterLabel = '';
		pfQuery = '';
		pfResults = [];
		sortKey = 'reviewed';
		sortDir = 'desc';
		currentPage = 1;
		applyFilters();
	}

	function setPage(p: number) {
		currentPage = Math.max(1, Math.min(pageCount, p));
		applyFilters(false);
	}

	function toggleSort(key: SortKey) {
		if (sortKey === key) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
		else {
			sortKey = key;
			sortDir = SORT_API[key].default;
		}
		applyFilters();
	}

	function ariaSort(key: SortKey): 'ascending' | 'descending' | 'none' {
		if (sortKey !== key) return 'none';
		return sortDir === 'asc' ? 'ascending' : 'descending';
	}

	function sortLabel(key: SortKey, col: string): string {
		const raw = sortKey === key ? (sortDir === 'asc' ? t().admin.sortedAsc : t().admin.sortedDesc) : t().admin.sortBy;
		return raw.replace('{col}', col);
	}

	function sortIndicator(key: SortKey): string {
		if (sortKey !== key) return '↕';
		return sortDir === 'asc' ? '▲' : '▼';
	}

	function fmtDate(value: string | null): string {
		if (!value) return '—';
		const raw = value.replace('T', ' ').trim();
		const [datePart, timePart] = raw.split(' ');
		return timePart && timePart !== '00:00' ? `${datePart} ${timePart}` : datePart;
	}

	function stars(n: number): string {
		return '★'.repeat(Math.min(5, Math.max(0, n))) + '☆'.repeat(Math.max(0, 5 - n));
	}

	function sourceLabel(s: ReviewRow['source']): string {
		if (s === 'shopee') return t().admin.sourceShopee;
		if (s === 'tokopedia') return t().admin.sourceTokopedia;
		return t().admin.sourceManual;
	}

	function excerpt(body: string): string {
		const one = body.replace(/\s+/g, ' ').trim();
		return one.length > 80 ? one.slice(0, 80) + '…' : one;
	}

	async function toggleVisibility(row: ReviewRow) {
		if (busyId) return;
		errorMsg = '';
		notice = '';
		busyId = row.id;
		try {
			const next = row.status === 'approved' ? 'draft' : 'approved';
			const res = await adminSession.api(`/api/admin/reviews/${row.id}`, {
				method: 'PATCH',
				body: JSON.stringify({ status: next })
			});
			if (!res.ok) {
				errorMsg = t().admin.loadFail;
				return;
			}
			notice = t().admin.saved;
			queryClient.invalidateQueries({ queryKey: ['admin', 'reviews'] });
		} catch {
			errorMsg = t().admin.loadFail;
		} finally {
			busyId = null;
		}
	}

	async function remove(id: number) {
		if (busyId) return;
		errorMsg = '';
		notice = '';
		busyId = id;
		try {
			const res = await adminSession.api(`/api/admin/reviews/${id}`, { method: 'DELETE' });
			if (!res.ok) {
				errorMsg = t().admin.loadFail;
				return;
			}
			notice = t().admin.saved;
			confirming = null;
			queryClient.invalidateQueries({ queryKey: ['admin', 'reviews'] });
		} catch {
			errorMsg = t().admin.loadFail;
		} finally {
			busyId = null;
		}
	}

	onDestroy(() => {
		if (textDebounce) clearTimeout(textDebounce);
		if (pfDebounce) clearTimeout(pfDebounce);
	});
</script>

<svelte:head><title>{t().admin.reviewsTitle} — Admin</title></svelte:head>

<section class="px-4 py-10 lg:px-8">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="font-display text-3xl font-bold">{t().admin.reviewsTitle}</h1>
		{#if canWrite}
			<div class="flex flex-wrap items-center gap-2">
				<a href={localize('/admin/reviews/bulk', locale.current)} class="rounded-full border border-line px-4 py-2 text-sm font-bold transition hover:border-brand">{t().admin.bulkTitle}</a>
				<a href={localize('/admin/reviews/new', locale.current)} class="rounded-full bg-brand px-5 py-2 font-bold text-brand-ink transition hover:brightness-110">{t().admin.newReview}</a>
			</div>
		{/if}
	</div>

	{#if displayError}<p class="mt-4 rounded-lg bg-red-500/10 p-3 text-sm font-medium text-red-500">{displayError}</p>{/if}
	{#if notice}<p class="mt-4 rounded-lg bg-emerald-500/10 p-3 text-sm font-medium text-emerald-600">{notice}</p>{/if}

	{#if !canView}
		<p class="mt-6 rounded-card border border-line p-6 text-muted">{t().admin.noAccess}</p>
	{:else}
		<!-- Filters -->
		<div class="mt-6 rounded-card border border-line bg-surface p-3 shadow-card">
			<div class="flex items-center justify-between gap-2">
				<span class="text-[11px] font-bold uppercase tracking-wider text-muted">{t().katalog.filters}</span>
				<div class="flex items-center gap-3">
					<button type="button" onclick={resetFilters} disabled={activeFilterCount === 0} class="text-xs font-bold text-muted underline-offset-2 transition hover:text-ink hover:underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-40">{t().admin.resetFilters}</button>
					<button
						type="button"
						onclick={() => (filtersOpen = !filtersOpen)}
						aria-expanded={filtersOpen}
						class="rounded-full border border-line px-3 py-1.5 text-xs font-bold lg:hidden"
					>
						{t().katalog.filters} ({activeFilterCount})
					</button>
				</div>
			</div>

			<div class="mt-3 {filtersOpen ? 'grid' : 'hidden'} grid-cols-1 gap-3 sm:grid-cols-2 lg:grid lg:grid-cols-4">
				<div class="relative w-full min-w-0">
					<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.reviewProduct}</span>
					{#if productFilterId}
						<div class="flex h-9 items-center gap-1.5 rounded-lg border border-line bg-band px-3 text-sm">
							<span class="min-w-0 flex-1 truncate font-semibold">{productFilterLabel || `#${productFilterId}`}</span>
							<button type="button" onclick={clearProductFilter} aria-label={t().admin.cancel} class="shrink-0 text-muted hover:text-ink">×</button>
						</div>
					{:else}
						<input bind:value={pfQuery} oninput={onProductFilterInput} placeholder={t().admin.reviewProductSearch} class="h-9 w-full rounded-lg border px-3 text-sm" />
						{#if pfSearching}
							<p class="mt-1 px-2 text-xs text-muted">…</p>
						{:else if pfResults.length}
							<ul class="absolute z-30 mt-1 grid w-full gap-1 rounded-lg border border-line bg-surface p-1 shadow-card">
								{#each pfResults as p (p.id)}
									<li><button type="button" onclick={() => pickProductFilter(p)} class="w-full rounded-md px-3 py-2 text-left text-sm font-semibold hover:bg-band">{p.name}</button></li>
								{/each}
							</ul>
						{/if}
					{/if}
				</div>

				<div class="w-full min-w-0">
					<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.reviewSource}</span>
					<MultiCombobox
						options={sourceOptions}
						selected={sources}
						onChange={(next) => { sources = next as SourceValue[]; applyFilters(); }}
						placeholder={t().admin.allSources}
						label={t().admin.reviewSource}
						searchPlaceholder={t().admin.search}
						clearLabel={t().admin.clear}
					/>
				</div>

				<label class="w-full min-w-0">
					<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.reviewAuthor}</span>
					<input bind:value={author} oninput={onTextInput} placeholder={t().admin.reviewAuthor} class="h-9 w-full rounded-lg border px-3 text-sm" />
				</label>

				<div class="w-full min-w-0">
					<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.reviewRating}</span>
					<MultiCombobox
						options={ratingOptions}
						selected={ratings.map(String)}
						onChange={(next) => { ratings = next.map(Number); applyFilters(); }}
						placeholder={t().admin.allRatings}
						label={t().admin.reviewRating}
						searchPlaceholder={t().admin.search}
						clearLabel={t().admin.clear}
					/>
				</div>

				<label class="w-full min-w-0">
					<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.reviewBody}</span>
					<input bind:value={bodyText} oninput={onTextInput} placeholder={t().admin.reviewBody} class="h-9 w-full rounded-lg border px-3 text-sm" />
				</label>

				<div class="w-full min-w-0">
					<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.reviewedAt}</span>
					<DateRangePicker
						{from}
						{to}
						locale={locale.current}
						onChange={(f, value) => { from = f; to = value; applyFilters(); }}
					/>
				</div>

				<label class="w-full min-w-0">
					<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.reviewStatus}</span>
					<select bind:value={status} onchange={() => applyFilters()} class="h-9 w-full rounded-lg border border-line bg-surface px-3 text-sm font-bold">
						<option value="all">{t().admin.statusAll}</option>
						<option value="draft">{t().admin.draft}</option>
						<option value="approved">{t().admin.approved}</option>
					</select>
				</label>

			</div>

			{#if !loading}
				<p class="mt-2 text-xs text-muted">
					<b class="text-ink">{total}</b> {t().detail.reviews}
					{#if activeFilterCount}
						· {activeFilterCount} {t().admin.activeFilters}
					{/if}
				</p>
			{/if}

			{#if dateInvalid}
				<p class="mt-2 text-xs font-semibold text-red-500">{t().admin.dateRangeInvalid}</p>
			{/if}
		</div>

		{#if loading}
			<p class="mt-6 text-muted">…</p>
		{:else if items.length === 0}
			<p class="mt-6 rounded-card border border-dashed border-line p-6 text-center text-muted">{t().admin.noResults}</p>
		{:else}
			{#if isFetching}<p class="mt-2 text-xs text-muted">…</p>{/if}
			<div class="mt-4 overflow-x-auto rounded-card border border-line bg-surface shadow-card">
				<table class="w-full min-w-[980px] text-left text-sm">
					<thead>
						<tr class="border-b border-line text-xs uppercase tracking-wider text-muted">
							<th class="px-4 py-3" aria-sort={ariaSort('product')}>
								<button type="button" onclick={() => toggleSort('product')} aria-label={sortLabel('product', t().admin.reviewProduct)} class="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider transition hover:text-ink {sortKey === 'product' ? 'text-ink' : ''}">
									<span>{t().admin.reviewProduct}</span><span class="text-[10px] {sortKey === 'product' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('product')}</span>
								</button>
							</th>
							<th class="px-4 py-3" aria-sort={ariaSort('source')}>
								<button type="button" onclick={() => toggleSort('source')} aria-label={sortLabel('source', t().admin.reviewSource)} class="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider transition hover:text-ink {sortKey === 'source' ? 'text-ink' : ''}">
									<span>{t().admin.reviewSource}</span><span class="text-[10px] {sortKey === 'source' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('source')}</span>
								</button>
							</th>
							<th class="px-4 py-3">{t().admin.reviewAuthor}</th>
							<th class="px-4 py-3" aria-sort={ariaSort('rating')}>
								<button type="button" onclick={() => toggleSort('rating')} aria-label={sortLabel('rating', t().admin.reviewRating)} class="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider transition hover:text-ink {sortKey === 'rating' ? 'text-ink' : ''}">
									<span>{t().admin.reviewRating}</span><span class="text-[10px] {sortKey === 'rating' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('rating')}</span>
								</button>
							</th>
							<th class="px-4 py-3">{t().admin.reviewBody}</th>
							<th class="px-4 py-3" aria-sort={ariaSort('reviewed')}>
								<button type="button" onclick={() => toggleSort('reviewed')} aria-label={sortLabel('reviewed', t().admin.reviewedAt)} class="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider transition hover:text-ink {sortKey === 'reviewed' ? 'text-ink' : ''}">
									<span>{t().admin.reviewedAt}</span><span class="text-[10px] {sortKey === 'reviewed' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('reviewed')}</span>
								</button>
							</th>
							<th class="px-4 py-3" aria-sort={ariaSort('status')}>
								<button type="button" onclick={() => toggleSort('status')} aria-label={sortLabel('status', t().admin.reviewStatus)} class="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider transition hover:text-ink {sortKey === 'status' ? 'text-ink' : ''}">
									<span>{t().admin.reviewStatus}</span><span class="text-[10px] {sortKey === 'status' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('status')}</span>
								</button>
							</th>
							<th class="px-4 py-3">{t().admin.actions}</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-line">
						{#each items as r (r.id)}
							<tr>
								<td class="px-4 py-2.5">
									<a href={localize(`/products/${r.productSlug}`, locale.current)} target="_blank" rel="noreferrer" class="font-semibold underline hover:text-brand">{r.productName}</a>
								</td>
								<td class="whitespace-nowrap px-4 py-2.5">
									{#if r.sourceUrl && r.source !== 'manual'}
										<a href={r.sourceUrl} target="_blank" rel="noreferrer" class="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent-strong hover:underline">{sourceLabel(r.source)}</a>
									{:else}
										<span class="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent-strong">{sourceLabel(r.source)}</span>
									{/if}
								</td>
								<td class="px-4 py-2.5 font-semibold">{r.authorName}</td>
								<td class="whitespace-nowrap px-4 py-2.5 text-amber-500">{stars(r.rating)}</td>
								<td class="max-w-xs px-4 py-2.5 text-muted">{excerpt(r.body)}</td>
								<td class="whitespace-nowrap px-4 py-2.5 text-xs text-muted">{fmtDate(r.reviewedAt ?? r.createdAt)}</td>
								<td class="whitespace-nowrap px-4 py-2.5">
									<span class="rounded-full px-2.5 py-1 text-xs font-bold {r.status === 'approved' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'}">{r.status === 'approved' ? t().admin.approved : t().admin.draft}</span>
								</td>
								<td class="whitespace-nowrap px-4 py-2.5">
									{#if canWrite}
										<div class="flex flex-wrap items-center gap-1.5">
											<a href={localize(`/admin/reviews/${r.id}/edit`, locale.current)} class="rounded-full border border-line px-3 py-1 text-xs font-bold hover:border-brand">{t().admin.editItem}</a>
											<button type="button" onclick={() => toggleVisibility(r)} disabled={busyId === r.id} class="rounded-full border border-line px-3 py-1 text-xs font-bold hover:border-brand disabled:opacity-40">{r.status === 'approved' ? t().admin.hideReview : t().admin.showReview}</button>
											{#if confirming === r.id}
												<button type="button" onclick={() => remove(r.id)} disabled={busyId === r.id} class="rounded-full bg-red-500 px-3 py-1 text-xs font-bold text-white disabled:opacity-40">{t().admin.yesDelete}</button>
												<button type="button" onclick={() => (confirming = null)} class="rounded-full border border-line px-3 py-1 text-xs font-bold">{t().admin.cancel}</button>
											{:else}
												<button type="button" onclick={() => (confirming = r.id)} class="rounded-full border border-line px-3 py-1 text-xs font-bold hover:border-red-400 hover:text-red-500">{t().admin.delete}</button>
											{/if}
										</div>
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<div class="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted">
				<span>{items.length} / {total}</span>
				<span class="ml-auto flex items-center gap-2">
					<button type="button" onclick={() => setPage(currentPage - 1)} disabled={currentPage <= 1} class="rounded-full border border-line bg-surface px-3 py-1 text-xs font-bold transition hover:border-brand disabled:cursor-not-allowed disabled:opacity-40">{t().admin.prev}</button>
					<span>{t().admin.page} {currentPage} {t().admin.of} {pageCount}</span>
					<button type="button" onclick={() => setPage(currentPage + 1)} disabled={currentPage >= pageCount} class="rounded-full border border-line bg-surface px-3 py-1 text-xs font-bold transition hover:border-brand disabled:cursor-not-allowed disabled:opacity-40">{t().admin.next}</button>
				</span>
			</div>
		{/if}
	{/if}
</section>

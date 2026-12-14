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
	import DateRangePicker from '$lib/components/DateRangePicker.svelte';
	import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
	import AdminTableToolbar from '$lib/components/admin/AdminTableToolbar.svelte';
	import AdminViewOptions from '$lib/components/admin/AdminViewOptions.svelte';
	import AdminFacetedFilter from '$lib/components/admin/AdminFacetedFilter.svelte';
	import AdminPagination from '$lib/components/admin/AdminPagination.svelte';
	import AdminEmptyState from '$lib/components/admin/AdminEmptyState.svelte';
	import AdminStatusBadge from '$lib/components/admin/AdminStatusBadge.svelte';
	import AdminConfirmDialog from '$lib/components/admin/AdminConfirmDialog.svelte';
	import AdminBulkActions from '$lib/components/admin/AdminBulkActions.svelte';
	import * as Table from '$lib/components/ui/table/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Checkbox } from '$lib/components/ui/checkbox/index.js';
	import Plus from '@lucide/svelte/icons/plus';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Eye from '@lucide/svelte/icons/eye';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import CheckCircle from '@lucide/svelte/icons/check-circle';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import PanelRight from '@lucide/svelte/icons/panel-right';
	import X from '@lucide/svelte/icons/x';
	import { toast } from 'svelte-sonner';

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
	let confirming = $state<ReviewRow | null>(null);
	let deleting = $state(false);
	let selected = $state<number[]>([]);
	let bulkConfirm = $state(false);
	let bulkUpdating = $state(false);
	let bulkError = $state('');
	let busyId = $state<number | null>(null);
	let detail = $state<ReviewRow | null>(null);

	const pageSize = 20;
	const canView = $derived(adminSession.can('reviews.read'));
	const canWrite = $derived(adminSession.can('reviews.write'));
	let show = $state({ product: true, source: true, author: true, rating: true, body: true, reviewed: true, status: true });
	const showCount = $derived(
		[show.product, show.source, show.author, show.rating, show.body, show.reviewed, show.status].filter(Boolean).length
	);
	const colCount = $derived(showCount + (canWrite ? 2 : 0) - (detail && show.body ? 1 : 0));
	function toggleColumn(key: keyof typeof show) { show = { ...show, [key]: !show[key] }; }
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
		sources: sources.join(','),
		ratings: ratings.join(','),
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
			if (params.sources) p.set('sources', params.sources);
			if (params.ratings) p.set('ratings', params.ratings);
			if (params.productId) p.set('productId', String(params.productId));
			if (params.author) p.set('author', params.author);
			if (params.body) p.set('body', params.body);
			if (params.from) p.set('from', params.from);
			if (params.to) p.set('to', params.to);
			return fetchJson<{ data: ReviewRow[]; meta: { total: number } }>(`/api/admin/reviews?${p.toString()}`, { signal });
		}
	}));

	const items = $derived(reviewsQuery.data?.data ?? []);
	const detailIndex = $derived(detail ? items.findIndex((row) => row.id === detail!.id) : -1);
	const allSelected = $derived(items.length > 0 && items.every((row) => selected.includes(row.id)));
	const someSelected = $derived(selected.length > 0 && !allSelected);
	const total = $derived(reviewsQuery.data?.meta.total ?? 0);
	const pageCount = $derived(Math.max(1, Math.ceil(total / pageSize)));
	const loading = $derived(reviewsQuery.isPending && !dateInvalid);
	const isFetching = $derived(reviewsQuery.isFetching);
	const queryError = $derived(reviewsQuery.error && !dateInvalid ? t().admin.loadFail : '');
	const displayError = $derived(errorMsg || queryError);

	function openDetail(row: ReviewRow) {
		detail = row;
	}

	function closeDetail() {
		detail = null;
	}

	function stepDetail(dir: -1 | 1) {
		if (detailIndex < 0 || items.length === 0) return;
		detail = items[(detailIndex + dir + items.length) % items.length];
	}

	function onWindowKeydown(event: KeyboardEvent) {
		if (!detail) return;
		if (event.key === 'Escape') {
			closeDetail();
			return;
		}
		const target = event.target as HTMLElement | null;
		if (target?.closest('input,textarea,select,[contenteditable="true"]')) return;
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			stepDetail(1);
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			stepDetail(-1);
		}
	}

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
		sources = readList('sources', SOURCE_VALUES) as SourceValue[];
		ratings = readList('ratings', RATING_VALUES).map(Number);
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
		selected = [];
		detail = null;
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
				sources: sources.join(',') || undefined,
				ratings: ratings.join(',') || undefined,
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

	function initials(name: string): string {
		const parts = name.trim().split(/\s+/).filter(Boolean);
		if (parts.length === 0) return '';
		if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
		return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
	}

	async function toggleVisibility(row: ReviewRow) {
		if (busyId) return;
		errorMsg = '';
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
			if (detail?.id === row.id) detail = { ...detail, status: next };
			toast.success(t().admin.saved);
			queryClient.invalidateQueries({ queryKey: ['admin', 'reviews'] });
		} catch {
			errorMsg = t().admin.loadFail;
		} finally {
			busyId = null;
		}
	}

	async function remove(row: ReviewRow) {
		if (busyId) return;
		errorMsg = '';
		deleting = true;
		busyId = row.id;
		try {
			const res = await adminSession.api(`/api/admin/reviews/${row.id}`, { method: 'DELETE' });
			if (!res.ok) {
				errorMsg = t().admin.loadFail;
				return;
			}
			confirming = null;
			selected = selected.filter((id) => id !== row.id);
			if (detail?.id === row.id) detail = null;
			toast.success(t().admin.saved);
			queryClient.invalidateQueries({ queryKey: ['admin', 'reviews'] });
		} catch {
			errorMsg = t().admin.loadFail;
		} finally {
			busyId = null;
			deleting = false;
		}
	}

	function toggleAll(checked: boolean) {
		selected = checked ? items.map((row) => row.id) : [];
	}

	function toggleOne(id: number, checked: boolean) {
		selected = checked ? [...selected, id] : selected.filter((item) => item !== id);
	}

	async function bulkStatus(next: 'approved' | 'draft') {
		if (!selected.length) return;
		bulkUpdating = true;
		errorMsg = '';
		try {
			const res = await adminSession.api('/api/admin/reviews/bulk', {
				method: 'POST',
				body: JSON.stringify({
					create: [],
					update: selected.map((id) => ({ id, patch: { status: next } })),
					delete: []
				})
			});
			if (!res.ok) {
				errorMsg = t().admin.loadFail;
				return;
			}
			toast.success(t().admin.saved);
			selected = [];
			queryClient.invalidateQueries({ queryKey: ['admin', 'reviews'] });
		} catch {
			errorMsg = t().admin.loadFail;
		} finally {
			bulkUpdating = false;
		}
	}

	async function bulkRemove() {
		if (!selected.length) return;
		bulkError = '';
		bulkUpdating = true;
		try {
			const res = await adminSession.api('/api/admin/reviews/bulk', {
				method: 'POST',
				body: JSON.stringify({ create: [], update: [], delete: selected })
			});
			if (!res.ok) {
				bulkError = t().admin.loadFail;
				return;
			}
			bulkConfirm = false;
			selected = [];
			toast.success(t().admin.saved);
			queryClient.invalidateQueries({ queryKey: ['admin', 'reviews'] });
		} catch {
			bulkError = t().admin.loadFail;
		} finally {
			bulkUpdating = false;
		}
	}

	onDestroy(() => {
		if (textDebounce) clearTimeout(textDebounce);
		if (pfDebounce) clearTimeout(pfDebounce);
	});
</script>

<svelte:head><title>{t().admin.reviewsTitle} — Admin</title></svelte:head>
<svelte:window onkeydown={onWindowKeydown} />

<section class="w-full space-y-4 px-4 py-6 lg:px-8" class:pb-24={selected.length > 0}>
	<AdminPageHeader title={t().admin.reviewsTitle}>
		{#if canWrite}
			<Button variant="outline" href={localize('/admin/reviews/bulk', locale.current)}>{t().admin.bulkTitle}</Button>
			<Button href={localize('/admin/reviews/new', locale.current)}>
				<Plus class="size-4" />
				{t().admin.newReview}
			</Button>
		{/if}
	</AdminPageHeader>

	{#if displayError}
		<p class="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{displayError}</p>
	{/if}

	{#if !canView}
		<AdminEmptyState title={t().admin.noAccess} />
	{:else}
		<AdminTableToolbar isFiltered={activeFilterCount > 0} onReset={resetFilters}>
			<div class="relative w-full sm:w-44">
				{#if productFilterId}
					<div class="flex h-8 items-center gap-1.5 rounded-lg border bg-band px-2 text-xs">
						<span class="min-w-0 flex-1 truncate font-medium">{productFilterLabel || `#${productFilterId}`}</span>
						<button type="button" onclick={clearProductFilter} aria-label={t().admin.cancel} class="shrink-0 text-muted-foreground hover:text-foreground">×</button>
					</div>
				{:else}
					<Input bind:value={pfQuery} oninput={onProductFilterInput} placeholder={t().admin.reviewProductSearch} class="h-8" />
					{#if pfSearching}
						<p class="mt-1 px-2 text-xs text-muted-foreground">…</p>
					{:else if pfResults.length}
						<ul class="absolute z-30 mt-1 grid w-full gap-1 rounded-md border bg-popover p-1 shadow-md">
							{#each pfResults as p (p.id)}
								<li><button type="button" onclick={() => pickProductFilter(p)} class="w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-band">{p.name}</button></li>
							{/each}
						</ul>
					{/if}
				{/if}
			</div>
			<AdminFacetedFilter
				title={t().admin.reviewSource}
				values={sources}
				options={sourceOptions}
				onChange={(values) => {
					sources = values as SourceValue[];
					applyFilters();
				}}
			/>
			<Input bind:value={author} oninput={onTextInput} placeholder={t().admin.reviewAuthor} class="h-8 w-full sm:w-32" />
			<AdminFacetedFilter
				title={t().admin.reviewRating}
				values={ratings.map(String)}
				options={ratingOptions}
				onChange={(values) => {
					ratings = values.map(Number);
					applyFilters();
				}}
			/>
			<Input bind:value={bodyText} oninput={onTextInput} placeholder={t().admin.reviewBody} class="h-8 w-full sm:w-40" />
			<div class="w-full sm:w-56">
				<DateRangePicker
					{from}
					{to}
					locale={locale.current}
					onChange={(f, value) => {
						from = f;
						to = value;
						applyFilters();
					}}
				/>
			</div>
			<AdminFacetedFilter
				title={t().admin.reviewStatus}
				values={status === 'all' ? [] : [status]}
				multiple={false}
				options={[
					{ value: 'draft', label: t().admin.draft },
					{ value: 'approved', label: t().admin.approved }
				]}
				onChange={(values) => {
					status = (values[0] as 'draft' | 'approved') ?? 'all';
					applyFilters();
				}}
			/>
			{#if dateInvalid}
				<span class="text-xs font-medium text-destructive">{t().admin.dateRangeInvalid}</span>
			{:else if !loading}
				<span class="text-xs text-muted-foreground">{total} {t().detail.reviews}</span>
			{/if}
			{#if isFetching && !loading}
				<span class="text-xs text-muted-foreground">…</span>
			{/if}
			{#snippet actions()}
				<AdminViewOptions
					columns={[
						{ key: 'product', label: t().admin.reviewProduct },
						{ key: 'source', label: t().admin.reviewSource },
						{ key: 'author', label: t().admin.reviewAuthor },
						{ key: 'rating', label: t().admin.reviewRating },
						{ key: 'body', label: t().admin.reviewBody },
						{ key: 'reviewed', label: t().admin.reviewedAt },
						{ key: 'status', label: t().admin.reviewStatus }
					]}
					show={show}
					onToggle={(key) => toggleColumn(key as keyof typeof show)}
				/>
			{/snippet}
		</AdminTableToolbar>

		<div class="overflow-hidden rounded-md border">
			<div class="flex items-stretch">
				<div class="min-w-0 flex-1 overflow-x-auto">
					<Table.Root class={detail ? 'min-w-[820px]' : 'min-w-[1100px]'}>
					<Table.Header>
						<Table.Row>
							{#if canWrite}
								<Table.Head class="w-10 pr-0">
									<Checkbox checked={allSelected} indeterminate={someSelected} onCheckedChange={(checked) => toggleAll(checked === true)} aria-label={t().admin.selectAll} />
								</Table.Head>
							{/if}
							{#if show.product}
								<Table.Head aria-sort={ariaSort('product')}>
									<button type="button" onclick={() => toggleSort('product')} aria-label={sortLabel('product', t().admin.reviewProduct)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'product' ? 'text-foreground' : ''}">
										{t().admin.reviewProduct}
										<span class="text-[10px] {sortKey === 'product' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('product')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if show.source}
								<Table.Head aria-sort={ariaSort('source')}>
									<button type="button" onclick={() => toggleSort('source')} aria-label={sortLabel('source', t().admin.reviewSource)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'source' ? 'text-foreground' : ''}">
										{t().admin.reviewSource}
										<span class="text-[10px] {sortKey === 'source' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('source')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if show.author}<Table.Head>{t().admin.reviewAuthor}</Table.Head>{/if}
							{#if show.rating}
								<Table.Head class="text-right" aria-sort={ariaSort('rating')}>
									<button type="button" onclick={() => toggleSort('rating')} aria-label={sortLabel('rating', t().admin.reviewRating)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'rating' ? 'text-foreground' : ''}">
										{t().admin.reviewRating}
										<span class="text-[10px] {sortKey === 'rating' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('rating')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if show.body && !detail}<Table.Head>{t().admin.reviewBody}</Table.Head>{/if}
							{#if show.reviewed}
								<Table.Head aria-sort={ariaSort('reviewed')}>
									<button type="button" onclick={() => toggleSort('reviewed')} aria-label={sortLabel('reviewed', t().admin.reviewedAt)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'reviewed' ? 'text-foreground' : ''}">
										{t().admin.reviewedAt}
										<span class="text-[10px] {sortKey === 'reviewed' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('reviewed')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if show.status}
								<Table.Head aria-sort={ariaSort('status')}>
									<button type="button" onclick={() => toggleSort('status')} aria-label={sortLabel('status', t().admin.reviewStatus)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'status' ? 'text-foreground' : ''}">
										{t().admin.reviewStatus}
										<span class="text-[10px] {sortKey === 'status' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('status')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if canWrite}<Table.Head class="w-12 text-right">{t().admin.actions}</Table.Head>{/if}
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#if loading}
							<Table.Row><Table.Cell colspan={colCount} class="h-24 text-center text-muted-foreground">…</Table.Cell></Table.Row>
						{:else if items.length === 0}
							<Table.Row><Table.Cell colspan={colCount} class="h-24 text-center text-muted-foreground">{t().admin.noResults}</Table.Cell></Table.Row>
						{:else}
							{#each items as r (r.id)}
								<Table.Row
									class="cursor-pointer"
									data-state={detail?.id === r.id ? 'selected' : undefined}
									onclick={(event) => {
										const target = event.target as HTMLElement;
										if (target.closest('a,button,[role="checkbox"]')) return;
										openDetail(r);
									}}
								>
									{#if canWrite}
										<Table.Cell class="pr-0">
											<Checkbox checked={selected.includes(r.id)} onCheckedChange={(checked) => toggleOne(r.id, checked === true)} aria-label={r.authorName} />
										</Table.Cell>
									{/if}
									{#if show.product}
										<Table.Cell>
											<a href={localize(`/products/${r.productSlug}`, locale.current)} target="_blank" rel="noreferrer" class="font-medium hover:text-primary">{r.productName}</a>
										</Table.Cell>
									{/if}
									{#if show.source}
										<Table.Cell class="whitespace-nowrap">
											{#if r.sourceUrl && r.source !== 'manual'}
												<a href={r.sourceUrl} target="_blank" rel="noreferrer" class="rounded-sm border px-1.5 py-0.5 text-xs text-muted-foreground hover:underline">{sourceLabel(r.source)}</a>
											{:else}
												<span class="rounded-sm border px-1.5 py-0.5 text-xs text-muted-foreground">{sourceLabel(r.source)}</span>
											{/if}
										</Table.Cell>
									{/if}
									{#if show.author}<Table.Cell class="font-medium">{r.authorName}</Table.Cell>{/if}
									{#if show.rating}<Table.Cell class="text-right whitespace-nowrap text-amber-500">{stars(r.rating)}</Table.Cell>{/if}
									{#if show.body && !detail}
										<Table.Cell class="max-w-xs text-muted-foreground">
											<div class="flex items-center gap-2">
												<span class="min-w-0 flex-1 truncate">{excerpt(r.body)}</span>
												<button
													type="button"
													class="shrink-0 text-xs font-medium text-primary hover:underline"
													onclick={(event) => {
														event.stopPropagation();
														openDetail(r);
													}}
													aria-label={`${t().admin.view}: ${r.authorName}`}
												>
													{t().admin.view}
												</button>
											</div>
										</Table.Cell>
									{/if}
									{#if show.reviewed}<Table.Cell class="whitespace-nowrap text-xs text-muted-foreground">{fmtDate(r.reviewedAt ?? r.createdAt)}</Table.Cell>{/if}
									{#if show.status}
										<Table.Cell class="whitespace-nowrap">
											<AdminStatusBadge status={r.status} label={r.status === 'approved' ? t().admin.approved : t().admin.draft} tone={r.status === 'approved' ? 'success' : 'warning'} />
										</Table.Cell>
									{/if}
									{#if canWrite}
										<Table.Cell class="text-right">
											<DropdownMenu.Root>
												<DropdownMenu.Trigger>
													{#snippet child({ props })}
														<Button {...props} variant="ghost" size="icon-sm" aria-label={t().admin.actions}>
															<MoreHorizontal class="size-4" />
														</Button>
													{/snippet}
												</DropdownMenu.Trigger>
												<DropdownMenu.Content align="end">
													<DropdownMenu.Item onSelect={() => openDetail(r)}>
														<PanelRight class="size-4" />
														{t().admin.view}
													</DropdownMenu.Item>
													<DropdownMenu.Item onSelect={() => goto(localize(`/admin/reviews/${r.id}/edit`, locale.current))}>
														<Pencil class="size-4" />
														{t().admin.editItem}
													</DropdownMenu.Item>
													<DropdownMenu.Item disabled={busyId === r.id} onSelect={() => toggleVisibility(r)}>
														{#if r.status === 'approved'}<EyeOff class="size-4" />{:else}<Eye class="size-4" />{/if}
														{r.status === 'approved' ? t().admin.hideReview : t().admin.showReview}
													</DropdownMenu.Item>
													<DropdownMenu.Item variant="destructive" onSelect={() => { errorMsg = ''; confirming = r; }}>
														<Trash2 class="size-4" />
														{t().admin.delete}
													</DropdownMenu.Item>
												</DropdownMenu.Content>
											</DropdownMenu.Root>
										</Table.Cell>
									{/if}
								</Table.Row>
							{/each}
						{/if}
					</Table.Body>
				</Table.Root>
				</div>

				{#if detail}
					<button
						type="button"
						class="fixed inset-0 z-40 bg-black/30 lg:hidden"
						onclick={closeDetail}
						aria-label={t().admin.close}
					></button>
					<aside
						class="fixed inset-y-0 right-0 z-50 flex w-[420px] max-w-[92vw] flex-col border-l bg-background shadow-xl lg:static lg:z-auto lg:w-[380px] lg:shrink-0 lg:shadow-none"
						aria-label={t().admin.reviewDetails}
					>
						<header class="flex items-start justify-between gap-3 border-b p-4">
							<div class="min-w-0">
								<p class="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
									{t().admin.reviewSource}: {sourceLabel(detail.source)}
								</p>
								<h3 class="mt-1 text-base leading-tight font-semibold">{detail.productName}</h3>
							</div>
							<Button variant="ghost" size="icon-sm" onclick={closeDetail} aria-label={t().admin.close}>
								<X class="size-4" />
							</Button>
						</header>

						<div class="flex-1 space-y-4 overflow-auto p-4">
							<div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
								<span class="text-amber-500">{stars(detail.rating)}</span>
								<AdminStatusBadge
									status={detail.status}
									label={detail.status === 'approved' ? t().admin.approved : t().admin.draft}
									tone={detail.status === 'approved' ? 'success' : 'warning'}
								/>
								<span>{fmtDate(detail.reviewedAt ?? detail.createdAt)}</span>
							</div>

							<div class="flex items-center gap-2.5">
								<div class="flex size-9 items-center justify-center rounded-full bg-band text-xs font-bold text-muted-foreground">
									{initials(detail.authorName)}
								</div>
								<div class="min-w-0">
									<p class="truncate text-sm font-medium">{detail.authorName}</p>
									{#if detail.sourceUrl && detail.source !== 'manual'}
										<a href={detail.sourceUrl} target="_blank" rel="noreferrer" class="text-xs text-primary hover:underline">
											{t().admin.reviewSourceUrl} ↗
										</a>
									{:else}
										<p class="text-xs text-muted-foreground">{sourceLabel(detail.source)}</p>
									{/if}
								</div>
							</div>

							<p class="border-t pt-4 text-sm leading-relaxed whitespace-pre-line text-foreground/90">{detail.body}</p>
						</div>

						<div class="flex items-center gap-2 border-t px-4 py-2.5 text-xs text-muted-foreground">
							<Button variant="outline" size="icon-sm" class="size-7" onclick={() => stepDetail(-1)} aria-label={t().admin.prev}>
								<ChevronLeft class="size-4" />
							</Button>
							<Button variant="outline" size="icon-sm" class="size-7" onclick={() => stepDetail(1)} aria-label={t().admin.next}>
								<ChevronRight class="size-4" />
							</Button>
							<span class="ms-auto">{detailIndex + 1} {t().admin.of} {items.length}</span>
						</div>

						{#if canWrite}
							<div class="flex items-center gap-2 border-t p-4">
								<Button
									variant="outline"
									size="sm"
									disabled={busyId === detail.id}
									onclick={() => void toggleVisibility(detail!)}
								>
									{#if detail.status === 'approved'}<EyeOff class="size-4" />{:else}<Eye class="size-4" />{/if}
									{detail.status === 'approved' ? t().admin.hideReview : t().admin.showReview}
								</Button>
								<Button
									variant="outline"
									size="sm"
									onclick={() => goto(localize(`/admin/reviews/${detail!.id}/edit`, locale.current))}
								>
									<Pencil class="size-4" />
									{t().admin.editItem}
								</Button>
								<Button
									variant="destructive"
									size="sm"
									class="ms-auto"
									onclick={() => {
										errorMsg = '';
										confirming = detail!;
									}}
								>
									<Trash2 class="size-4" />
									{t().admin.delete}
								</Button>
							</div>
						{/if}
					</aside>
				{/if}
			</div>
		</div>

		<AdminPagination
			total={total}
			page={currentPage}
			pageCount={pageCount}
			pageSize={pageSize}
			showPageSize={false}
			onPage={setPage}
			onPageSize={() => {}}
		/>
	{/if}
</section>

<AdminConfirmDialog
	open={confirming !== null}
	title={t().admin.confirmDeleteReview}
	description={confirming ? `${confirming.authorName} — ${confirming.productName}` : ''}
	confirmLabel={t().admin.yesDelete}
	cancelLabel={t().admin.cancel}
	busy={deleting}
	error={errorMsg}
	onOpenChange={(open) => { if (!open) { confirming = null; errorMsg = ''; } }}
	onConfirm={() => confirming && void remove(confirming)}
/>

<AdminConfirmDialog
	open={bulkConfirm}
	title={t().admin.confirmDeleteSelected}
	description={`${selected.length} ${t().admin.selected}`}
	confirmLabel={t().admin.yesDelete}
	cancelLabel={t().admin.cancel}
	busy={bulkUpdating}
	error={bulkError}
	onOpenChange={(open) => { if (!open) { bulkConfirm = false; bulkError = ''; } }}
	onConfirm={() => void bulkRemove()}
/>

<AdminBulkActions count={selected.length} entityName={t().admin.reviewsTitle} onClear={() => (selected = [])}>
	<Button variant="outline" size="icon-sm" class="size-8" disabled={bulkUpdating} onclick={() => void bulkStatus('approved')} aria-label={t().admin.approved} title={t().admin.approved}>
		<CheckCircle class="size-4" />
	</Button>
	<Button variant="outline" size="icon-sm" class="size-8" disabled={bulkUpdating} onclick={() => void bulkStatus('draft')} aria-label={t().admin.draft} title={t().admin.draft}>
		<EyeOff class="size-4" />
	</Button>
	<Button variant="destructive" size="icon-sm" class="size-8" disabled={bulkUpdating} onclick={() => { bulkError = ''; bulkConfirm = true; }} aria-label={t().admin.deleteSelected} title={t().admin.deleteSelected}>
		<Trash2 class="size-4" />
	</Button>
</AdminBulkActions>

<script lang="ts">
	import { t, locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { adminSession } from '$lib/admin-session.svelte';
	import { goto, afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { PAGE_SIZES } from '$lib/admin-pagination';
	import { preview } from '$lib/preview.svelte';
	import { createQuery, keepPreviousData, useQueryClient } from '@tanstack/svelte-query';
	import { fetchJson } from '$lib/queries/fetcher';
	import { qk } from '$lib/queries/keys';
	import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
	import AdminFacetedFilter from '$lib/components/admin/AdminFacetedFilter.svelte';
	import AdminMultiFacetedFilter from '$lib/components/admin/AdminMultiFacetedFilter.svelte';
	import AdminPagination from '$lib/components/admin/AdminPagination.svelte';
	import AdminEmptyState from '$lib/components/admin/AdminEmptyState.svelte';
	import AdminStatusBadge from '$lib/components/admin/AdminStatusBadge.svelte';
	import AdminConfirmDialog from '$lib/components/admin/AdminConfirmDialog.svelte';
	import * as Table from '$lib/components/ui/table/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Checkbox } from '$lib/components/ui/checkbox/index.js';
	import Plus from '@lucide/svelte/icons/plus';
	import Search from '@lucide/svelte/icons/search';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import ImageIcon from '@lucide/svelte/icons/image';
	import Settings2 from '@lucide/svelte/icons/settings-2';
	import Check from '@lucide/svelte/icons/check';
	import X from '@lucide/svelte/icons/x';
	import { toast } from 'svelte-sonner';

	type ProductRow = {
		id: number; slug: string; sku: string | null; name: string; description: string | null;
		price: number; categoryId: number | null; status: string;
		image?: { id: number; url: string } | null;
		createdAt?: string | null; updatedAt?: string | null;
	};
	type CatRow = { id: number; slug: string; name: string };

	let errorMsg = $state('');
	let confirming = $state<ProductRow | null>(null);
	let deleting = $state(false);
	let selected = $state<number[]>([]);
	let bulkConfirm = $state(false);
	let bulkDeleting = $state(false);
	let bulkError = $state('');
	let fName = $state('');
	let fSku = $state('');
	let fNameDebounced = $state('');
	let fSkuDebounced = $state('');
	let fCat = $state<string[]>([]);
	let fStatus = $state('all');
	let authed = $state(false);

	let show = $state({ sku: true, category: true, price: true, status: true, updated: true });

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

	const canRead = $derived(adminSession.can('products.read'));
	const canWrite = $derived(adminSession.can('products.write'));

	function currentSortApi(): string {
		const m = SORT_API[sortKey];
		return sortDir === 'asc' ? m.asc : m.desc;
	}

	function currentSearchHref(): string {
		const sp = new URLSearchParams();
		sp.set('page', String(currentPage));
		sp.set('limit', String(pageSize));
		sp.set('sort', currentSortApi());
		sp.set('status', fStatus);
		if (fNameDebounced) sp.set('name', fNameDebounced);
		if (fSkuDebounced) sp.set('sku', fSkuDebounced);
		if (fCat.length) sp.set('cat', fCat.join(','));
		return `${page.url.pathname}?${sp.toString()}`;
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
		enabled: authed && canRead,
		placeholderData: keepPreviousData,
		staleTime: 30_000,
		gcTime: 10 * 60_000,
		queryFn: async ({ signal }) => {
			const p = new URLSearchParams();
			p.set('page', String(params.page));
			p.set('limit', String(params.limit));
			p.set('sort', params.sort as string);
			p.set('status', params.status);
			if (params.name) p.set('name', params.name as string);
			if (params.sku) p.set('sku', params.sku as string);
			if (params.cat.length) p.set('cat', params.cat.join(','));
			return fetchJson<{ data: ProductRow[]; meta: { total: number } }>(`/api/products?${p.toString()}`, { signal });
		}
	}));

	const catsQuery = createQuery(() => ({
		queryKey: qk.categoriesList(),
		enabled: authed && canRead,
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
	const activeFilterCount = $derived((fName.trim() ? 1 : 0) + (fSku.trim() ? 1 : 0) + (fCat.length ? 1 : 0) + (fStatus !== 'all' ? 1 : 0));
	const allSelected = $derived(items.length > 0 && items.every((p) => selected.includes(p.id)));
	const someSelected = $derived(selected.length > 0 && !allSelected);
	const columnCount = $derived(1 + (canWrite ? 2 : 0) + (show.price ? 1 : 0) + (show.status ? 1 : 0) + (show.updated ? 1 : 0));

	// A different filter/page means the old selection is no longer visible.
	$effect(() => {
		params;
		selected = [];
	});

	function syncFromUrl() {
		const sp = page.url.searchParams;
		fName = sp.get('name') ?? '';
		fSku = sp.get('sku') ?? '';
		fNameDebounced = fName.trim();
		fSkuDebounced = fSku.trim();
		fCat = (sp.get('cat') ?? '').split(',').map((value) => value.trim()).filter(Boolean);
		const status = sp.get('status');
		fStatus = status === 'active' || status === 'draft' ? status : 'all';
		const sort = sp.get('sort');
		const mapped = sort ? SORT_FROM_API[sort] : null;
		if (mapped) {
			sortKey = mapped.key;
			sortDir = mapped.dir;
		}
		const p = Number(sp.get('page') ?? 1);
		currentPage = Number.isInteger(p) && p > 0 ? p : 1;
		const l = Number(sp.get('limit') ?? 10);
		pageSize = (PAGE_SIZES.includes(l as 10 | 25 | 50 | 100) ? l : 10) as 10 | 25 | 50 | 100;
	}

	afterNavigate(() => syncFromUrl());

	$effect(() => {
		if (!productsQuery.isPending && items.length === 0 && currentPage > 1 && total > 0) {
			currentPage = 1;
			void applyFilters();
		}
	});

	$effect(() => {
		if (currentPage < pageCount && authed && canRead) {
			const next = { ...params, page: currentPage + 1 };
			queryClient.prefetchQuery({
				queryKey: qk.products(next),
				staleTime: 30_000,
				queryFn: async ({ signal }) => {
					const p = new URLSearchParams();
					p.set('page', String(next.page));
					p.set('limit', String(next.limit));
					p.set('sort', next.sort as string);
					p.set('status', next.status);
					if (next.name) p.set('name', next.name as string);
					if (next.sku) p.set('sku', next.sku as string);
					if (next.cat.length) p.set('cat', next.cat.join(','));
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
		syncFromUrl();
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
		deleting = true;
		try {
			const res = await adminSession.api(`/api/admin/products/${slug}`, { method: 'DELETE' });
			if (!res.ok) {
				errorMsg = apiError(await res.json());
				return;
			}
			confirming = null;
			selected = selected.filter((id) => id !== (items.find((item) => item.slug === slug)?.id ?? -1));
			toast.success(t().admin.saved);
			queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
			queryClient.invalidateQueries({ queryKey: ['products'] });
		} catch {
			errorMsg = t().admin.loadFail;
		} finally {
			deleting = false;
		}
	}

	function toggleAll(checked: boolean) {
		selected = checked ? items.map((item) => item.id) : [];
	}

	function toggleOne(id: number, checked: boolean) {
		selected = checked ? [...selected, id] : selected.filter((item) => item !== id);
	}

	async function bulkRemove() {
		bulkError = '';
		bulkDeleting = true;
		const targets = items.filter((item) => selected.includes(item.id));
		const remaining = new Set(selected);
		const failures: string[] = [];
		try {
			for (const product of targets) {
				try {
					const res = await adminSession.api(`/api/admin/products/${product.slug}`, { method: 'DELETE' });
					if (res.ok) remaining.delete(product.id);
					else failures.push(product.name);
				} catch {
					failures.push(product.name);
				}
			}
			selected = [...remaining];
			if (failures.length) {
				bulkError = `${t().admin.bulkDeleteFailed} ${failures.join(', ')}`;
				return;
			}
			bulkConfirm = false;
			selected = [];
			toast.success(t().admin.saved);
			queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
			queryClient.invalidateQueries({ queryKey: ['products'] });
		} finally {
			bulkDeleting = false;
		}
	}

	async function applyFilters(replace = false) {		if (textDebounce) { clearTimeout(textDebounce); textDebounce = null; }
		fNameDebounced = fName.trim();
		fSkuDebounced = fSku.trim();
		await goto(currentSearchHref(), { replaceState: replace, noScroll: true, keepFocus: true });
	}

	function toggleSort(key: SortKey) {
		if (sortKey === key) {
			sortDir = sortDir === 'asc' ? 'desc' : 'asc';
		} else {
			sortKey = key;
			sortDir = SORT_API[key].default;
		}
		currentPage = 1;
		void applyFilters();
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
		const pad = (n: number) => String(n).padStart(2, '0');
		return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
	}

	async function setPage(p: number) {
		const next = Math.max(1, Math.min(pageCount, p));
		if (next === currentPage) return;
		currentPage = next;
		await applyFilters();
	}

	async function setPageSize(s: number) {
		pageSize = (s as 10 | 25 | 50 | 100);
		currentPage = 1;
		await applyFilters();
	}

	function resetFilters() {
		fName = '';
		fSku = '';
		fNameDebounced = '';
		fSkuDebounced = '';
		fCat = [];
		fStatus = 'all';
		currentPage = 1;
		void applyFilters();
	}

	let textDebounce: ReturnType<typeof setTimeout> | null = null;
	function onSearchInput() {
		if (textDebounce) clearTimeout(textDebounce);
		textDebounce = setTimeout(() => void applyFilters(true), 1000);
	}

	function toggleColumn(key: keyof typeof show) {
		show = { ...show, [key]: !show[key] };
	}
</script>

<svelte:head><title>{t().admin.productsTitle} — Admin</title></svelte:head>

<div class="w-full space-y-4 px-4 py-6 lg:px-8">
	<AdminPageHeader title={t().admin.productsTitle}>
		{#if canWrite}
			<Button href={localize('/admin/products/new', locale.current)}>
				<Plus class="size-4" />
				{t().admin.newItem}
			</Button>
		{/if}
	</AdminPageHeader>

	{#if displayError}
		<p class="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{displayError}</p>
	{/if}

	{#if !canRead}
		<AdminEmptyState title={t().admin.noAccess} />
	{:else}
		<div class="flex items-center justify-between gap-2">
			<div class="flex flex-1 flex-col items-start gap-2 sm:flex-row sm:items-center">
				<div class="relative w-full sm:w-40 lg:w-64">
					<Search class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
					<Input
						bind:value={fName}
						oninput={onSearchInput}
						placeholder={t().admin.search}
						class="h-8 w-full pl-8"
					/>
				</div>
				<Input
					bind:value={fSku}
					oninput={onSearchInput}
					placeholder={t().admin.sku}
					class="h-8 w-full sm:w-28"
				/>
				<div class="flex flex-wrap gap-2">
					<AdminMultiFacetedFilter
						title={t().admin.categoryCol}
						values={fCat}
						options={cats.map((c) => ({ value: c.slug, label: c.name }))}
						onChange={(values) => {
							fCat = values;
							currentPage = 1;
							void applyFilters();
						}}
					/>
					<AdminFacetedFilter
						title={t().admin.statusCol}
						value={fStatus === 'all' ? '' : fStatus}
						allLabel={t().admin.statusAll}
						options={[
							{ value: 'active', label: t().admin.active },
							{ value: 'draft', label: t().admin.draft }
						]}
						onChange={(value) => {
							fStatus = value || 'all';
							currentPage = 1;
							void applyFilters();
						}}
					/>
				</div>
				{#if activeFilterCount > 0}
					<Button variant="ghost" size="sm" class="h-8 px-2" onclick={resetFilters}>
						<X class="size-4" />
						{t().admin.resetFilters}
					</Button>
				{/if}
				{#if isFetching && !loading}
					<span class="text-xs text-muted-foreground">{t().admin.updating}</span>
				{/if}
			</div>
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button {...props} variant="outline" size="sm" class="h-8 gap-2">
							<Settings2 class="size-4" />
							{t().admin.view}
						</Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" class="w-40">
					<DropdownMenu.Item onSelect={() => toggleColumn('sku')} class="gap-2">
						<span class="flex size-4 items-center justify-center">{#if show.sku}<Check class="size-4" />{/if}</span>
						{t().admin.sku}
					</DropdownMenu.Item>
					<DropdownMenu.Item onSelect={() => toggleColumn('category')} class="gap-2">
						<span class="flex size-4 items-center justify-center">{#if show.category}<Check class="size-4" />{/if}</span>
						{t().admin.categoryCol}
					</DropdownMenu.Item>
					<DropdownMenu.Item onSelect={() => toggleColumn('price')} class="gap-2">
						<span class="flex size-4 items-center justify-center">{#if show.price}<Check class="size-4" />{/if}</span>
						{t().admin.price}
					</DropdownMenu.Item>
					<DropdownMenu.Item onSelect={() => toggleColumn('status')} class="gap-2">
						<span class="flex size-4 items-center justify-center">{#if show.status}<Check class="size-4" />{/if}</span>
						{t().admin.statusCol}
					</DropdownMenu.Item>
					<DropdownMenu.Item onSelect={() => toggleColumn('updated')} class="gap-2">
						<span class="flex size-4 items-center justify-center">{#if show.updated}<Check class="size-4" />{/if}</span>
						{t().admin.updatedCol}
					</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</div>

		{#if canWrite && selected.length > 0}
			<div class="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-band/50 px-3 py-2">
				<span class="text-sm font-medium">{selected.length} {t().admin.selected}</span>
				<div class="flex items-center gap-2">
					<Button
						variant="destructive"
						size="sm"
						onclick={() => {
							bulkError = '';
							bulkConfirm = true;
						}}
					>
						<Trash2 class="size-4" />
						{t().admin.deleteSelected}
					</Button>
					<Button variant="ghost" size="sm" onclick={() => (selected = [])}>{t().admin.clear}</Button>
				</div>
			</div>
		{/if}

		<div class="overflow-hidden rounded-md border">
			<div class="overflow-x-auto">
				<Table.Root class="min-w-[760px]">
					<Table.Header>
						<Table.Row>
							{#if canWrite}
								<Table.Head class="w-10 pr-0">
									<Checkbox
										checked={allSelected}
										indeterminate={someSelected}
										onCheckedChange={(checked) => toggleAll(checked === true)}
										aria-label={t().admin.selectAll}
									/>
								</Table.Head>
							{/if}
							<Table.Head aria-sort={ariaSort('name')}>
								<button
									type="button"
									onclick={() => toggleSort('name')}
									aria-label={sortLabel('name', t().admin.productName)}
									class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'name' ? 'text-foreground' : ''}"
								>
									{t().admin.productName}
									<span class="text-[10px] {sortKey === 'name' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('name')}</span>
								</button>
							</Table.Head>
							{#if show.price}
								<Table.Head aria-sort={ariaSort('price')}>
									<button
										type="button"
										onclick={() => toggleSort('price')}
										aria-label={sortLabel('price', t().admin.price)}
										class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'price' ? 'text-foreground' : ''}"
									>
										{t().admin.price}
										<span class="text-[10px] {sortKey === 'price' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('price')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if show.status}
								<Table.Head aria-sort={ariaSort('status')}>
									<button
										type="button"
										onclick={() => toggleSort('status')}
										aria-label={sortLabel('status', t().admin.statusCol)}
										class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'status' ? 'text-foreground' : ''}"
									>
										{t().admin.statusCol}
										<span class="text-[10px] {sortKey === 'status' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('status')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if show.updated}
								<Table.Head aria-sort={ariaSort('updated')}>
									<button
										type="button"
										onclick={() => toggleSort('updated')}
										aria-label={sortLabel('updated', t().admin.updatedCol)}
										class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'updated' ? 'text-foreground' : ''}"
									>
										{t().admin.updatedCol}
										<span class="text-[10px] {sortKey === 'updated' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('updated')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if canWrite}
								<Table.Head class="w-12 text-right">{t().admin.actions}</Table.Head>
							{/if}
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#if loading}
							<Table.Row>
								<Table.Cell colspan={columnCount} class="h-24 text-center text-muted-foreground">…</Table.Cell>
							</Table.Row>
						{:else if items.length === 0}
							<Table.Row>
								<Table.Cell colspan={columnCount} class="h-24 text-center text-muted-foreground">{t().admin.noResults}</Table.Cell>
							</Table.Row>
						{:else}
							{#each items as p (p.id)}
								<Table.Row>
									{#if canWrite}
										<Table.Cell class="pr-0">
											<Checkbox
												checked={selected.includes(p.id)}
												onCheckedChange={(checked) => toggleOne(p.id, checked === true)}
												aria-label={p.name}
											/>
										</Table.Cell>
									{/if}
									<Table.Cell>
										<span class="flex items-center gap-3">
											{#if p.image?.url}
												<button type="button" onclick={() => preview.open(p.image!.url, p.name)} aria-label={p.name} class="shrink-0 rounded-md transition hover:opacity-90">
													<img src={p.image.url} alt="" class="h-10 w-14 rounded-md border object-cover" loading="lazy" />
												</button>
											{:else}
												<span class="flex h-10 w-14 shrink-0 items-center justify-center rounded-md border bg-band text-muted-foreground" aria-hidden="true">
													<ImageIcon class="size-4" />
												</span>
											{/if}
											<span class="min-w-0">
												<a href={localize(`/products/${p.slug}`, locale.current)} target="_blank" rel="noreferrer" class="block max-w-[26rem] truncate font-medium transition hover:text-primary" title={p.name}>{p.name}</a>
												{#if show.sku}
													<span class="block truncate font-mono text-xs text-muted-foreground">SKU: {p.sku ?? '—'}</span>
												{/if}
												{#if show.category}
													<span class="block truncate text-xs text-muted-foreground">{t().admin.categoryCol}: {cats.find((c) => c.id === p.categoryId)?.name ?? '—'}</span>
												{/if}
											</span>
										</span>
									</Table.Cell>
									{#if show.price}
										<Table.Cell class="font-medium">{p.price.toLocaleString('id-ID')}</Table.Cell>
									{/if}
									{#if show.status}
										<Table.Cell>
											<AdminStatusBadge
												status={p.status === 'active' ? 'active' : 'draft'}
												label={p.status === 'active' ? t().admin.active : t().admin.draft}
											/>
										</Table.Cell>
									{/if}
									{#if show.updated}
										<Table.Cell class="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(p.updatedAt ?? p.createdAt ?? null)}</Table.Cell>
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
												<DropdownMenu.Item onSelect={() => goto(localize(`/admin/products/${p.slug}/edit`, locale.current))}>
													<Pencil class="size-4" />
													{t().admin.editItem}
												</DropdownMenu.Item>
												<DropdownMenu.Item
													variant="destructive"
													onSelect={() => {
														errorMsg = '';
														confirming = p;
													}}
												>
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
		</div>

		<AdminPagination
			total={total}
			page={currentPage}
			pageCount={pageCount}
			pageSize={pageSize}
			onPage={(p) => void setPage(p)}
			onPageSize={(s) => void setPageSize(s)}
		/>
	{/if}
</div>

<AdminConfirmDialog
	open={confirming !== null}
	title={t().admin.confirmDeleteProduct}
	description={confirming ? confirming.name : ''}
	confirmLabel={t().admin.yesDelete}
	cancelLabel={t().admin.cancel}
	busy={deleting}
	error={errorMsg}
	onOpenChange={(open) => {
		if (!open) {
			confirming = null;
			errorMsg = '';
		}
	}}
	onConfirm={() => confirming && void remove(confirming.slug)}
/>

<AdminConfirmDialog
	open={bulkConfirm}
	title={t().admin.confirmDeleteProducts}
	description={`${selected.length} ${t().admin.selected}`}
	confirmLabel={t().admin.yesDelete}
	cancelLabel={t().admin.cancel}
	busy={bulkDeleting}
	error={bulkError}
	onOpenChange={(open) => {
		if (!open) {
			bulkConfirm = false;
			bulkError = '';
		}
	}}
	onConfirm={() => void bulkRemove()}
/>

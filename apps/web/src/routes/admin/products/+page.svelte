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
	import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
	import AdminFilterBar from '$lib/components/admin/AdminFilterBar.svelte';
	import AdminTableCard from '$lib/components/admin/AdminTableCard.svelte';
	import AdminRecordList from '$lib/components/admin/AdminRecordList.svelte';
	import AdminPagination from '$lib/components/admin/AdminPagination.svelte';
	import AdminEmptyState from '$lib/components/admin/AdminEmptyState.svelte';
	import AdminStatusBadge from '$lib/components/admin/AdminStatusBadge.svelte';
	import AdminConfirmDialog from '$lib/components/admin/AdminConfirmDialog.svelte';
	import * as Table from '$lib/components/ui/table/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import * as Card from '$lib/components/ui/card/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import Plus from '@lucide/svelte/icons/plus';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import ImageIcon from '@lucide/svelte/icons/image';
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
	let fName = $state('');
	let fSku = $state('');
	let fNameDebounced = $state('');
	let fSkuDebounced = $state('');
	let fCat = $state('');
	let fStatus = $state('all');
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
		deleting = true;
		try {
			const res = await adminSession.api(`/api/admin/products/${slug}`, { method: 'DELETE' });
			if (!res.ok) {
				errorMsg = apiError(await res.json());
				return;
			}
			confirming = null;
			toast.success(t().admin.saved);
			queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
			queryClient.invalidateQueries({ queryKey: ['products'] });
		} catch {
			errorMsg = t().admin.loadFail;
		} finally {
			deleting = false;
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

<div class="space-y-4 p-4 lg:p-6">
	<AdminPageHeader title={t().admin.productsTitle}>
		{#if canView}
			<Button href={localize('/admin/products/new', locale.current)}>
				<Plus class="size-4" />
				{t().admin.newItem}
			</Button>
		{/if}
	</AdminPageHeader>

	{#if displayError}
		<p class="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{displayError}</p>
	{/if}
	{#if isFetching && !loading}
		<p class="text-xs text-muted">Updating…</p>
	{/if}

	{#if !canView}
		<AdminEmptyState title={t().admin.noAccess} />
	{:else}
		<AdminFilterBar activeCount={activeFilterCount} onReset={resetFilters} onApply={applyFilters}>
			<label class="grid gap-1.5">
				<span class="text-xs font-medium text-muted">{t().admin.productName}</span>
				<Input bind:value={fName} oninput={onSearchInput} placeholder={t().admin.productName} />
			</label>
			<label class="grid gap-1.5">
				<span class="text-xs font-medium text-muted">{t().admin.sku}</span>
				<Input bind:value={fSku} oninput={onSearchInput} placeholder={t().admin.sku} />
			</label>
			<label class="grid gap-1.5">
				<span class="text-xs font-medium text-muted">{t().admin.categoryCol}</span>
				<select
					bind:value={fCat}
					onchange={() => void applyFilters()}
					class="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm"
				>
					<option value="">{t().admin.allCategories}</option>
					{#each cats as c (c.id)}<option value={c.slug}>{c.name}</option>{/each}
				</select>
			</label>
			<label class="grid gap-1.5">
				<span class="text-xs font-medium text-muted">{t().admin.statusCol}</span>
				<select
					bind:value={fStatus}
					onchange={() => void applyFilters()}
					class="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm"
				>
					<option value="all">{t().admin.statusAll}</option>
					<option value="active">{t().admin.active}</option>
					<option value="draft">{t().admin.draft}</option>
				</select>
			</label>
		</AdminFilterBar>

		{#if loading}
			<div class="rounded-xl border bg-card p-6 text-sm text-muted">…</div>
		{:else if items.length === 0}
			<AdminEmptyState title={t().admin.noResults} />
		{:else}
			<div class="hidden md:block">
				<AdminTableCard>
					{#snippet toolbar()}
						<div class="flex items-center justify-between gap-2 text-xs text-muted">
							<span>{items.length} / {total}</span>
							{#if isFetching}<span>Updating…</span>{/if}
						</div>
					{/snippet}
					<Table.Root>
						<Table.Header>
							<Table.Row>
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
								<Table.Head aria-sort={ariaSort('price')}>
									<button
										type="button"
										onclick={() => toggleSort('price')}
										aria-label={sortLabel('price', t().admin.priceIdr)}
										class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'price' ? 'text-foreground' : ''}"
									>
										{t().admin.priceIdr}
										<span class="text-[10px] {sortKey === 'price' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('price')}</span>
									</button>
								</Table.Head>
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
								<Table.Head class="w-12">{t().admin.actions}</Table.Head>
							</Table.Row>
						</Table.Header>
						<Table.Body>
							{#each items as p (p.id)}
								<Table.Row>
									<Table.Cell>
										<span class="flex items-center gap-3">
											{#if p.image?.url}
												<button type="button" onclick={() => preview.open(p.image!.url, p.name)} aria-label={p.name} class="shrink-0 rounded-lg transition hover:opacity-90">
													<img src={p.image.url} alt="" class="h-10 w-14 rounded-lg border object-cover" loading="lazy" />
												</button>
											{:else}
												<span class="flex h-10 w-14 shrink-0 items-center justify-center rounded-lg border bg-band text-muted" aria-hidden="true">
													<ImageIcon class="size-4" />
												</span>
											{/if}
											<span class="min-w-0">
												<a href={localize(`/products/${p.slug}`, locale.current)} target="_blank" rel="noreferrer" class="block max-w-[26rem] truncate font-medium transition hover:text-primary" title={p.name}>{p.name}</a>
												<span class="block truncate font-mono text-xs text-muted">SKU: {p.sku ?? '—'}</span>
												<span class="block truncate text-xs text-muted">{t().admin.categoryCol}: {cats.find((c) => c.id === p.categoryId)?.name ?? '—'}</span>
											</span>
										</span>
									</Table.Cell>
									<Table.Cell class="font-medium">{p.price.toLocaleString('id-ID')}</Table.Cell>
									<Table.Cell>
										<AdminStatusBadge
											status={p.status === 'active' ? 'active' : 'draft'}
											label={p.status === 'active' ? t().admin.active : t().admin.draft}
										/>
									</Table.Cell>
									<Table.Cell class="whitespace-nowrap text-xs text-muted">{formatDateTime(p.updatedAt ?? p.createdAt ?? null)}</Table.Cell>
									<Table.Cell>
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
												<DropdownMenu.Item variant="destructive" onSelect={() => (confirming = p)}>
													<Trash2 class="size-4" />
													{t().admin.delete}
												</DropdownMenu.Item>
											</DropdownMenu.Content>
										</DropdownMenu.Root>
									</Table.Cell>
								</Table.Row>
							{/each}
						</Table.Body>
					</Table.Root>
				</AdminTableCard>
			</div>

			<AdminRecordList items={items}>
				{#snippet children(p)}
					<Card.Root class="p-3">
						<div class="flex gap-3">
							{#if p.image?.url}
								<button type="button" onclick={() => preview.open(p.image!.url, p.name)} aria-label={p.name} class="shrink-0 self-start rounded-lg transition hover:opacity-90">
									<img src={p.image.url} alt="" class="h-16 w-20 rounded-lg border object-cover" loading="lazy" />
								</button>
							{:else}
								<span class="flex h-16 w-20 shrink-0 items-center justify-center rounded-lg border bg-band text-muted" aria-hidden="true">
									<ImageIcon class="size-5" />
								</span>
							{/if}
							<div class="min-w-0 flex-1">
								<div class="flex items-start justify-between gap-2">
									<a href={localize(`/products/${p.slug}`, locale.current)} target="_blank" rel="noreferrer" class="min-w-0 truncate font-medium hover:text-primary">{p.name}</a>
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
											<DropdownMenu.Item variant="destructive" onSelect={() => (confirming = p)}>
												<Trash2 class="size-4" />
												{t().admin.delete}
											</DropdownMenu.Item>
										</DropdownMenu.Content>
									</DropdownMenu.Root>
								</div>
								<p class="truncate font-mono text-xs text-muted">SKU: {p.sku ?? '—'}</p>
								<p class="truncate text-xs text-muted">{t().admin.categoryCol}: {cats.find((c) => c.id === p.categoryId)?.name ?? '—'}</p>
								<div class="mt-2 flex items-center justify-between gap-2">
									<span class="font-medium">{p.price.toLocaleString('id-ID')}</span>
									<AdminStatusBadge
										status={p.status === 'active' ? 'active' : 'draft'}
										label={p.status === 'active' ? t().admin.active : t().admin.draft}
									/>
								</div>
								<p class="mt-1 text-xs text-muted">{formatDateTime(p.updatedAt ?? p.createdAt ?? null)}</p>
							</div>
						</div>
					</Card.Root>
				{/snippet}
			</AdminRecordList>

			<AdminPagination
				total={total}
				page={currentPage}
				pageCount={pageCount}
				pageSize={pageSize}
				onPage={(p) => void setPage(p)}
				onPageSize={(s) => void setPageSize(s)}
			/>
		{/if}
	{/if}
</div>

<AdminConfirmDialog
	open={confirming !== null}
	title={t().admin.confirmDeleteProduct}
	confirmLabel={t().admin.yesDelete}
	cancelLabel={t().admin.cancel}
	busy={deleting}
	onOpenChange={(open) => {
		if (!open) confirming = null;
	}}
	onConfirm={() => confirming && void remove(confirming.slug)}
/>

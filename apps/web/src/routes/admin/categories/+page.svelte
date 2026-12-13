<script lang="ts">
	import { t, locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { adminSession } from '$lib/admin-session.svelte';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { PAGE_SIZES, readIntParam, readStringParam, buildSearch } from '$lib/admin-pagination';
	import { createQuery, keepPreviousData, useQueryClient } from '@tanstack/svelte-query';
	import { fetchJson } from '$lib/queries/fetcher';
	import { qk } from '$lib/queries/keys';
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
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { toast } from 'svelte-sonner';

	type CatRow = { id: number; slug: string; name: string; status: string; products: number };

	let confirming = $state<CatRow | null>(null);
	let deleting = $state(false);
	let selected = $state<number[]>([]);
	let bulkConfirm = $state(false);
	let bulkDeleting = $state(false);
	let bulkError = $state('');
	let fSlug = $state('');
	let fName = $state('');
	let fSlugDebounced = $state('');
	let fNameDebounced = $state('');
	let fStatus = $state('all');
	let errorMsg = $state('');

	type SortKey = 'slug' | 'name' | 'products' | 'status';
	const SORT_API: Record<SortKey, { asc: string; desc: string; default: 'asc' | 'desc' }> = {
		slug: { asc: 'slug_asc', desc: 'slug_desc', default: 'asc' },
		name: { asc: 'name_asc', desc: 'name_desc', default: 'asc' },
		products: { asc: 'products_asc', desc: 'products_desc', default: 'desc' },
		status: { asc: 'status_asc', desc: 'status_desc', default: 'asc' }
	};
	const SORT_FROM_API: Record<string, { key: SortKey; dir: 'asc' | 'desc' }> = {};
	for (const [k, v] of Object.entries(SORT_API)) {
		SORT_FROM_API[v.asc] = { key: k as SortKey, dir: 'asc' };
		SORT_FROM_API[v.desc] = { key: k as SortKey, dir: 'desc' };
	}
	let sortKey = $state<SortKey>('name');
	let sortDir = $state<'asc' | 'desc'>('asc');
	let currentPage = $state(1);
	let pageSize = $state<10 | 25 | 50 | 100>(10);
	let authed = $state(false);
	let show = $state({ slug: true, name: true, products: true, status: true });

	const canView = $derived(adminSession.can('categories.write'));

	function currentSortApi(): string {
		const m = SORT_API[sortKey];
		return sortDir === 'asc' ? m.asc : m.desc;
	}

	function currentSearchHref(): string {
		return buildSearch({
			page: currentPage,
			limit: pageSize,
			sort: currentSortApi(),
			slug: fSlugDebounced,
			name: fNameDebounced,
			status: fStatus
		});
	}

	function syncUrl(href: string) {
		if (typeof history !== 'undefined') history.replaceState(history.state, '', href);
	}

	const queryClient = useQueryClient();
	const params = $derived({
		page: currentPage,
		limit: pageSize,
		sort: currentSortApi(),
		slug: fSlugDebounced,
		name: fNameDebounced,
		status: fStatus
	});

	const categoriesQuery = createQuery(() => ({
		queryKey: qk.categories(params),
		enabled: authed && canView,
		placeholderData: keepPreviousData,
		staleTime: 45_000,
		gcTime: 10 * 60_000,
		queryFn: async ({ signal }) => {
			const p = new URLSearchParams();
			p.set('page', String(params.page));
			p.set('limit', String(params.limit));
			p.set('sort', params.sort as string);
			if (params.slug) p.set('slug', params.slug as string);
			if (params.name) p.set('name', params.name as string);
			if (params.status !== 'all') p.set('status', params.status as string);
			return fetchJson<{ data: CatRow[]; meta: { total: number } }>(`/api/admin/categories?${p.toString()}`, { signal });
		}
	}));

	const items = $derived(categoriesQuery.data?.data ?? []);
	const total = $derived(categoriesQuery.data?.meta.total ?? 0);
	const pageCount = $derived(Math.max(1, Math.ceil(total / pageSize)));
	const loading = $derived(categoriesQuery.isPending);
	const isFetching = $derived(categoriesQuery.isFetching);
	const queryError = $derived(categoriesQuery.error ? t().admin.loadFail : '');
	const displayError = $derived(errorMsg || queryError);
	const activeFilterCount = $derived((fSlug.trim() ? 1 : 0) + (fName.trim() ? 1 : 0) + (fStatus !== 'all' ? 1 : 0));
	const showCount = $derived([show.slug, show.name, show.products, show.status].filter(Boolean).length);
	const colCount = $derived(2 + showCount);
	function toggleColumn(key: keyof typeof show) {
		show = { ...show, [key]: !show[key] };
	}
	const allSelected = $derived(items.length > 0 && items.every((c) => selected.includes(c.id)));
	const someSelected = $derived(selected.length > 0 && !allSelected);

	$effect(() => {
		params;
		selected = [];
	});

	$effect(() => {
		if (!categoriesQuery.isPending && items.length === 0 && currentPage > 1 && total > 0) {
			currentPage = 1;
			syncUrl(buildSearch({ page: 1, limit: pageSize, sort: currentSortApi(), slug: fSlugDebounced, name: fNameDebounced, status: fStatus }));
		}
	});

	$effect(() => {
		if (currentPage < pageCount && authed && canView) {
			const next = { ...params, page: currentPage + 1 };
			queryClient.prefetchQuery({
				queryKey: qk.categories(next),
				staleTime: 45_000,
				queryFn: async ({ signal }) => {
					const p = new URLSearchParams();
					p.set('page', String(next.page));
					p.set('limit', String(next.limit));
					p.set('sort', next.sort as string);
					if (next.slug) p.set('slug', next.slug as string);
					if (next.name) p.set('name', next.name as string);
					if (next.status !== 'all') p.set('status', next.status as string);
					return fetchJson<{ data: CatRow[]; meta: { total: number } }>(`/api/admin/categories?${p.toString()}`, { signal });
				}
			});
		}
	});

	onMount(async () => {
		adminSession.init();
		if (adminSession.user) authed = true;
		else authed = await adminSession.refresh();
		if (!authed) return;
		const slugParam = readStringParam('slug');
		if (slugParam) fSlug = slugParam;
		const nameParam = readStringParam('name');
		if (nameParam) fName = nameParam;
		fSlugDebounced = fSlug.trim();
		fNameDebounced = fName.trim();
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
		if (e.includes('used by products')) return t().admin.categoryDeleteBlocked;
		return e || t().admin.loadFail;
	}

	async function remove(slug: string) {
		errorMsg = '';
		deleting = true;
		try {
			const res = await adminSession.api(`/api/admin/categories/${slug}`, { method: 'DELETE' });
			if (!res.ok) {
				errorMsg = apiError(await res.json());
				return;
			}
			confirming = null;
			selected = selected.filter((id) => id !== (items.find((item) => item.slug === slug)?.id ?? -1));
			toast.success(t().admin.saved);
			queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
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
			for (const category of targets) {
				try {
					const res = await adminSession.api(`/api/admin/categories/${category.slug}`, { method: 'DELETE' });
					if (res.ok) remaining.delete(category.id);
					else failures.push(category.name);
				} catch {
					failures.push(category.name);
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
			queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
		} finally {
			bulkDeleting = false;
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
		syncUrl(currentSearchHref());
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

	function setPage(p: number) {
		const next = Math.max(1, Math.min(pageCount, p));
		if (next === currentPage) return;
		currentPage = next;
		syncUrl(currentSearchHref());
	}

	function setPageSize(s: number) {
		pageSize = (s as 10 | 25 | 50 | 100);
		currentPage = 1;
		syncUrl(currentSearchHref());
	}

	function applyFilters() {
		if (textDebounce) { clearTimeout(textDebounce); textDebounce = null; }
		fSlugDebounced = fSlug.trim();
		fNameDebounced = fName.trim();
		currentPage = 1;
		syncUrl(currentSearchHref());
	}

	function resetFilters() {
		fSlug = '';
		fName = '';
		fSlugDebounced = '';
		fNameDebounced = '';
		fStatus = 'all';
		applyFilters();
	}

	let textDebounce: ReturnType<typeof setTimeout> | null = null;
	function onSearchInput() {
		if (textDebounce) clearTimeout(textDebounce);
		textDebounce = setTimeout(() => void applyFilters(), 1000);
	}
</script>

<svelte:head><title>{t().admin.categoriesTitle} — Admin</title></svelte:head>

<div class="w-full space-y-4 px-4 py-6 lg:px-8" class:pb-24={selected.length > 0}>
	<AdminPageHeader title={t().admin.categoriesTitle}>
		<Button href={localize('/admin/categories/new', locale.current)}>
			<Plus class="size-4" />
			{t().admin.newItem}
		</Button>
	</AdminPageHeader>

	{#if displayError}
		<p class="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{displayError}</p>
	{/if}

	{#if !canView}
		<AdminEmptyState title={t().admin.noAccess} />
	{:else}
		<AdminTableToolbar isFiltered={activeFilterCount > 0} onReset={resetFilters}>
			<Input bind:value={fSlug} oninput={onSearchInput} placeholder={t().admin.roleSlug} class="h-8 w-full sm:w-36" />
			<Input bind:value={fName} oninput={onSearchInput} placeholder={t().admin.categoryName} class="h-8 w-full sm:w-48" />
			<AdminFacetedFilter
				title={t().admin.statusCol}
				values={fStatus === 'all' ? [] : [fStatus]}
				multiple={false}
				options={[
					{ value: 'active', label: t().admin.active },
					{ value: 'draft', label: t().admin.draft }
				]}
				onChange={(values) => {
					fStatus = values[0] ?? 'all';
					applyFilters();
				}}
			/>
			{#if isFetching && !loading}
				<span class="text-xs text-muted-foreground">{t().admin.updating}</span>
			{/if}
			{#snippet actions()}
				<AdminViewOptions
					columns={[
						{ key: 'slug', label: t().admin.roleSlug },
						{ key: 'name', label: t().admin.categoryName },
						{ key: 'products', label: t().admin.usedBy },
						{ key: 'status', label: t().admin.statusCol }
					]}
					show={show}
					onToggle={(key) => toggleColumn(key as keyof typeof show)}
				/>
			{/snippet}
		</AdminTableToolbar>

		<div class="overflow-hidden rounded-md border">
			<div class="overflow-x-auto">
				<Table.Root class="min-w-[720px]">
					<Table.Header>
						<Table.Row>
							<Table.Head class="w-10 pr-0">
								<Checkbox
									checked={allSelected}
									indeterminate={someSelected}
									onCheckedChange={(checked) => toggleAll(checked === true)}
									aria-label={t().admin.selectAll}
								/>
							</Table.Head>
							{#if show.slug}
								<Table.Head aria-sort={ariaSort('slug')}>
									<button type="button" onclick={() => toggleSort('slug')} aria-label={sortLabel('slug', t().admin.roleSlug)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'slug' ? 'text-foreground' : ''}">
										{t().admin.roleSlug}
										<span class="text-[10px] {sortKey === 'slug' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('slug')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if show.name}
								<Table.Head aria-sort={ariaSort('name')}>
									<button type="button" onclick={() => toggleSort('name')} aria-label={sortLabel('name', t().admin.categoryName)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'name' ? 'text-foreground' : ''}">
										{t().admin.categoryName}
										<span class="text-[10px] {sortKey === 'name' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('name')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if show.products}
								<Table.Head class="text-right" aria-sort={ariaSort('products')}>
									<button type="button" onclick={() => toggleSort('products')} aria-label={sortLabel('products', t().admin.usedBy)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'products' ? 'text-foreground' : ''}">
										{t().admin.usedBy}
										<span class="text-[10px] {sortKey === 'products' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('products')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if show.status}
								<Table.Head aria-sort={ariaSort('status')}>
									<button type="button" onclick={() => toggleSort('status')} aria-label={sortLabel('status', t().admin.statusCol)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'status' ? 'text-foreground' : ''}">
										{t().admin.statusCol}
										<span class="text-[10px] {sortKey === 'status' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('status')}</span>
									</button>
								</Table.Head>
							{/if}
							<Table.Head class="w-12 text-right">{t().admin.actions}</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#if loading}
							<Table.Row><Table.Cell colspan={colCount} class="h-24 text-center text-muted-foreground">…</Table.Cell></Table.Row>
						{:else if items.length === 0}
							<Table.Row><Table.Cell colspan={colCount} class="h-24 text-center text-muted-foreground">{t().admin.noResults}</Table.Cell></Table.Row>
						{:else}
							{#each items as c (c.id)}
								<Table.Row>
									<Table.Cell class="pr-0">
										<Checkbox checked={selected.includes(c.id)} onCheckedChange={(checked) => toggleOne(c.id, checked === true)} aria-label={c.name} />
									</Table.Cell>
									{#if show.slug}<Table.Cell class="font-mono text-xs font-medium">{c.slug}</Table.Cell>{/if}
									{#if show.name}<Table.Cell>{c.name}</Table.Cell>{/if}
									{#if show.products}<Table.Cell class="text-right font-medium">{c.products}</Table.Cell>{/if}
									{#if show.status}
										<Table.Cell>
											<AdminStatusBadge status={c.status} label={c.status === 'active' ? t().admin.active : t().admin.draft} />
										</Table.Cell>
									{/if}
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
												<DropdownMenu.Item onSelect={() => goto(localize(`/admin/categories/${c.slug}/edit`, locale.current))}>
													<Pencil class="size-4" />
													{t().admin.editItem}
												</DropdownMenu.Item>
												<DropdownMenu.Item variant="destructive" onSelect={() => { errorMsg = ''; confirming = c; }}>
													<Trash2 class="size-4" />
													{t().admin.delete}
												</DropdownMenu.Item>
											</DropdownMenu.Content>
										</DropdownMenu.Root>
									</Table.Cell>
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
			onPage={setPage}
			onPageSize={setPageSize}
		/>
	{/if}
</div>

<AdminConfirmDialog
	open={confirming !== null}
	title={t().admin.confirmDeleteCategory}
	description={confirming ? confirming.name : ''}
	confirmLabel={t().admin.yesDelete}
	cancelLabel={t().admin.cancel}
	busy={deleting}
	error={errorMsg}
	onOpenChange={(open) => { if (!open) { confirming = null; errorMsg = ''; } }}
	onConfirm={() => confirming && void remove(confirming.slug)}
/>

<AdminConfirmDialog
	open={bulkConfirm}
	title={t().admin.confirmDeleteSelected}
	description={`${selected.length} ${t().admin.selected}`}
	confirmLabel={t().admin.yesDelete}
	cancelLabel={t().admin.cancel}
	busy={bulkDeleting}
	error={bulkError}
	onOpenChange={(open) => { if (!open) { bulkConfirm = false; bulkError = ''; } }}
	onConfirm={() => void bulkRemove()}
/>

<AdminBulkActions count={selected.length} entityName={t().admin.categoriesTitle} onClear={() => (selected = [])}>
	<Button
		variant="destructive"
		size="icon-sm"
		class="size-8"
		onclick={() => { bulkError = ''; bulkConfirm = true; }}
		aria-label={t().admin.deleteSelected}
		title={t().admin.deleteSelected}
	>
		<Trash2 class="size-4" />
	</Button>
</AdminBulkActions>

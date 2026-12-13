<script lang="ts">
	import { t, locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { adminSession } from '$lib/admin-session.svelte';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { PAGE_SIZES, readIntParam, readStringParam, buildSearch, gotoSamePage } from '$lib/admin-pagination';
	import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
	import AdminTableToolbar from '$lib/components/admin/AdminTableToolbar.svelte';
	import AdminViewOptions from '$lib/components/admin/AdminViewOptions.svelte';
	import AdminFacetedFilter from '$lib/components/admin/AdminFacetedFilter.svelte';
	import AdminPagination from '$lib/components/admin/AdminPagination.svelte';
	import AdminEmptyState from '$lib/components/admin/AdminEmptyState.svelte';
	import AdminConfirmDialog from '$lib/components/admin/AdminConfirmDialog.svelte';
	import AdminBulkActions from '$lib/components/admin/AdminBulkActions.svelte';
	import * as Table from '$lib/components/ui/table/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Checkbox } from '$lib/components/ui/checkbox/index.js';
	import Plus from '@lucide/svelte/icons/plus';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { toast } from 'svelte-sonner';

	type MenuRow = {
		id: number; location: string; labelEn: string; labelId: string;
		href: string; sort: number; visible: number;
	};

	let items = $state<MenuRow[]>([]);
	let loading = $state(true);
	let error = $state('');
	let confirming = $state<MenuRow | null>(null);
	let deleting = $state(false);
	let selected = $state<number[]>([]);
	let bulkConfirm = $state(false);
	let bulkDeleting = $state(false);
	let bulkError = $state('');
	let fLoc = $state('all');
	let fVisible = $state<'all' | 'visible' | 'hidden'>('all');
	let show = $state({ order: true, location: true, label: true, link: true, visible: true });
	const showCount = $derived([show.order, show.location, show.label, show.link, show.visible].filter(Boolean).length);
	const colCount = $derived(2 + showCount);
	function toggleColumn(key: keyof typeof show) { show = { ...show, [key]: !show[key] }; }
	let reordering = $state(false);
	let dragIndex: number | null = $state(null);
	let dropIndex: number | null = $state(null);

	let currentPage = $state(1);
	let pageSize = $state<10 | 25 | 50 | 100>(10);
	let total = $state(0);
	const pageCount = $derived(Math.max(1, Math.ceil(total / pageSize)));

	const canView = $derived(adminSession.can('content.manage'));

	const locLabel = (l: string) =>
		l === 'header' ? t().admin.headerLoc : l === 'social' ? t().admin.socialLoc : l;

	async function load() {
		loading = true;
		error = '';
		selected = [];
		const params = new URLSearchParams();
		params.set('page', String(currentPage));
		params.set('limit', String(pageSize));
		try {
			const res = await adminSession.api(`/api/admin/menus?${params.toString()}`);
			if (!res.ok) throw new Error('load');
			const data = (await res.json()) as { data: MenuRow[]; meta: { total: number } };
			const all = data.data;
			items = all
				.filter((m) => fLoc === 'all' || m.location === fLoc)
				.filter((m) => fVisible === 'all' || (fVisible === 'visible' ? m.visible === 1 : m.visible !== 1));
			total = fLoc === 'all' && fVisible === 'all' ? data.meta.total : items.length;
			if (items.length === 0 && currentPage > 1) {
				currentPage = 1;
				await gotoSamePage(buildSearch({ page: 1, limit: pageSize, loc: fLoc, visible: fVisible }));
				await load();
				return;
			}
		} catch {
			error = t().admin.loadFail;
		} finally {
			loading = false;
		}
	}

	onMount(async () => {
		adminSession.init();
		if (adminSession.user) { /* layout already cached */ } else if (!(await adminSession.refresh())) return;
		const locParam = readStringParam('loc', ['all', 'header', 'social']);
		if (locParam) fLoc = locParam;
		const visibleParam = readStringParam('visible', ['visible', 'hidden']);
		if (visibleParam) fVisible = visibleParam as 'visible' | 'hidden';
		currentPage = readIntParam('page', 1);
		pageSize = (readIntParam('limit', 10, [...PAGE_SIZES]) as 10 | 25 | 50 | 100);
		await load();
	});

	async function applyLoc(loc: string) {
		fLoc = loc;
		currentPage = 1;
		await gotoSamePage(buildSearch({ page: 1, limit: pageSize, loc, visible: fVisible }));
		await load();
	}

	async function applyVisible(visible: string) {
		fVisible = (visible as 'visible' | 'hidden') || 'all';
		currentPage = 1;
		await gotoSamePage(buildSearch({ page: 1, limit: pageSize, loc: fLoc, visible: fVisible }));
		await load();
	}

	async function resetFilters() {
		fLoc = 'all';
		fVisible = 'all';
		currentPage = 1;
		await gotoSamePage(buildSearch({ page: 1, limit: pageSize, loc: 'all', visible: 'all' }));
		await load();
	}

	async function toggleVisible(m: MenuRow) {
		error = '';
		try {
			const res = await adminSession.api(`/api/admin/menus/${m.id}`, {
				method: 'PATCH',
				body: JSON.stringify({ visible: m.visible === 1 ? false : true })
			});
			if (!res.ok) throw new Error('save');
			toast.success(t().admin.saved);
			await load();
		} catch {
			error = t().admin.loadFail;
		}
	}

	async function remove(menu: MenuRow) {
		error = '';
		deleting = true;
		try {
			const res = await adminSession.api(`/api/admin/menus/${menu.id}`, { method: 'DELETE' });
			if (!res.ok) throw new Error('delete');
			toast.success(t().admin.saved);
			confirming = null;
			await load();
		} catch {
			error = t().admin.loadFail;
		} finally {
			deleting = false;
		}
	}

	const allSelected = $derived(items.length > 0 && items.every((menu) => selected.includes(menu.id)));
	const someSelected = $derived(selected.length > 0 && !allSelected);

	function toggleAll(checked: boolean) {
		selected = checked ? items.map((menu) => menu.id) : [];
	}

	function toggleOne(id: number, checked: boolean) {
		selected = checked ? [...selected, id] : selected.filter((item) => item !== id);
	}

	async function bulkRemove() {
		bulkError = '';
		bulkDeleting = true;
		const targets = items.filter((menu) => selected.includes(menu.id));
		const remaining = new Set(selected);
		const failures: string[] = [];
		try {
			for (const menu of targets) {
				try {
					const res = await adminSession.api(`/api/admin/menus/${menu.id}`, { method: 'DELETE' });
					if (res.ok) remaining.delete(menu.id);
					else failures.push(menu.labelEn || menu.labelId || String(menu.id));
				} catch {
					failures.push(menu.labelEn || menu.labelId || String(menu.id));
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
			await load();
		} finally {
			bulkDeleting = false;
		}
	}

	// Drag reorder is only meaningful inside one location filter (All interleaves).
	const canDrag = $derived(fLoc !== 'all' && !reordering);

	/** Full id ordering of a location (source of truth, not just the visible page). */
	async function fetchLocationIds(location: string): Promise<number[]> {
		const res = await adminSession.api('/api/admin/menus?page=1&limit=100');
		if (!res.ok) throw new Error('load');
		const data = (await res.json()) as { data: MenuRow[] };
		return data.data
			.filter((m) => m.location === location)
			.sort((a, b) => a.sort - b.sort || a.id - b.id)
			.map((m) => m.id);
	}

	async function persistOrder(location: string, orderedIds: number[]) {
		reordering = true;
		error = '';
		try {
			const res = await adminSession.api('/api/admin/menus/reorder', {
				method: 'PATCH',
				body: JSON.stringify({ location, orderedIds })
			});
			if (!res.ok) throw new Error('save');
			toast.success(t().admin.saved);
		} catch {
			error = t().admin.loadFail;
		} finally {
			reordering = false;
			await load();
		}
	}

	/** Arrow reorder: swap with the nearest same-location neighbor in view direction. */
	async function moveRow(index: number, dir: -1 | 1) {
		if (reordering) return;
		const row = items[index];
		let j = index + dir;
		while (j >= 0 && j < items.length && items[j].location !== row.location) j += dir;
		if (j < 0 || j >= items.length) return;
		try {
			const ids = await fetchLocationIds(row.location);
			const a = ids.indexOf(row.id);
			const b = ids.indexOf(items[j].id);
			if (a === -1 || b === -1) throw new Error('load');
			[ids[a], ids[b]] = [ids[b], ids[a]];
			await persistOrder(row.location, ids);
		} catch {
			error = t().admin.loadFail;
			await load();
		}
	}

	function dragStart(index: number, e: DragEvent) {
		if (reordering || fLoc === 'all') {
			e.preventDefault();
			return;
		}
		dragIndex = index;
		if (e.dataTransfer) {
			e.dataTransfer.effectAllowed = 'move';
			try {
				e.dataTransfer.setData('text/plain', `menu:${index}`);
			} catch {
				// some browsers restrict setData — local state is the source of truth
			}
		}
	}

	function dragOver(index: number, e: DragEvent) {
		if (dragIndex === null || reordering) return;
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
		dropIndex = index;
	}

	function resetDrag() {
		dragIndex = null;
		dropIndex = null;
	}

	async function dropRow(index: number, e: DragEvent) {
		e.preventDefault();
		if (dragIndex === null || dragIndex === index || reordering) {
			resetDrag();
			return;
		}
		const from = dragIndex;
		resetDrag();
		const dragged = items[from];
		const target = items[index];
		if (!dragged || !target || dragged.location !== target.location) return;
		try {
			const ids = await fetchLocationIds(dragged.location);
			const without = ids.filter((id) => id !== dragged.id);
			let at = without.indexOf(target.id);
			if (at === -1) throw new Error('load');
			if (from < index) at += 1;
			without.splice(at, 0, dragged.id);
			await persistOrder(dragged.location, without);
		} catch {
			error = t().admin.loadFail;
			await load();
		}
	}

	async function setPage(p: number) {
		const next = Math.max(1, Math.min(pageCount, p));
		if (next === currentPage) return;
		currentPage = next;
		await gotoSamePage(buildSearch({ page: next, limit: pageSize, loc: fLoc, visible: fVisible }));
		await load();
	}

	async function setPageSize(s: number) {
		pageSize = (s as 10 | 25 | 50 | 100);
		currentPage = 1;
		await gotoSamePage(buildSearch({ page: 1, limit: pageSize, loc: fLoc, visible: fVisible }));
		await load();
	}
</script>

<svelte:head><title>{t().admin.menusTitle} — Admin</title></svelte:head>

<div class="w-full space-y-4 px-4 py-6 lg:px-8" class:pb-24={selected.length > 0}>
	<AdminPageHeader title={t().admin.menusTitle}>
		<Button href={localize('/admin/menus/new', locale.current)}>
			<Plus class="size-4" />
			{t().admin.newItem}
		</Button>
	</AdminPageHeader>

	{#if error}
		<p class="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
	{/if}

	{#if !canView}
		<AdminEmptyState title={t().admin.noAccess} />
	{:else}
		<AdminTableToolbar isFiltered={fLoc !== 'all' || fVisible !== 'all'} onReset={() => void resetFilters()}>
			<AdminFacetedFilter
				title={t().admin.locationCol}
				values={fLoc === 'all' ? [] : [fLoc]}
				multiple={false}
				options={[
					{ value: 'header', label: t().admin.headerLoc },
					{ value: 'social', label: t().admin.socialLoc }
				]}
				onChange={(values) => void applyLoc(values[0] ?? 'all')}
			/>
			<AdminFacetedFilter
				title={t().admin.visibility}
				values={fVisible === 'all' ? [] : [fVisible]}
				multiple={false}
				options={[
					{ value: 'visible', label: t().admin.visibleCol },
					{ value: 'hidden', label: t().admin.hidden }
				]}
				onChange={(values) => void applyVisible(values[0] ?? 'all')}
			/>
			<span class="text-xs text-muted-foreground">{fLoc === 'all' ? t().admin.menusReorderAll : t().admin.menusReorderHint}</span>
			{#if reordering}
				<span class="text-xs text-muted-foreground">…</span>
			{/if}
			{#snippet actions()}
				<AdminViewOptions
					columns={[
						{ key: 'order', label: t().admin.orderCol },
						{ key: 'location', label: t().admin.locationCol },
						{ key: 'label', label: t().admin.labelId },
						{ key: 'link', label: t().admin.linkHref },
						{ key: 'visible', label: t().admin.visibleCol }
					]}
					show={show}
					onToggle={(key) => toggleColumn(key as keyof typeof show)}
				/>
			{/snippet}
		</AdminTableToolbar>

		<div class="overflow-hidden rounded-md border">
			<div class="overflow-x-auto">
				<Table.Root class="min-w-[900px]">
					<Table.Header>
						<Table.Row>
							<Table.Head class="w-10 pr-0">
								<Checkbox checked={allSelected} indeterminate={someSelected} onCheckedChange={(checked) => toggleAll(checked === true)} aria-label={t().admin.selectAll} />
							</Table.Head>
							{#if show.order}<Table.Head class="text-right">{t().admin.orderCol}</Table.Head>{/if}
							{#if show.location}<Table.Head>{t().admin.locationCol}</Table.Head>{/if}
							{#if show.label}<Table.Head>{t().admin.labelId} / {t().admin.labelEn}</Table.Head>{/if}
							{#if show.link}<Table.Head>{t().admin.linkHref}</Table.Head>{/if}
							{#if show.visible}<Table.Head>{t().admin.visibleCol}</Table.Head>{/if}
							<Table.Head class="w-12 text-right">{t().admin.actions}</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#if loading}
							<Table.Row><Table.Cell colspan={colCount} class="h-24 text-center text-muted-foreground">…</Table.Cell></Table.Row>
						{:else if items.length === 0}
							<Table.Row><Table.Cell colspan={colCount} class="h-24 text-center text-muted-foreground">{t().admin.noResults}</Table.Cell></Table.Row>
						{:else}
							{#each items as m, i (m.id)}
								<!-- svelte-ignore a11y_no_static_element_interactions: row drag is pointer-supplementary; keyboard reorder uses the ↑/↓ buttons inside -->
								<Table.Row
									draggable={canDrag}
									ondragstart={(e) => dragStart(i, e)}
									ondragover={(e) => dragOver(i, e)}
									ondrop={(e) => dropRow(i, e)}
									ondragend={resetDrag}
									class="{dropIndex === i && dragIndex !== null ? 'bg-band ring-2 ring-inset ring-ring' : ''} {dragIndex === i ? 'opacity-50' : ''}"
								>
									<Table.Cell class="pr-0">
										<Checkbox checked={selected.includes(m.id)} onCheckedChange={(checked) => toggleOne(m.id, checked === true)} aria-label={m.labelEn || m.labelId} />
									</Table.Cell>
									{#if show.order}
										<Table.Cell>
											<span class="flex items-center gap-1">
												{#if canDrag}
													<span class="cursor-grab touch-none text-muted-foreground active:cursor-grabbing" title={t().admin.dragHandle} aria-hidden="true">⠿</span>
												{/if}
												<span class="flex flex-col">
													<button type="button" onclick={() => moveRow(i, -1)} disabled={reordering} aria-label={t().admin.moveUp} class="px-1 text-[10px] leading-tight transition hover:text-foreground disabled:opacity-30">▲</button>
													<button type="button" onclick={() => moveRow(i, 1)} disabled={reordering} aria-label={t().admin.moveDown} class="px-1 text-[10px] leading-tight transition hover:text-foreground disabled:opacity-30">▼</button>
												</span>
												<span class="font-mono text-xs text-muted-foreground">{m.sort}</span>
											</span>
										</Table.Cell>
									{/if}
									{#if show.location}
										<Table.Cell>
											<span class="rounded-sm border px-1.5 py-0.5 text-xs text-muted-foreground">{locLabel(m.location)}</span>
										</Table.Cell>
									{/if}
									{#if show.label}
										<Table.Cell>
											<span class="block font-medium">{m.labelId || '—'}</span>
											<span class="block text-xs text-muted-foreground">{m.labelEn || '—'}</span>
										</Table.Cell>
									{/if}
									{#if show.link}<Table.Cell class="max-w-[220px] truncate font-mono text-xs">{m.href}</Table.Cell>{/if}
									{#if show.visible}
										<Table.Cell>
											<button
												type="button"
												onclick={() => toggleVisible(m)}
												aria-pressed={m.visible === 1}
												class="rounded-full px-2.5 py-0.5 text-xs font-medium {m.visible === 1 ? 'bg-emerald-500/10 text-emerald-700' : 'bg-destructive/10 text-destructive'}"
											>{m.visible === 1 ? t().admin.visibleCol : t().admin.hidden}</button>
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
												<DropdownMenu.Item onSelect={() => goto(localize(`/admin/menus/${m.id}/edit`, locale.current))}>
													<Pencil class="size-4" />
													{t().admin.editItem}
												</DropdownMenu.Item>
												<DropdownMenu.Item variant="destructive" onSelect={() => { error = ''; confirming = m; }}>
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
	title={t().admin.confirmDeleteSelected}
	description={confirming ? (confirming.labelEn || confirming.labelId) : ''}
	confirmLabel={t().admin.yesDelete}
	cancelLabel={t().admin.cancel}
	busy={deleting}
	error={error}
	onOpenChange={(open) => { if (!open) { confirming = null; error = ''; } }}
	onConfirm={() => confirming && void remove(confirming)}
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

<AdminBulkActions count={selected.length} entityName={t().admin.menusTitle} onClear={() => (selected = [])}>
	<Button variant="destructive" size="icon-sm" class="size-8" onclick={() => { bulkError = ''; bulkConfirm = true; }} aria-label={t().admin.deleteSelected} title={t().admin.deleteSelected}>
		<Trash2 class="size-4" />
	</Button>
</AdminBulkActions>

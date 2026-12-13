<script lang="ts">
	import { t, locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { adminSession } from '$lib/admin-session.svelte';
	import { onDestroy, onMount } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import { fetchJson } from '$lib/queries/fetcher';
	import MultiCombobox from '$lib/components/MultiCombobox.svelte';
	import ReviewBulkRow, { rowSnapshot, type BulkReviewRow } from '$lib/components/ReviewBulkRow.svelte';

	type ProductOption = { value: string; label: string; slug: string };
	type AdminReview = {
		id: number;
		productId: number;
		productName: string;
		productSlug: string;
		authorName: string;
		rating: number;
		body: string;
		locale: 'id' | 'en';
		source: 'manual' | 'shopee' | 'tokopedia';
		sourceUrl: string | null;
		reviewedAt: string | null;
		status: 'draft' | 'approved';
	};
	type Group = {
		productId: number;
		productName: string;
		productSlug: string;
		collapsed: boolean;
		rows: BulkReviewRow[];
	};

	let authed = $state(false);
	let productOptions = $state<ProductOption[]>([]);
	let selectedProducts = $state<string[]>([]);
	let selectedSources = $state<string[]>([]);
	let groups = $state<Group[]>([]);
	let loaded = $state(false);
	let loading = $state(false);
	let loadingMore = $state(false);
	let loadError = $state('');
	let notice = $state('');
	let saving = $state(false);
	let total = $state(0);
	let nextPage = $state(1);

	const canView = $derived(adminSession.can('reviews.read'));
	const canWrite = $derived(adminSession.can('reviews.write'));
	const sourceOptions = $derived([
		{ value: 'manual', label: t().admin.sourceManual },
		{ value: 'shopee', label: t().admin.sourceShopee },
		{ value: 'tokopedia', label: t().admin.sourceTokopedia }
	]);

	const changes = $derived.by(() => {
		let create = 0;
		let update = 0;
		let remove = 0;
		for (const group of groups) {
			for (const row of group.rows) {
				if (row.deleted) {
					if (!row.isNew) remove++;
				} else if (row.isNew) {
					create++;
				} else if (rowSnapshot(row) !== row.original) {
					update++;
				}
			}
		}
		return { create, update, remove, total: create + update + remove };
	});

	const loadedRows = $derived(groups.reduce((sum, group) => sum + group.rows.length, 0));

	function makeRow(r: AdminReview): BulkReviewRow {
		const row: BulkReviewRow = {
			key: `r-${r.id}`,
			id: r.id,
			productId: r.productId,
			authorName: r.authorName,
			rating: r.rating,
			body: r.body,
			locale: r.locale,
			source: r.source,
			sourceUrl: r.sourceUrl ?? '',
			reviewedAt: r.reviewedAt ?? '',
			status: r.status,
			deleted: false,
			isNew: false,
			original: '',
			error: ''
		};
		row.original = rowSnapshot(row);
		return row;
	}

	function buildGroups(rows: AdminReview[], append: boolean) {
		const map = new Map<number, Group>();
		if (append) {
			for (const group of groups) map.set(group.productId, group);
		} else {
			for (const value of selectedProducts) {
				const id = Number(value);
				const option = productOptions.find((p) => p.value === value);
				map.set(id, {
					productId: id,
					productName: option?.label ?? `#${id}`,
					productSlug: option?.slug ?? '',
					collapsed: false,
					rows: []
				});
			}
		}
		for (const r of rows) {
			let group = map.get(r.productId);
			if (!group) {
				group = {
					productId: r.productId,
					productName: r.productName,
					productSlug: r.productSlug,
					collapsed: false,
					rows: []
				};
				map.set(r.productId, group);
			}
			if (group.rows.some((row) => row.id === r.id)) continue;
			group.rows.push(makeRow(r));
		}
		groups = [...map.values()];
	}

	async function loadReviews(reset = true, force = false) {
		if (!selectedProducts.length) {
			loadError = t().admin.chooseProduct;
			return;
		}
		if (reset && changes.total > 0 && !force && !confirm(t().admin.bulkUnsaved)) return;

		if (reset) {
			loading = true;
			loadError = '';
			notice = '';
		} else {
			loadingMore = true;
		}

		const pageToLoad = reset ? 1 : nextPage;
		const p = new URLSearchParams({
			page: String(pageToLoad),
			limit: '200',
			status: 'all',
			sort: 'reviewed_desc'
		});
		p.set('productId', selectedProducts.join(','));
		if (selectedSources.length) p.set('source', selectedSources.join(','));

		try {
			const data = await fetchJson<{ data: AdminReview[]; meta: { total: number; page: number } }>(
				`/api/admin/reviews?${p.toString()}`
			);
			total = data.meta.total;
			nextPage = data.meta.page + 1;
			buildGroups(data.data, !reset);
			loaded = true;
		} catch {
			loadError = t().admin.loadFail;
		} finally {
			loading = false;
			loadingMore = false;
		}
	}

	function addReview(group: Group) {
		group.rows.push({
			key: `n-${crypto.randomUUID()}`,
			productId: group.productId,
			authorName: '',
			rating: 5,
			body: '',
			locale: 'id',
			source: 'manual',
			sourceUrl: '',
			reviewedAt: '',
			status: 'approved',
			deleted: false,
			isNew: true,
			original: '',
			error: ''
		});
		group.collapsed = false;
	}

	function deleteRow(group: Group, row: BulkReviewRow) {
		if (row.isNew) group.rows = group.rows.filter((r) => r.key !== row.key);
		else row.deleted = true;
	}

	function undoRow(row: BulkReviewRow) {
		row.deleted = false;
	}

	function validateRow(row: BulkReviewRow): string {
		if (!row.productId) return t().admin.chooseProduct;
		if (row.authorName.trim().length < 2) return `${t().admin.reviewAuthor} min. 2`;
		if (row.rating < 1 || row.rating > 5) return `${t().admin.reviewRating} 1–5`;
		if (!row.body.trim()) return t().admin.reviewBodyRequired;
		if (row.source !== 'manual') {
			if (row.sourceUrl.trim()) {
				try {
					const u = new URL(row.sourceUrl.trim());
					if (u.protocol !== 'http:' && u.protocol !== 'https:') return t().admin.sourceUrlInvalid;
				} catch {
					return t().admin.sourceUrlInvalid;
				}
			}
		}
		if (row.reviewedAt && !/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/.test(row.reviewedAt)) {
			return t().admin.reviewDateHint;
		}
		return '';
	}

	async function saveAll() {
		if (!canWrite || saving) return;
		notice = '';
		loadError = '';

		let invalid = false;
		for (const group of groups) {
			for (const row of group.rows) {
				if (row.deleted) {
					row.error = '';
					continue;
				}
				row.error = validateRow(row);
				if (row.error) invalid = true;
			}
		}
		if (invalid) {
			notice = t().admin.bulkInvalid;
			return;
		}

		const create = [];
		const update = [];
		const remove: number[] = [];
		for (const group of groups) {
			for (const row of group.rows) {
				if (row.deleted) {
					if (!row.isNew && row.id) remove.push(row.id);
					continue;
				}
				const patch = {
					authorName: row.authorName.trim(),
					rating: row.rating,
					body: row.body.trim(),
					locale: row.locale,
					source: row.source,
					sourceUrl: row.source === 'manual' ? null : row.sourceUrl.trim() || null,
					reviewedAt: row.reviewedAt || null,
					status: row.status
				};
				if (row.isNew) {
					create.push({ productId: row.productId, ...patch });
				} else if (row.id && rowSnapshot(row) !== row.original) {
					update.push({ id: row.id, patch });
				}
			}
		}

		if (!create.length && !update.length && !remove.length) {
			notice = t().admin.noResults;
			return;
		}

		saving = true;
		try {
			const res = await adminSession.api('/api/admin/reviews/bulk', {
				method: 'POST',
				body: JSON.stringify({ create, update, delete: remove })
			});
			if (!res.ok) {
				const body = (await res.json().catch(() => ({}))) as { message?: string };
				notice = body.message || t().admin.loadFail;
				return;
			}
			await loadReviews(true, true);
			notice = t().admin.bulkSaved;
		} catch {
			notice = t().admin.loadFail;
		} finally {
			saving = false;
		}
	}

	function discard() {
		if (changes.total > 0 && !confirm(t().admin.bulkUnsaved)) return;
		void loadReviews(true, true);
	}

	function beforeUnload(event: BeforeUnloadEvent) {
		if (changes.total > 0) {
			event.preventDefault();
			event.returnValue = '';
		}
	}

	beforeNavigate(({ cancel }) => {
		if (changes.total > 0 && !confirm(t().admin.bulkUnsaved)) cancel();
	});

	onMount(async () => {
		adminSession.init();
		if (adminSession.user) authed = true;
		else authed = await adminSession.refresh();
		if (!authed) return;
		window.addEventListener('beforeunload', beforeUnload);
		try {
			const data = await fetchJson<{ data: { id: number; slug: string; name: string }[] }>(
				'/api/products?limit=100&status=all&sort=name_asc'
			);
			productOptions = data.data
				.map((p) => ({ value: String(p.id), label: p.name, slug: p.slug }))
				.sort((a, b) => a.label.localeCompare(b.label));
		} catch {
			// non-fatal; product picker stays empty
		}
	});

	onDestroy(() => {
		if (typeof window !== 'undefined') window.removeEventListener('beforeunload', beforeUnload);
	});
</script>

<svelte:head><title>{t().admin.bulkTitle} — Admin</title></svelte:head>

<section class="w-full space-y-4 px-4 py-6 lg:px-8">
	<a href={localize('/admin/reviews', locale.current)} class="text-sm font-semibold text-muted-foreground underline hover:text-foreground">&larr; {t().admin.reviewsTitle}</a>
	<h1 class="mt-3 text-2xl font-bold tracking-tight">{t().admin.bulkTitle}</h1>
	<p class="mt-1 text-sm text-muted-foreground">{t().admin.bulkSub}</p>

	{#if notice}<p class="mt-4 rounded-lg bg-amber-500/10 p-3 text-sm font-medium text-amber-700">{notice}</p>{/if}
	{#if loadError}<p class="mt-4 rounded-lg bg-red-500/10 p-3 text-sm font-medium text-red-500">{loadError}</p>{/if}

	{#if !canView}
		<p class="mt-6 rounded-xl border p-6 text-muted-foreground">{t().admin.noAccess}</p>
	{:else}
		<!-- Filters -->
		<div class="mt-6 rounded-xl border border bg-card p-3">
			<div class="flex flex-wrap items-end gap-3">
				<div class="w-full sm:w-64">
					<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{t().admin.reviewProduct}</span>
					<MultiCombobox
						options={productOptions}
						selected={selectedProducts}
						onChange={(next) => (selectedProducts = next)}
						placeholder={t().admin.reviewProductSearch}
						label={t().admin.reviewProduct}
						searchPlaceholder={t().admin.search}
						clearLabel={t().admin.clear}
					/>
				</div>
				<div class="w-full sm:w-48">
					<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{t().admin.reviewSource}</span>
					<MultiCombobox
						options={sourceOptions}
						selected={selectedSources}
						onChange={(next) => (selectedSources = next)}
						placeholder={t().admin.allSources}
						label={t().admin.reviewSource}
						searchPlaceholder={t().admin.search}
						clearLabel={t().admin.clear}
					/>
				</div>
				<button
					type="button"
					onclick={() => void loadReviews(true)}
					disabled={loading || !selectedProducts.length}
					class="ml-auto rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:brightness-110 disabled:opacity-50"
				>{loading ? t().admin.saving : t().admin.loadReviews}</button>
			</div>
			{#if loaded}
				<p class="mt-2 text-xs text-muted-foreground"><b class="text-foreground">{total}</b> {t().detail.reviews} · {groups.length} {t().admin.reviewProduct}</p>
			{/if}
		</div>

		{#if !loaded}
			<p class="mt-6 rounded-xl border border-dashed p-6 text-center text-muted-foreground">{t().admin.bulkEmpty}</p>
		{:else}
			<h2 class="mt-6 font-display text-xl font-bold">{t().admin.reviewsTitle}</h2>
			<div class="mt-3 grid gap-4">
				{#each groups as group (group.productId)}
					<section class="overflow-hidden rounded-xl border border bg-card">
						<header class="flex flex-wrap items-center gap-3 border-b border-line bg-band/50 px-4 py-3">
							<button
								type="button"
								onclick={() => (group.collapsed = !group.collapsed)}
								aria-expanded={!group.collapsed}
								class="flex min-w-0 items-center gap-2 text-left"
							>
								<span class="text-muted-foreground" aria-hidden="true">{group.collapsed ? '▸' : '▾'}</span>
								<span class="truncate font-display text-base font-bold">{group.productName}</span>
								<span class="whitespace-nowrap text-xs text-muted-foreground">{group.rows.filter((r) => !r.deleted).length} {t().detail.reviews}</span>
							</button>
							<span class="grow"></span>
							{#if canWrite}
								<button type="button" onclick={() => addReview(group)} class="rounded-lg border px-3 py-1.5 text-xs font-bold transition hover:border-ring">{t().admin.addReview}</button>
							{/if}
						</header>
						{#if !group.collapsed}
							<div class="grid gap-3 p-3">
								{#if group.rows.length === 0}
									<p class="rounded-lg border border-dashed border-line p-4 text-center text-sm text-muted-foreground">{t().admin.bulkNoReviews}</p>
								{/if}
								{#each group.rows as row (row.key)}
									<ReviewBulkRow {row} onDelete={() => deleteRow(group, row)} onUndo={() => undoRow(row)} />
								{/each}
							</div>
						{/if}
					</section>
				{/each}
			</div>

			{#if loadedRows < total}
				<div class="mt-3 text-center">
					<button
						type="button"
						onclick={() => void loadReviews(false)}
						disabled={loadingMore}
						class="rounded-lg border px-4 py-2 text-sm font-medium transition hover:border-ring disabled:opacity-50"
					>{loadingMore ? '…' : t().admin.loadMore}</button>
				</div>
			{/if}

			{#if canWrite}
				<div class="sticky bottom-4 mt-5 flex flex-wrap items-center gap-3 rounded-xl border border bg-card px-4 py-3">
					<span class="text-sm text-muted-foreground">
						<b class="text-foreground">{changes.create}</b> {t().admin.newReviewBadge} ·
						<b class="text-foreground">{changes.update}</b> {t().admin.changedBadge} ·
						<b class="text-red-500">{changes.remove}</b> {t().admin.deletedBadge}
					</span>
					<span class="grow"></span>
					<button type="button" onclick={discard} class="rounded-lg border px-4 py-2 text-sm font-medium transition hover:border-ring">{t().admin.discard}</button>
					<button
						type="button"
						onclick={saveAll}
						disabled={saving || changes.total === 0}
						class="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:brightness-110 disabled:opacity-50"
					>{saving ? t().admin.saving : t().admin.saveAll}</button>
				</div>
			{/if}
		{/if}
	{/if}
</section>

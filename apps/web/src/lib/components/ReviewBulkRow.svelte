<script module lang="ts">
	export type BulkReviewRow = {
		key: string;
		id?: number;
		productId: number;
		authorName: string;
		rating: number;
		body: string;
		locale: 'id' | 'en';
		source: 'manual' | 'shopee' | 'tokopedia';
		sourceUrl: string;
		reviewedAt: string;
		status: 'draft' | 'approved';
		deleted: boolean;
		isNew: boolean;
		original: string;
		error: string;
	};

	export function rowSnapshot(row: BulkReviewRow): string {
		return JSON.stringify({
			authorName: row.authorName,
			rating: row.rating,
			body: row.body,
			locale: row.locale,
			source: row.source,
			sourceUrl: row.sourceUrl,
			reviewedAt: row.reviewedAt,
			status: row.status
		});
	}
</script>

<script lang="ts">
	import { t, locale } from '$lib/locale.svelte';
	import DateTimePicker from '$lib/components/DateTimePicker.svelte';

	let {
		row,
		onDelete,
		onUndo
	}: {
		row: BulkReviewRow;
		onDelete: () => void;
		onUndo: () => void;
	} = $props();

	const dirty = $derived(row.isNew || row.deleted || rowSnapshot(row) !== row.original);
</script>

<article class="rounded-xl border border-line bg-surface p-3 {row.deleted ? 'border-dashed opacity-60' : ''}">
	<div class="flex flex-wrap items-center gap-2">
		{#if row.deleted}
			<span class="rounded-full bg-red-500/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-red-600">{t().admin.deletedBadge}</span>
		{:else if row.isNew}
			<span class="rounded-full bg-accent-soft px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-accent-strong">{t().admin.newReviewBadge}</span>
		{:else if dirty}
			<span class="rounded-full bg-amber-500/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-700">{t().admin.changedBadge}</span>
		{/if}
		<span class="text-xs text-muted">{row.id ? `#${row.id}` : ''}</span>
		<span class="grow"></span>
		<select bind:value={row.status} disabled={row.deleted} class="h-8 rounded-lg border border-line bg-surface px-2 text-xs font-bold">
			<option value="approved">{t().admin.approved}</option>
			<option value="draft">{t().admin.draft}</option>
		</select>
		{#if row.deleted}
			<button type="button" onclick={onUndo} class="rounded-full border border-line px-3 py-1 text-xs font-bold hover:border-brand">{t().admin.undo}</button>
		{:else}
			<button type="button" onclick={onDelete} aria-label={t().admin.delete} class="rounded-full border border-line px-2.5 py-1 text-xs font-bold hover:border-red-400 hover:text-red-500">×</button>
		{/if}
	</div>

	<div class="mt-3 grid gap-3 sm:grid-cols-2">
		<label class="block">
			<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.reviewSource}</span>
			<select bind:value={row.source} disabled={row.deleted} class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm">
				<option value="manual">{t().admin.sourceManual}</option>
				<option value="shopee">{t().admin.sourceShopee}</option>
				<option value="tokopedia">{t().admin.sourceTokopedia}</option>
			</select>
		</label>
		{#if row.source !== 'manual'}
			<label class="block">
				<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.reviewSourceUrl}</span>
				<input bind:value={row.sourceUrl} disabled={row.deleted} type="url" class="w-full rounded-lg border px-3 py-2 text-sm" />
			</label>
		{/if}
	</div>

	<div class="mt-3 grid gap-3 sm:grid-cols-3">
		<label class="block">
			<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.reviewAuthor}</span>
			<input bind:value={row.authorName} disabled={row.deleted} minlength="2" maxlength="80" class="w-full rounded-lg border px-3 py-2 text-sm" />
		</label>
		<div>
			<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.reviewRating}</span>
			<div class="flex flex-wrap items-center gap-0.5">
				{#each [1, 2, 3, 4, 5] as n}
					<button
						type="button"
						onclick={() => (row.rating = n)}
						disabled={row.deleted}
						aria-label={`${n} / 5`}
						aria-pressed={row.rating === n}
						class="text-xl leading-none transition {n <= row.rating ? 'text-amber-500' : 'text-muted/40 hover:text-amber-400'}"
					>★</button>
				{/each}
				<span class="ml-2 text-sm font-bold text-muted">{row.rating} / 5</span>
			</div>
		</div>
		<div>
			<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.reviewedAtTime}</span>
			<div class={row.deleted ? 'pointer-events-none opacity-50' : ''}>
				<DateTimePicker value={row.reviewedAt} onChange={(v) => (row.reviewedAt = v)} locale={locale.current} />
			</div>
		</div>
	</div>

	<label class="mt-3 block">
		<span class="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">{t().admin.reviewBody}</span>
		<textarea bind:value={row.body} disabled={row.deleted} maxlength="2000" rows="3" class="w-full rounded-lg border px-3 py-2 text-sm"></textarea>
	</label>

	{#if row.error}
		<p class="mt-2 text-xs font-semibold text-red-500">{row.error}</p>
	{/if}
</article>

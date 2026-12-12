<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '$lib/locale.svelte';

	let {
		activeCount = 0,
		columns = 4,
		onReset,
		children,
		info
	}: {
		activeCount?: number;
		columns?: 2 | 3 | 4;
		onReset: () => void;
		children: Snippet;
		info?: Snippet;
	} = $props();

	let open = $state(false);
	const LG_COLS: Record<number, string> = {
		2: 'lg:grid-cols-2',
		3: 'lg:grid-cols-3',
		4: 'lg:grid-cols-4'
	};
	const colsClass = $derived(LG_COLS[columns] ?? LG_COLS[4]);
</script>

<div class="mt-6 rounded-card border border-line bg-surface p-3 shadow-card">
	<div class="flex items-center justify-between gap-2">
		<span class="text-[11px] font-bold uppercase tracking-wider text-muted">{t().katalog.filters}</span>
		<div class="flex items-center gap-3">
			<button
				type="button"
				onclick={onReset}
				disabled={activeCount === 0}
				class="text-xs font-bold text-muted underline-offset-2 transition hover:text-ink hover:underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-40"
			>{t().admin.resetFilters}</button>
			<button
				type="button"
				onclick={() => (open = !open)}
				aria-expanded={open}
				class="rounded-full border border-line px-3 py-1.5 text-xs font-bold lg:hidden"
			>
				{t().katalog.filters} ({activeCount})
			</button>
		</div>
	</div>

	<div class="mt-3 {open ? 'grid' : 'hidden'} grid-cols-1 gap-3 sm:grid-cols-2 {colsClass} lg:grid">
		{@render children()}
	</div>

	{#if info}
		<div class="mt-2 text-xs text-muted">{@render info()}</div>
	{/if}
</div>

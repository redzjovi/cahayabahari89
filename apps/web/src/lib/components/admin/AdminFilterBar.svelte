<script lang="ts">
	import type { Snippet } from 'svelte';
	import { browser } from '$app/environment';
	import { onMount } from 'svelte';
	import * as Card from '$lib/components/ui/card/index.js';
	import * as Sheet from '$lib/components/ui/sheet/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { t } from '$lib/locale.svelte';

	let {
		activeCount = 0,
		onReset,
		onApply,
		children
	}: {
		activeCount?: number;
		onReset: () => void;
		onApply?: () => void;
		children: Snippet;
	} = $props();

	let sheetOpen = $state(false);
	let isDesktop = $state(browser ? window.matchMedia('(min-width: 1024px)').matches : true);

	onMount(() => {
		const query = window.matchMedia('(min-width: 1024px)');
		const onChange = (event: MediaQueryListEvent) => (isDesktop = event.matches);
		isDesktop = query.matches;
		query.addEventListener('change', onChange);
		return () => query.removeEventListener('change', onChange);
	});

	function apply() {
		onApply?.();
		sheetOpen = false;
	}
</script>

{#if isDesktop}
	<Card.Root>
		<Card.Content class="space-y-3">
			<div class="flex items-center justify-between gap-2">
				<span class="text-sm font-medium">
					{t().katalog.filters}
					{#if activeCount > 0}
						<span class="text-muted">({activeCount})</span>
					{/if}
				</span>
				<Button variant="ghost" size="sm" onclick={onReset} disabled={activeCount === 0}>
					{t().admin.resetFilters}
				</Button>
			</div>
			<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
				{@render children()}
			</div>
		</Card.Content>
	</Card.Root>
{:else}
	<div class="flex items-center justify-between gap-2">
		<Button variant="outline" onclick={() => (sheetOpen = true)}>
			{t().katalog.filters} ({activeCount})
		</Button>
		<Button variant="ghost" size="sm" onclick={onReset} disabled={activeCount === 0}>
			{t().admin.resetFilters}
		</Button>
	</div>
	<Sheet.Root bind:open={sheetOpen}>
		<Sheet.Content side="bottom" class="max-h-[85svh] gap-0">
			<Sheet.Header class="border-b p-4">
				<Sheet.Title>{t().katalog.filters}</Sheet.Title>
			</Sheet.Header>
			<div class="grid gap-4 overflow-y-auto p-4">
				{@render children()}
			</div>
			<Sheet.Footer class="border-t p-4">
				<div class="flex w-full gap-2">
					<Button variant="outline" class="flex-1" onclick={onReset}>{t().admin.resetFilters}</Button>
					<Button class="flex-1" onclick={apply}>{t().katalog.apply}</Button>
				</div>
			</Sheet.Footer>
		</Sheet.Content>
	</Sheet.Root>
{/if}

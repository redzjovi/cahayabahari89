<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import X from '@lucide/svelte/icons/x';
	import { t } from '$lib/locale.svelte';

	let {
		isFiltered,
		onReset,
		children,
		actions
	}: {
		isFiltered: boolean;
		onReset: () => void;
		children: Snippet;
		actions?: Snippet;
	} = $props();
</script>

<div class="flex items-center justify-between gap-2">
	<div class="flex flex-1 flex-col-reverse items-start gap-y-2 sm:flex-row sm:items-center sm:space-x-2">
		{@render children()}
		{#if isFiltered}
			<Button variant="ghost" size="sm" class="h-8 px-2 lg:px-3" onclick={onReset}>
				{t().admin.resetFilters}
				<X class="ms-2 size-4" />
			</Button>
		{/if}
	</div>
	{#if actions}
		{@render actions()}
	{/if}
</div>

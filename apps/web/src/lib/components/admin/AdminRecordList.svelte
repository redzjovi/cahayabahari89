<script lang="ts" generics="T extends { id: number }">
	import type { Snippet } from 'svelte';

	let { items, children }: { items: T[]; children: Snippet<[T]> } = $props();
</script>

<div class="grid gap-3 md:hidden">
	{#each items as item (item.id)}
		{@render children(item)}
	{/each}
</div>

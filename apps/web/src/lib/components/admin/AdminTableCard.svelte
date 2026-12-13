<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as Card from '$lib/components/ui/card/index.js';

	let { toolbar, footer, children }: { toolbar?: Snippet; footer?: Snippet; children: Snippet } =
		$props();
</script>

<Card.Root>
	{#if toolbar}
		<div class="border-b px-(--card-spacing) py-3">{@render toolbar()}</div>
	{/if}
	<Card.Content class="p-0">
		<div class="overflow-x-auto">{@render children()}</div>
	</Card.Content>
	{#if footer}
		<div class="border-t px-(--card-spacing) py-3">{@render footer()}</div>
	{/if}
</Card.Root>

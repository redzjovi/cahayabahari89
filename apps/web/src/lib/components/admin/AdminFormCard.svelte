<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as Card from '$lib/components/ui/card/index.js';

	let { children, footer }: { children: Snippet; footer: Snippet } = $props();
</script>

<Card.Root class="gap-0 overflow-visible py-0">
	<Card.Content class="space-y-5 px-(--card-spacing) py-(--card-spacing)">
		{@render children()}
	</Card.Content>
	<div
		class="sticky bottom-0 z-10 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-card/95 p-4 backdrop-blur sm:static sm:flex-row sm:justify-end"
	>
		{@render footer()}
	</div>
</Card.Root>

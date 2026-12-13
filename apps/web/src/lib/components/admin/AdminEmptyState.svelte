<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		icon,
		title,
		description = '',
		children
	}: { icon?: Snippet; title: string; description?: string; children?: Snippet } = $props();
</script>

<div class="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card/40 px-6 py-10 text-center">
	{#if icon}
		<div class="text-muted">{@render icon()}</div>
	{/if}
	<p class="font-medium">{title}</p>
	{#if description}
		<p class="max-w-md text-sm text-muted">{description}</p>
	{/if}
	{#if children}
		<div class="mt-2">{@render children()}</div>
	{/if}
</div>

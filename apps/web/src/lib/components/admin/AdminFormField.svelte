<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Label } from '$lib/components/ui/label/index.js';

	let {
		label,
		required = false,
		hint = '',
		children
	}: { label: string; required?: boolean; hint?: string; children: Snippet } = $props();
</script>

<div class="grid gap-2">
	<Label>
		{label}
		{#if required}<span class="text-destructive" aria-hidden="true">*</span>{/if}
	</Label>
	{#if hint}
		<p class="-mt-1 text-xs text-muted">{hint}</p>
	{/if}
	{@render children()}
</div>

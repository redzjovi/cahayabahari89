<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		label,
		required = false,
		hint = '',
		children
	}: { label: string; required?: boolean; hint?: string; children: Snippet } = $props();
</script>

<label class="grid gap-2 text-sm font-medium">
	<span>
		{label}
		{#if required}<span class="text-destructive" aria-hidden="true">*</span>{/if}
	</span>
	{#if hint}
		<span class="-mt-1 text-xs font-normal text-muted">{hint}</span>
	{/if}
	{@render children()}
</label>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import ReqMark from './ReqMark.svelte';

	let {
		label,
		required = false,
		hint = '',
		children
	}: {
		label: string;
		required?: boolean;
		hint?: string;
		children: Snippet;
	} = $props();
</script>

<label class="grid gap-2 text-sm font-medium">
	<span>
		{label}
		{#if required}<ReqMark />{/if}
		{#if hint}<span class="block text-xs font-normal text-muted">{hint}</span>{/if}
	</span>
	{@render children()}
</label>

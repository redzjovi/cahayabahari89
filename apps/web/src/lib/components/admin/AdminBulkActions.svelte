<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { Separator } from '$lib/components/ui/separator/index.js';
	import X from '@lucide/svelte/icons/x';
	import { t } from '$lib/locale.svelte';

	let {
		count,
		entityName,
		onClear,
		children
	}: {
		count: number;
		entityName: string;
		onClear: () => void;
		children: Snippet;
	} = $props();
</script>

{#if count > 0}
	<div
		role="toolbar"
		aria-label="{count} {entityName} {t().admin.selected}"
		class="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl transition-all delay-100 duration-300 ease-out hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
	>
		<div
			class="flex items-center gap-x-2 rounded-xl border bg-background/95 p-2 shadow-xl backdrop-blur-lg supports-backdrop-filter:bg-background/60"
		>
			<Button
				variant="outline"
				size="icon-sm"
				class="size-6 rounded-full"
				onclick={onClear}
				aria-label="Clear selection"
				title="Clear selection"
			>
				<X class="size-3.5" />
			</Button>
			<Separator orientation="vertical" class="h-5" />
			<div class="flex items-center gap-x-1 text-sm">
				<Badge variant="default" class="min-w-8 rounded-lg" aria-label="{count} selected">
					{count}
				</Badge>
				<span class="hidden sm:inline">{entityName}</span>
				<span>{t().admin.selected}</span>
			</div>
			<Separator orientation="vertical" class="h-5" />
			{@render children()}
		</div>
	</div>
{/if}

<script lang="ts">
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import Settings2 from '@lucide/svelte/icons/settings-2';
	import Check from '@lucide/svelte/icons/check';
	import { t } from '$lib/locale.svelte';

	let {
		columns,
		show,
		onToggle
	}: {
		columns: { key: string; label: string }[];
		show: Record<string, boolean>;
		onToggle: (key: string) => void;
	} = $props();
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button {...props} variant="outline" size="sm" class="h-8 gap-2">
				<Settings2 class="size-4" />
				{t().admin.view}
			</Button>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="end" class="w-40">
		{#each columns as column (column.key)}
			<DropdownMenu.Item onSelect={() => onToggle(column.key)} class="gap-2">
				<span class="flex size-4 items-center justify-center">
					{#if show[column.key]}<Check class="size-4" />{/if}
				</span>
				{column.label}
			</DropdownMenu.Item>
		{/each}
	</DropdownMenu.Content>
</DropdownMenu.Root>

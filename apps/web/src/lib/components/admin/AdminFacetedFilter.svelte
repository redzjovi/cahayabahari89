<script lang="ts">
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { Separator } from '$lib/components/ui/separator/index.js';
	import PlusCircle from '@lucide/svelte/icons/plus-circle';
	import Check from '@lucide/svelte/icons/check';

	let {
		title,
		value,
		allLabel,
		options,
		onChange
	}: {
		title: string;
		value: string;
		allLabel: string;
		options: { value: string; label: string }[];
		onChange: (value: string) => void;
	} = $props();

	const currentLabel = $derived(
		value === '' ? allLabel : (options.find((option) => option.value === value)?.label ?? value)
	);
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button {...props} variant="outline" size="sm" class="h-8 border-dashed">
				<PlusCircle class="size-4" />
				{title}
				{#if value !== ''}
					<Separator orientation="vertical" class="mx-1 h-4" />
					<Badge variant="secondary" class="rounded-sm px-1 font-normal">{currentLabel}</Badge>
				{/if}
			</Button>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="start" class="w-44">
		<DropdownMenu.Item onSelect={() => onChange('')} class="gap-2">
			<span class="flex size-4 items-center justify-center">
				{#if value === ''}<Check class="size-4" />{/if}
			</span>
			{allLabel}
		</DropdownMenu.Item>
		{#each options as option (option.value)}
			<DropdownMenu.Item onSelect={() => onChange(option.value)} class="gap-2">
				<span class="flex size-4 items-center justify-center">
					{#if value === option.value}<Check class="size-4" />{/if}
				</span>
				{option.label}
			</DropdownMenu.Item>
		{/each}
	</DropdownMenu.Content>
</DropdownMenu.Root>

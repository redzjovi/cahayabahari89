<script lang="ts">
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { Separator } from '$lib/components/ui/separator/index.js';
	import PlusCircle from '@lucide/svelte/icons/plus-circle';

	let {
		title,
		values,
		options,
		onChange
	}: {
		title: string;
		values: string[];
		options: { value: string; label: string }[];
		onChange: (values: string[]) => void;
	} = $props();

	function toggle(value: string, checked: boolean) {
		onChange(checked ? [...values, value] : values.filter((item) => item !== value));
	}
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button {...props} variant="outline" size="sm" class="h-8 border-dashed">
				<PlusCircle class="size-4" />
				{title}
				{#if values.length > 0}
					<Separator orientation="vertical" class="mx-1 h-4" />
					<Badge variant="secondary" class="rounded-sm px-1 font-normal">{values.length}</Badge>
				{/if}
			</Button>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="start" class="w-48">
		{#each options as option (option.value)}
			<DropdownMenu.CheckboxItem
				checked={values.includes(option.value)}
				onCheckedChange={(checked) => toggle(option.value, checked === true)}
			>
				{option.label}
			</DropdownMenu.CheckboxItem>
		{/each}
	</DropdownMenu.Content>
</DropdownMenu.Root>

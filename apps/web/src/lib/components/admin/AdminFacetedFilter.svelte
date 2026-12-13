<script lang="ts">
	import * as Popover from '$lib/components/ui/popover/index.js';
	import * as Command from '$lib/components/ui/command/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { Separator } from '$lib/components/ui/separator/index.js';
	import PlusCircle from '@lucide/svelte/icons/plus-circle';
	import Check from '@lucide/svelte/icons/check';
	import { t } from '$lib/locale.svelte';

	let {
		title,
		values,
		options,
		onChange,
		multiple = true
	}: {
		title: string;
		values: string[];
		options: { value: string; label: string }[];
		onChange: (values: string[]) => void;
		multiple?: boolean;
	} = $props();

	let open = $state(false);

	const selectedLabels = $derived(
		options.filter((option) => values.includes(option.value)).map((option) => option.label)
	);

	function toggle(value: string) {
		if (values.includes(value)) {
			onChange(values.filter((item) => item !== value));
			return;
		}
		onChange(multiple ? [...values, value] : [value]);
		if (!multiple) open = false;
	}
</script>

<Popover.Root bind:open>
	<Popover.Trigger>
		{#snippet child({ props })}
			<Button {...props} variant="outline" size="sm" class="h-8 border-dashed">
				<PlusCircle class="size-4" />
				{title}
				{#if values.length > 0}
					<Separator orientation="vertical" class="mx-1 h-4" />
					<Badge variant="secondary" class="rounded-sm px-1 font-normal lg:hidden">
						{values.length}
					</Badge>
					<div class="hidden space-x-1 lg:flex">
						{#if selectedLabels.length > 2}
							<Badge variant="secondary" class="rounded-sm px-1 font-normal">
								{values.length} {t().admin.selected}
							</Badge>
						{:else}
							{#each selectedLabels as label (label)}
								<Badge variant="secondary" class="rounded-sm px-1 font-normal">{label}</Badge>
							{/each}
						{/if}
					</div>
				{/if}
			</Button>
		{/snippet}
	</Popover.Trigger>
	<Popover.Content class="w-52 p-0" align="start">
		<Command.Root>
			<Command.Input placeholder={title} />
			<Command.List>
				<Command.Empty>{t().admin.noResults}</Command.Empty>
				<Command.Group>
					{#each options as option (option.value)}
						<Command.Item onSelect={() => toggle(option.value)}>
							<div
								class="flex size-4 items-center justify-center rounded-sm border border-primary {values.includes(
									option.value
								)
									? 'bg-primary text-primary-foreground'
									: 'opacity-50 [&_svg]:invisible'}"
							>
								<Check class="size-3.5 text-background" />
							</div>
							<span>{option.label}</span>
						</Command.Item>
					{/each}
				</Command.Group>
				{#if values.length > 0}
					<Command.Separator />
					<Command.Group>
						<Command.Item onSelect={() => onChange([])} class="justify-center text-center">
							{t().admin.clearFilters}
						</Command.Item>
					</Command.Group>
				{/if}
			</Command.List>
		</Command.Root>
	</Popover.Content>
</Popover.Root>

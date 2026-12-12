<script lang="ts">
	import { tick } from 'svelte';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import CheckIcon from '@lucide/svelte/icons/check';
	import * as Popover from '$lib/components/ui/popover/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Separator } from '$lib/components/ui/separator/index.js';

	export type ComboboxOption = { value: string; label: string };

	let {
		options,
		selected,
		onChange,
		placeholder,
		label,
		searchPlaceholder = 'Search…',
		clearLabel = 'Clear',
		class: className = ''
	}: {
		options: ComboboxOption[];
		selected: string[];
		onChange: (next: string[]) => void;
		placeholder: string;
		label: string;
		searchPlaceholder?: string;
		clearLabel?: string;
		class?: string;
	} = $props();

	let open = $state(false);
	let query = $state('');
	let searchInput = $state<HTMLInputElement | null>(null);

	const filtered = $derived(
		options.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase()))
	);

	function toggle(value: string) {
		onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]);
	}

	$effect(() => {
		if (open) {
			query = '';
			void tick().then(() => searchInput?.focus());
		}
	});
</script>

<Popover.Root bind:open>
	<Popover.Trigger>
		{#snippet child({ props })}
			<Button
				{...props}
				variant="outline"
				class="h-auto min-h-9 w-full justify-between gap-2 px-2.5 py-1.5 text-left font-normal {className}"
				aria-haspopup="listbox"
				aria-label={label}
			>
				<span class="flex min-w-0 flex-1 flex-wrap items-center gap-1">
					{#if selected.length}
						{#each selected as value (value)}
							{@const opt = options.find((o) => o.value === value)}
							<span class="inline-block rounded-full bg-band px-2 py-0.5 text-xs font-bold text-ink">{opt?.label ?? value}</span>
						{/each}
					{:else}
						<span class="text-muted">{placeholder}</span>
					{/if}
				</span>
				<ChevronDownIcon class="size-4 shrink-0 text-muted" />
			</Button>
		{/snippet}
	</Popover.Trigger>

	<Popover.Content class="w-64 p-2" align="start">
		<Input bind:value={query} bind:ref={searchInput} placeholder={searchPlaceholder} class="h-8" aria-label={label} />
		<div role="listbox" aria-multiselectable="true" aria-label={label} class="mt-1 max-h-56 overflow-y-auto">
			{#if filtered.length === 0}
				<p class="px-2 py-3 text-center text-xs text-muted">—</p>
			{:else}
				{#each filtered as opt (opt.value)}
					<button
						type="button"
						role="option"
						aria-selected={selected.includes(opt.value)}
						onclick={() => toggle(opt.value)}
						class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition hover:bg-band"
					>
						<span
							class="flex size-4 shrink-0 items-center justify-center rounded-[4px] border {selected.includes(opt.value) ? 'border-primary bg-primary text-primary-foreground' : 'border-input'}"
							aria-hidden="true"
						>
							{#if selected.includes(opt.value)}<CheckIcon class="size-3" />{/if}
						</span>
						<span>{opt.label}</span>
					</button>
				{/each}
			{/if}
		</div>
		{#if selected.length}
			<Separator class="my-1" />
			<button
				type="button"
				onclick={() => onChange([])}
				class="w-full rounded-md px-2 py-1.5 text-left text-xs font-bold text-muted transition hover:bg-band hover:text-ink"
			>{clearLabel}</button>
		{/if}
	</Popover.Content>
</Popover.Root>

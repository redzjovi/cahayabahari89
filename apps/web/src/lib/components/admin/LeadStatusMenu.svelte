<script lang="ts">
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import { LEAD_STATUSES, type LeadStatus } from '$lib/lead-status';
	import { t } from '$lib/locale.svelte';
	import LeadStatusBadge from './LeadStatusBadge.svelte';

	let {
		status,
		disabled = false,
		onSelect
	}: {
		status: LeadStatus;
		disabled?: boolean;
		onSelect: (status: LeadStatus) => void;
	} = $props();
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button {...props} variant="outline" size="sm" {disabled} class="gap-1.5" aria-label={t().admin.leadStatus}>
				<LeadStatusBadge {status} />
				<ChevronDown class="size-4 text-muted-foreground" />
			</Button>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="start">
		{#each LEAD_STATUSES as value (value)}
			<DropdownMenu.Item disabled={value === status} onSelect={() => onSelect(value)}>
				<LeadStatusBadge status={value} />
			</DropdownMenu.Item>
		{/each}
	</DropdownMenu.Content>
</DropdownMenu.Root>

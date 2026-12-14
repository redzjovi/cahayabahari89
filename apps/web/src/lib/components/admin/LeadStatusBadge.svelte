<script lang="ts">
	import AdminStatusBadge from './AdminStatusBadge.svelte';
	import { t } from '$lib/locale.svelte';
	import type { LeadStatus } from '$lib/lead-status';

	let { status }: { status: LeadStatus } = $props();

	const meta = $derived.by(() => {
		switch (status) {
			case 'new':
				return { label: t().admin.leadStatusNew, tone: 'info' as const };
			case 'read':
				return { label: t().admin.leadStatusRead, tone: 'neutral' as const };
			case 'contacted':
				return { label: t().admin.leadStatusContacted, tone: 'warning' as const };
			case 'won':
				return { label: t().admin.leadStatusWon, tone: 'success' as const };
			case 'lost':
				return { label: t().admin.leadStatusLost, tone: 'danger' as const };
		}
	});
</script>

<AdminStatusBadge status={status} label={meta.label} tone={meta.tone} />

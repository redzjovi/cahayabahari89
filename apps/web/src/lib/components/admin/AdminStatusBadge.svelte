<script lang="ts">
	import { Badge } from '$lib/components/ui/badge/index.js';

	let {
		status,
		label,
		tone
	}: {
		status: string;
		label: string;
		tone?: 'success' | 'danger' | 'warning' | 'neutral' | 'info';
	} = $props();

	const resolved = $derived(
		tone ??
			(['active', 'approved', 'visible', 'completed'].includes(status)
				? 'success'
				: ['draft', 'suspended', 'hidden', 'blocked'].includes(status)
					? 'danger'
					: 'neutral')
	);

	const classes: Record<string, string> = {
		success: 'bg-emerald-500/10 text-emerald-700',
		danger: 'bg-destructive/10 text-destructive',
		warning: 'bg-amber-500/10 text-amber-700',
		neutral: 'bg-band text-muted-foreground',
		info: 'bg-sky-500/10 text-sky-700'
	};
</script>

<Badge class={classes[resolved]}>{label}</Badge>

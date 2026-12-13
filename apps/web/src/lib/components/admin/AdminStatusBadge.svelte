<script lang="ts">
	import { Badge } from '$lib/components/ui/badge/index.js';

	let { status, label }: { status: 'active' | 'draft'; label: string } = $props();
</script>

<Badge
	class={status === 'active'
		? 'bg-emerald-500/10 text-emerald-700'
		: 'bg-destructive/10 text-destructive'}
>
	{label}
</Badge>

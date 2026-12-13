<script lang="ts">
	import * as Select from '$lib/components/ui/select/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { PAGE_SIZES } from '$lib/admin-pagination';
	import { t } from '$lib/locale.svelte';

	let {
		total,
		page,
		pageCount,
		pageSize,
		onPage,
		onPageSize
	}: {
		total: number;
		page: number;
		pageCount: number;
		pageSize: number;
		onPage: (page: number) => void;
		onPageSize: (size: number) => void;
	} = $props();

	const from = $derived(total === 0 ? 0 : (page - 1) * pageSize + 1);
	const to = $derived(Math.min(page * pageSize, total));
</script>

<div class="flex flex-wrap items-center gap-3 text-sm text-muted">
	<span>{from}–{to} {t().admin.of} {total}</span>
	<span class="ml-auto flex items-center gap-2">
		<span class="hidden items-center gap-2 sm:flex">
			<span>{t().admin.perPage}</span>
			<Select.Root
				type="single"
				value={String(pageSize)}
				onValueChange={(value) => {
					if (value) onPageSize(Number(value));
				}}
			>
				<Select.Trigger size="sm" class="w-20">
					<Select.Value />
				</Select.Trigger>
				<Select.Content>
					{#each PAGE_SIZES as size (size)}
						<Select.Item value={String(size)}>{size}</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>
		</span>
		<Button variant="outline" size="sm" onclick={() => onPage(page - 1)} disabled={page <= 1}>
			{t().admin.prev}
		</Button>
		<span class="px-1 text-xs">{t().admin.page} {page} {t().admin.of} {pageCount}</span>
		<Button variant="outline" size="sm" onclick={() => onPage(page + 1)} disabled={page >= pageCount}>
			{t().admin.next}
		</Button>
	</span>
</div>

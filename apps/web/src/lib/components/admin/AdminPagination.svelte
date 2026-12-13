<script lang="ts">
	import * as Select from '$lib/components/ui/select/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { PAGE_SIZES } from '$lib/admin-pagination';
	import { t } from '$lib/locale.svelte';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ChevronsLeft from '@lucide/svelte/icons/chevrons-left';
	import ChevronsRight from '@lucide/svelte/icons/chevrons-right';

	let {
		total,
		page,
		pageCount,
		pageSize,
		showPageSize = true,
		onPage,
		onPageSize
	}: {
		total: number;
		page: number;
		pageCount: number;
		pageSize: number;
		showPageSize?: boolean;
		onPage: (page: number) => void;
		onPageSize: (size: number) => void;
	} = $props();

	function pageNumbers(current: number, count: number): (number | '...')[] {
		if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
		if (current <= 4) return [1, 2, 3, 4, 5, '...', count];
		if (current >= count - 3) return [1, '...', count - 4, count - 3, count - 2, count - 1, count];
		return [1, '...', current - 1, current, current + 1, '...', count];
	}
</script>

<div class="flex flex-col items-center justify-between gap-4 px-2 sm:flex-row">
	<div class="flex w-full items-center justify-between sm:w-auto sm:justify-start">
		<p class="text-sm font-medium sm:hidden">{t().admin.page} {page} {t().admin.of} {pageCount}</p>
		{#if showPageSize}
			<div class="flex items-center gap-2">
				<Select.Root
					type="single"
					value={String(pageSize)}
					onValueChange={(value) => {
						if (value) onPageSize(Number(value));
					}}
				>
					<Select.Trigger size="sm" class="h-8 w-20">
						<Select.Value />
					</Select.Trigger>
					<Select.Content side="top">
						{#each PAGE_SIZES as size (size)}
							<Select.Item value={String(size)}>{size}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
				<p class="text-sm font-medium">{t().admin.perPage}</p>
			</div>
		{/if}
	</div>
	<div class="flex items-center gap-2">
		<Button
			variant="outline"
			size="icon-sm"
			class="hidden size-8 sm:inline-flex"
			onclick={() => onPage(1)}
			disabled={page <= 1}
			aria-label="First page"
		>
			<ChevronsLeft class="size-4" />
		</Button>
		<Button
			variant="outline"
			size="icon-sm"
			class="size-8"
			onclick={() => onPage(page - 1)}
			disabled={page <= 1}
			aria-label={t().admin.prev}
		>
			<ChevronLeft class="size-4" />
		</Button>
		{#each pageNumbers(page, pageCount) as number, index (index)}
			{#if number === '...'}
				<span class="px-1 text-sm text-muted-foreground">…</span>
			{:else}
				<Button
					variant={number === page ? 'default' : 'outline'}
					size="sm"
					class="h-8 min-w-8 px-2"
					onclick={() => onPage(number as number)}
				>
					{number}
				</Button>
			{/if}
		{/each}
		<Button
			variant="outline"
			size="icon-sm"
			class="size-8"
			onclick={() => onPage(page + 1)}
			disabled={page >= pageCount}
			aria-label={t().admin.next}
		>
			<ChevronRight class="size-4" />
		</Button>
		<Button
			variant="outline"
			size="icon-sm"
			class="hidden size-8 sm:inline-flex"
			onclick={() => onPage(pageCount)}
			disabled={page >= pageCount}
			aria-label="Last page"
		>
			<ChevronsRight class="size-4" />
		</Button>
		<p class="hidden text-sm font-medium sm:block">{t().admin.page} {page} {t().admin.of} {pageCount}</p>
	</div>
</div>

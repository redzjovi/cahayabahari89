<script lang="ts">
	import { t, locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { adminSession } from '$lib/admin-session.svelte';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { PAGE_SIZES, readIntParam, readStringParam, buildSearch, gotoSamePage } from '$lib/admin-pagination';
	import { createQuery, keepPreviousData, useQueryClient } from '@tanstack/svelte-query';
	import { fetchJson } from '$lib/queries/fetcher';
	import { qk } from '$lib/queries/keys';
	import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
	import AdminTableToolbar from '$lib/components/admin/AdminTableToolbar.svelte';
	import AdminViewOptions from '$lib/components/admin/AdminViewOptions.svelte';
	import DateRangePicker from '$lib/components/DateRangePicker.svelte';
	import AdminPagination from '$lib/components/admin/AdminPagination.svelte';
	import AdminEmptyState from '$lib/components/admin/AdminEmptyState.svelte';
	import AdminBulkActions from '$lib/components/admin/AdminBulkActions.svelte';
	import * as Table from '$lib/components/ui/table/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Checkbox } from '$lib/components/ui/checkbox/index.js';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Eye from '@lucide/svelte/icons/eye';
	import Download from '@lucide/svelte/icons/download';
	import { toast } from 'svelte-sonner';

	type LeadRow = { id: number; name: string; email: string; company: string | null; volume: string | null; message: string; createdAt?: string | null; };
	type SortKey = 'name' | 'email' | 'created';
	const SORT_API: Record<SortKey, { asc: string; desc: string; default: 'asc' | 'desc' }> = {
		name: { asc: 'name_asc', desc: 'name_desc', default: 'asc' },
		email: { asc: 'email_asc', desc: 'email_desc', default: 'asc' },
		created: { asc: 'created_asc', desc: 'created_desc', default: 'desc' }
	};
	const SORT_FROM_API: Record<string, { key: SortKey; dir: 'asc' | 'desc' }> = {};
	for (const [k, v] of Object.entries(SORT_API)) {
		SORT_FROM_API[v.asc] = { key: k as SortKey, dir: 'asc' };
		SORT_FROM_API[v.desc] = { key: k as SortKey, dir: 'desc' };
	}
	let fName = $state('');
	let fEmail = $state('');
	let fCompany = $state('');
	let fMessage = $state('');
	let from = $state('');
	let to = $state('');
	let fNameDebounced = $state('');
	let fEmailDebounced = $state('');
	let fCompanyDebounced = $state('');
	let fMessageDebounced = $state('');
	let sortKey = $state<SortKey>('created');
	let sortDir = $state<'asc' | 'desc'>('desc');
	let currentPage = $state(1);
	let pageSize = $state<10 | 25 | 50 | 100>(10);
	let authed = $state(false);
	let show = $state({ created: true, name: true, email: true, company: true, message: true });
	const showCount = $derived([show.created, show.name, show.email, show.company, show.message].filter(Boolean).length);
	const colCount = $derived(2 + showCount);
	function toggleColumn(key: keyof typeof show) { show = { ...show, [key]: !show[key] }; }
	const canView = $derived(adminSession.can('leads.read'));
	const queryClient = useQueryClient();
	const params = $derived({ page: currentPage, limit: pageSize, sort: SORT_API[sortKey][sortDir], name: fNameDebounced, email: fEmailDebounced, company: fCompanyDebounced, message: fMessageDebounced, from, to });
	const leadsQuery = createQuery(() => ({
		queryKey: qk.leads(params),
		enabled: authed && canView,
		placeholderData: keepPreviousData,
		staleTime: 30_000,
		queryFn: async ({ signal }) => {
			const p = new URLSearchParams();
			p.set('page', String(params.page));
			p.set('limit', String(params.limit));
			p.set('sort', params.sort as string);
			if (params.name) p.set('name', params.name as string);
			if (params.email) p.set('email', params.email as string);
			if (params.company) p.set('company', params.company as string);
			if (params.message) p.set('message', params.message as string);
			if (params.from) p.set('from', params.from);
			if (params.to) p.set('to', params.to);
			return fetchJson<{ data: LeadRow[]; meta: { total: number } }>(`/api/admin/leads?${p.toString()}`, { signal });
		}
	}));
	const items = $derived(leadsQuery.data?.data ?? []);
	const total = $derived(leadsQuery.data?.meta.total ?? 0);
	const pageCount = $derived(Math.max(1, Math.ceil(total / pageSize)));
	const loading = $derived(leadsQuery.isPending);
	const isFetching = $derived(leadsQuery.isFetching);
	const queryError = $derived(leadsQuery.error ? t().admin.loadFail : '');
	const activeFilterCount = $derived((fName.trim() ? 1 : 0) + (fEmail.trim() ? 1 : 0) + (fCompany.trim() ? 1 : 0) + (fMessage.trim() ? 1 : 0) + (from || to ? 1 : 0));
	let selected = $state<number[]>([]);
	const allSelected = $derived(items.length > 0 && items.every((lead) => selected.includes(lead.id)));
	const someSelected = $derived(selected.length > 0 && !allSelected);
	$effect(() => { params; selected = []; });

	function toggleAll(checked: boolean) {
		selected = checked ? items.map((lead) => lead.id) : [];
	}

	function toggleOne(id: number, checked: boolean) {
		selected = checked ? [...selected, id] : selected.filter((item) => item !== id);
	}

	function exportSelected() {
		const rows = items.filter((lead) => selected.includes(lead.id));
		if (!rows.length) return;
		const header = ['name', 'email', 'company', 'volume', 'message', 'createdAt'];
		const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
		const csv = [
			header.map(escape).join(','),
			...rows.map((lead) =>
				[lead.name, lead.email, lead.company, lead.volume, lead.message, lead.createdAt]
					.map(escape)
					.join(',')
			)
		].join('\n');
		const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
		const link = document.createElement('a');
		link.href = url;
		link.download = 'leads.csv';
		link.click();
		URL.revokeObjectURL(url);
		toast.success(t().admin.exported);
		selected = [];
	}
	$effect(() => { if (!leadsQuery.isPending && items.length === 0 && currentPage > 1 && total > 0) { currentPage = 1; void gotoSamePage(searchFor(1)); } });
	$effect(() => { if (currentPage < pageCount && authed && canView) { const next = { ...params, page: currentPage + 1 }; queryClient.prefetchQuery({ queryKey: qk.leads(next), staleTime: 30_000, queryFn: async ({ signal }) => { const p=new URLSearchParams(); p.set('page',String(next.page)); p.set('limit',String(next.limit)); p.set('sort',next.sort as string); if(next.name) p.set('name',next.name as string); if(next.email) p.set('email',next.email as string); if(next.company) p.set('company',next.company as string); if(next.message) p.set('message',next.message as string); if(next.from) p.set('from',next.from as string); if(next.to) p.set('to',next.to as string); return fetchJson<{data:LeadRow[];meta:{total:number}}>(`/api/admin/leads?${p.toString()}`,{signal}); }}); } });
	onMount(async () => {
		adminSession.init();
		if (adminSession.user) authed = true;
		else authed = await adminSession.refresh();
		if (!authed) return; const n=readStringParam('name'); if(n) fName=n; const e=readStringParam('email'); if(e) fEmail=e; const c=readStringParam('company'); if(c) fCompany=c; const m=readStringParam('message'); if(m) fMessage=m; from=readStringParam('from')??''; to=readStringParam('to')??''; fNameDebounced=fName.trim(); fEmailDebounced=fEmail.trim(); fCompanyDebounced=fCompany.trim(); fMessageDebounced=fMessage.trim(); const s=readStringParam('sort'); const mSort=s?SORT_FROM_API[s]:null; if(mSort){sortKey=mSort.key; sortDir=mSort.dir;} currentPage=readIntParam('page',1); pageSize=(readIntParam('limit',10,[...PAGE_SIZES]) as 10|25|50|100); });
	function searchFor(page: number){ return buildSearch({ page, limit:pageSize, sort:SORT_API[sortKey][sortDir], name:fNameDebounced, email:fEmailDebounced, company:fCompanyDebounced, message:fMessageDebounced, from, to }); }
	async function applyFilters(){ if(fDebounce){ clearTimeout(fDebounce); fDebounce=null; } fNameDebounced=fName.trim(); fEmailDebounced=fEmail.trim(); fCompanyDebounced=fCompany.trim(); fMessageDebounced=fMessage.trim(); currentPage=1; await gotoSamePage(searchFor(1)); }
	function resetFilters(){ fName=''; fEmail=''; fCompany=''; fMessage=''; from=''; to=''; fNameDebounced=''; fEmailDebounced=''; fCompanyDebounced=''; fMessageDebounced=''; void applyFilters(); }
	function toggleSort(key: SortKey){ if(sortKey===key) sortDir=sortDir==='asc'?'desc':'asc'; else {sortKey=key; sortDir=SORT_API[key].default;} currentPage=1; gotoSamePage(searchFor(1)); }
	function ariaSort(key: SortKey): 'ascending' | 'descending' | 'none' { if(sortKey!==key) return 'none'; return sortDir==='asc'?'ascending':'descending'; }
	function sortLabel(key: SortKey, col: string){ const raw=sortKey===key?(sortDir==='asc'?t().admin.sortedAsc:t().admin.sortedDesc):t().admin.sortBy; return raw.replace('{col}',col); }
	function sortIndicator(key: SortKey){ if(sortKey!==key) return '↕'; return sortDir==='asc'?'▲':'▼'; }
	function formatDateTime(value: string | null | undefined){ if(!value) return '—'; const iso=value.includes('T')?value:value.replace(' ','T')+'Z'; const d=new Date(iso); if(Number.isNaN(d.getTime())) return value; const pad=(n:number)=>String(n).padStart(2,'0'); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; }
	function excerpt(message: string){ const oneLine=message.replace(/\s+/g,' ').trim(); return oneLine.length>80?oneLine.slice(0,80)+'…':oneLine; }
	async function setPage(p: number){ const next=Math.max(1,Math.min(pageCount,p)); if(next===currentPage) return; currentPage=next; await gotoSamePage(searchFor(next)); }
	async function setPageSize(s: number){ pageSize=(s as 10|25|50|100); currentPage=1; await gotoSamePage(searchFor(1)); }
	let fDebounce: ReturnType<typeof setTimeout> | null = null;
	function onFilterInput(){ if(fDebounce) clearTimeout(fDebounce); fDebounce=setTimeout(()=>void applyFilters(),1000); }
</script>

<svelte:head><title>{t().admin.leads} — Admin</title></svelte:head>

<div class="w-full space-y-4 px-4 py-6 lg:px-8" class:pb-24={selected.length > 0}>
	<AdminPageHeader title={t().admin.leads} />

	{#if queryError}
		<p class="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{queryError}</p>
	{/if}

	{#if !canView}
		<AdminEmptyState title={t().admin.noAccess} />
	{:else}
		<AdminTableToolbar isFiltered={activeFilterCount > 0} onReset={resetFilters}>
			<Input bind:value={fName} oninput={onFilterInput} placeholder={t().admin.searchName} class="h-8 w-full sm:w-36" />
			<Input bind:value={fEmail} oninput={onFilterInput} placeholder={t().admin.searchEmail} class="h-8 w-full sm:w-44" />
			<Input bind:value={fCompany} oninput={onFilterInput} placeholder={t().admin.companyCol} class="h-8 w-full sm:w-36" />
			<Input bind:value={fMessage} oninput={onFilterInput} placeholder={t().admin.messageCol} class="h-8 w-full sm:w-44" />
			<div class="w-full sm:w-56">
				<DateRangePicker
					{from}
					{to}
					locale={locale.current}
					onChange={(f, value) => {
						from = f;
						to = value;
						void applyFilters();
					}}
				/>
			</div>
			{#if isFetching && !loading}
				<span class="text-xs text-muted-foreground">{t().admin.updating}</span>
			{/if}
			{#snippet actions()}
				<AdminViewOptions
					columns={[
						{ key: 'name', label: t().admin.name },
						{ key: 'email', label: t().admin.email },
						{ key: 'company', label: t().admin.companyCol },
						{ key: 'message', label: t().admin.messageCol },
						{ key: 'created', label: t().admin.createdAt }
					]}
					show={show}
					onToggle={(key) => toggleColumn(key as keyof typeof show)}
				/>
			{/snippet}
		</AdminTableToolbar>

		<div class="overflow-hidden rounded-md border">
			<div class="overflow-x-auto">
				<Table.Root class="min-w-[860px]">
					<Table.Header>
						<Table.Row>
							<Table.Head class="w-10 pr-0">
								<Checkbox checked={allSelected} indeterminate={someSelected} onCheckedChange={(checked) => toggleAll(checked === true)} aria-label={t().admin.selectAll} />
							</Table.Head>
							{#if show.name}
								<Table.Head aria-sort={ariaSort('name')}>
									<button type="button" onclick={() => toggleSort('name')} aria-label={sortLabel('name', t().admin.name)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'name' ? 'text-foreground' : ''}">
										{t().admin.name}
										<span class="text-[10px] {sortKey === 'name' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('name')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if show.email}
								<Table.Head aria-sort={ariaSort('email')}>
									<button type="button" onclick={() => toggleSort('email')} aria-label={sortLabel('email', t().admin.email)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'email' ? 'text-foreground' : ''}">
										{t().admin.email}
										<span class="text-[10px] {sortKey === 'email' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('email')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if show.company}<Table.Head>{t().admin.companyCol}</Table.Head>{/if}
							{#if show.message}<Table.Head>{t().admin.messageCol}</Table.Head>{/if}
							{#if show.created}
								<Table.Head aria-sort={ariaSort('created')}>
									<button type="button" onclick={() => toggleSort('created')} aria-label={sortLabel('created', t().admin.createdAt)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'created' ? 'text-foreground' : ''}">
										{t().admin.createdAt}
										<span class="text-[10px] {sortKey === 'created' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('created')}</span>
									</button>
								</Table.Head>
							{/if}
							<Table.Head class="w-12 text-right">{t().admin.actions}</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#if loading}
							<Table.Row><Table.Cell colspan={colCount} class="h-24 text-center text-muted-foreground">…</Table.Cell></Table.Row>
						{:else if items.length === 0}
							<Table.Row><Table.Cell colspan={colCount} class="h-24 text-center text-muted-foreground">{t().admin.noResults}</Table.Cell></Table.Row>
						{:else}
							{#each items as lead (lead.id)}
								<Table.Row>
									<Table.Cell class="pr-0">
										<Checkbox checked={selected.includes(lead.id)} onCheckedChange={(checked) => toggleOne(lead.id, checked === true)} aria-label={lead.email} />
									</Table.Cell>
									{#if show.name}<Table.Cell class="font-medium">{lead.name}</Table.Cell>{/if}
									{#if show.email}<Table.Cell>{lead.email}</Table.Cell>{/if}
									{#if show.company}<Table.Cell>{lead.company ?? '—'}</Table.Cell>{/if}
									{#if show.message}<Table.Cell class="max-w-xs truncate text-muted-foreground">{excerpt(lead.message)}</Table.Cell>{/if}
									{#if show.created}<Table.Cell class="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(lead.createdAt)}</Table.Cell>{/if}
									<Table.Cell class="text-right">
										<DropdownMenu.Root>
											<DropdownMenu.Trigger>
												{#snippet child({ props })}
													<Button {...props} variant="ghost" size="icon-sm" aria-label={t().admin.actions}>
														<MoreHorizontal class="size-4" />
													</Button>
												{/snippet}
											</DropdownMenu.Trigger>
											<DropdownMenu.Content align="end">
												<DropdownMenu.Item onSelect={() => goto(localize(`/admin/leads/${lead.id}`, locale.current))}>
													<Eye class="size-4" />
													{t().admin.view}
												</DropdownMenu.Item>
											</DropdownMenu.Content>
										</DropdownMenu.Root>
									</Table.Cell>
								</Table.Row>
							{/each}
						{/if}
					</Table.Body>
				</Table.Root>
			</div>
		</div>

		<AdminPagination
			total={total}
			page={currentPage}
			pageCount={pageCount}
			pageSize={pageSize}
			onPage={setPage}
			onPageSize={setPageSize}
		/>
	{/if}
</div>

<AdminBulkActions count={selected.length} entityName={t().admin.leads} onClear={() => (selected = [])}>
	<Button variant="outline" size="icon-sm" class="size-8" onclick={exportSelected} aria-label={t().admin.exportSelected} title={t().admin.exportSelected}>
		<Download class="size-4" />
	</Button>
</AdminBulkActions>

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
	import AdminFacetedFilter from '$lib/components/admin/AdminFacetedFilter.svelte';
	import DateRangePicker from '$lib/components/DateRangePicker.svelte';
	import AdminPagination from '$lib/components/admin/AdminPagination.svelte';
	import AdminEmptyState from '$lib/components/admin/AdminEmptyState.svelte';
	import AdminBulkActions from '$lib/components/admin/AdminBulkActions.svelte';
	import AdminConfirmDialog from '$lib/components/admin/AdminConfirmDialog.svelte';
	import LeadStatusBadge from '$lib/components/admin/LeadStatusBadge.svelte';
	import LeadStatusMenu from '$lib/components/admin/LeadStatusMenu.svelte';
	import { LEAD_STATUSES, type LeadStatus } from '$lib/lead-status';
	import * as Table from '$lib/components/ui/table/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Checkbox } from '$lib/components/ui/checkbox/index.js';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Eye from '@lucide/svelte/icons/eye';
	import Download from '@lucide/svelte/icons/download';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import PanelRight from '@lucide/svelte/icons/panel-right';
	import Archive from '@lucide/svelte/icons/archive';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import X from '@lucide/svelte/icons/x';
	import { toast } from 'svelte-sonner';

	type LeadView = 'active' | 'archived' | 'trash';
	type LeadRow = { id: number; name: string; email: string; company: string | null; volume: string | null; message: string; status: LeadStatus; archivedAt: string | null; deletedAt: string | null; createdAt?: string | null; };
	type SortKey = 'name' | 'email' | 'created' | 'status';
	const SORT_API: Record<SortKey, { asc: string; desc: string; default: 'asc' | 'desc' }> = {
		name: { asc: 'name_asc', desc: 'name_desc', default: 'asc' },
		email: { asc: 'email_asc', desc: 'email_desc', default: 'asc' },
		created: { asc: 'created_asc', desc: 'created_desc', default: 'desc' },
		status: { asc: 'status_asc', desc: 'status_desc', default: 'asc' }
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
	let fStatuses = $state<LeadStatus[]>([]);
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
	let view = $state<LeadView>('active');
	let show = $state({ created: true, name: true, email: true, company: true, message: true, status: true });
	const showCount = $derived([show.created, show.name, show.email, show.company, show.message, show.status].filter(Boolean).length);
	let detail = $state<LeadRow | null>(null);
	let statusBusy = $state<number | null>(null);
	let stateBusy = $state<number | null>(null);
	let bulkBusy = $state(false);
	let deleteIds = $state<number[]>([]);
	let deleting = $state(false);
	let deleteError = $state('');
	const colCount = $derived(2 + showCount - (detail && show.message ? 1 : 0));
	function toggleColumn(key: keyof typeof show) { show = { ...show, [key]: !show[key] }; }
	const canView = $derived(adminSession.can('leads.read'));
	const canWrite = $derived(adminSession.can('leads.write'));
	const canDelete = $derived(adminSession.can('leads.delete'));
	const queryClient = useQueryClient();
	const params = $derived({ page: currentPage, limit: pageSize, sort: SORT_API[sortKey][sortDir], view, name: fNameDebounced, email: fEmailDebounced, company: fCompanyDebounced, message: fMessageDebounced, statuses: fStatuses.join(','), from, to });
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
			p.set('view', params.view);
			if (params.name) p.set('name', params.name as string);
			if (params.email) p.set('email', params.email as string);
			if (params.company) p.set('company', params.company as string);
			if (params.message) p.set('message', params.message as string);
			if (params.statuses) p.set('statuses', params.statuses);
			if (params.from) p.set('from', params.from);
			if (params.to) p.set('to', params.to);
			return fetchJson<{ data: LeadRow[]; meta: { total: number; counts?: { active: number; archived: number; trash: number } } }>(`/api/admin/leads?${p.toString()}`, { signal });
		}
	}));
	const items = $derived(leadsQuery.data?.data ?? []);
	const detailIndex = $derived(detail ? items.findIndex((lead) => lead.id === detail!.id) : -1);
	const counts = $derived(leadsQuery.data?.meta.counts ?? { active: 0, archived: 0, trash: 0 });
	const total = $derived(leadsQuery.data?.meta.total ?? 0);
	const deleteDescription = $derived.by(() => {
		if (!deleteIds.length) return '';
		if (deleteIds.length > 1) return `${deleteIds.length} ${t().admin.selected}`;
		const lead = items.find((row) => row.id === deleteIds[0]) ?? (detail?.id === deleteIds[0] ? detail : null);
		return lead ? `${lead.name} — ${lead.email}` : '';
	});
	const viewTabs = $derived([
		{ key: 'active' as const, label: t().admin.active, count: counts.active },
		{ key: 'archived' as const, label: t().admin.archived, count: counts.archived },
		{ key: 'trash' as const, label: t().admin.trash, count: counts.trash }
	]);
	const pageCount = $derived(Math.max(1, Math.ceil(total / pageSize)));
	const loading = $derived(leadsQuery.isPending);
	const isFetching = $derived(leadsQuery.isFetching);
	const queryError = $derived(leadsQuery.error ? t().admin.loadFail : '');
	const activeFilterCount = $derived((fName.trim() ? 1 : 0) + (fEmail.trim() ? 1 : 0) + (fCompany.trim() ? 1 : 0) + (fMessage.trim() ? 1 : 0) + fStatuses.length + (from || to ? 1 : 0));
	let selected = $state<number[]>([]);
	const allSelected = $derived(items.length > 0 && items.every((lead) => selected.includes(lead.id)));
	const someSelected = $derived(selected.length > 0 && !allSelected);
	$effect(() => { params; selected = []; detail = null; });

	function toggleAll(checked: boolean) {
		selected = checked ? items.map((lead) => lead.id) : [];
	}

	function toggleOne(id: number, checked: boolean) {
		selected = checked ? [...selected, id] : selected.filter((item) => item !== id);
	}

	function exportSelected() {
		const rows = items.filter((lead) => selected.includes(lead.id));
		if (!rows.length) return;
		const header = ['name', 'email', 'company', 'volume', 'message', 'status', 'archivedAt', 'deletedAt', 'createdAt'];
		const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
		const csv = [
			header.map(escape).join(','),
			...rows.map((lead) =>
				[lead.name, lead.email, lead.company, lead.volume, lead.message, lead.status, lead.archivedAt, lead.deletedAt, lead.createdAt]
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
	$effect(() => { if (currentPage < pageCount && authed && canView) { const next = { ...params, page: currentPage + 1 }; queryClient.prefetchQuery({ queryKey: qk.leads(next), staleTime: 30_000, queryFn: async ({ signal }) => { const p=new URLSearchParams(); p.set('page',String(next.page)); p.set('limit',String(next.limit)); p.set('sort',next.sort as string); p.set('view',String(next.view)); if(next.name) p.set('name',next.name as string); if(next.email) p.set('email',next.email as string); if(next.company) p.set('company',next.company as string); if(next.message) p.set('message',next.message as string); if(next.statuses) p.set('statuses',next.statuses); if(next.from) p.set('from',next.from as string); if(next.to) p.set('to',next.to as string); return fetchJson<{data:LeadRow[];meta:{total:number;counts?:{active:number;archived:number;trash:number}}}>(`/api/admin/leads?${p.toString()}`,{signal}); }}); } });
	onMount(async () => {
		adminSession.init();
		if (adminSession.user) authed = true;
		else authed = await adminSession.refresh();
		if (!authed) return; const n=readStringParam('name'); if(n) fName=n; const e=readStringParam('email'); if(e) fEmail=e; const c=readStringParam('company'); if(c) fCompany=c; const m=readStringParam('message'); if(m) fMessage=m; const st=readStringParam('statuses'); if(st) fStatuses=st.split(',').filter((v): v is LeadStatus => (LEAD_STATUSES as readonly string[]).includes(v)); const v=readStringParam('view', ['active','archived','trash']); if(v) view=v as LeadView; from=readStringParam('from')??''; to=readStringParam('to')??''; fNameDebounced=fName.trim(); fEmailDebounced=fEmail.trim(); fCompanyDebounced=fCompany.trim(); fMessageDebounced=fMessage.trim(); const s=readStringParam('sort'); const mSort=s?SORT_FROM_API[s]:null; if(mSort){sortKey=mSort.key; sortDir=mSort.dir;} currentPage=readIntParam('page',1); pageSize=(readIntParam('limit',10,[...PAGE_SIZES]) as 10|25|50|100); });
	function searchFor(page: number){ return buildSearch({ page, limit:pageSize, sort:SORT_API[sortKey][sortDir], view: view === 'active' ? undefined : view, name:fNameDebounced, email:fEmailDebounced, company:fCompanyDebounced, message:fMessageDebounced, statuses:fStatuses.join(','), from, to }); }
	async function applyFilters(){ if(fDebounce){ clearTimeout(fDebounce); fDebounce=null; } fNameDebounced=fName.trim(); fEmailDebounced=fEmail.trim(); fCompanyDebounced=fCompany.trim(); fMessageDebounced=fMessage.trim(); currentPage=1; await gotoSamePage(searchFor(1)); }
	function resetFilters(){ fName=''; fEmail=''; fCompany=''; fMessage=''; fStatuses=[]; from=''; to=''; fNameDebounced=''; fEmailDebounced=''; fCompanyDebounced=''; fMessageDebounced=''; void applyFilters(); }
	function toggleSort(key: SortKey){ if(sortKey===key) sortDir=sortDir==='asc'?'desc':'asc'; else {sortKey=key; sortDir=SORT_API[key].default;} currentPage=1; gotoSamePage(searchFor(1)); }
	function ariaSort(key: SortKey): 'ascending' | 'descending' | 'none' { if(sortKey!==key) return 'none'; return sortDir==='asc'?'ascending':'descending'; }
	function sortLabel(key: SortKey, col: string){ const raw=sortKey===key?(sortDir==='asc'?t().admin.sortedAsc:t().admin.sortedDesc):t().admin.sortBy; return raw.replace('{col}',col); }
	function sortIndicator(key: SortKey){ if(sortKey!==key) return '↕'; return sortDir==='asc'?'▲':'▼'; }
	function formatDateTime(value: string | null | undefined){ if(!value) return '—'; const iso=value.includes('T')?value:value.replace(' ','T')+'Z'; const d=new Date(iso); if(Number.isNaN(d.getTime())) return value; const pad=(n:number)=>String(n).padStart(2,'0'); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; }
	function excerpt(message: string){ const oneLine=message.replace(/\s+/g,' ').trim(); return oneLine.length>80?oneLine.slice(0,80)+'…':oneLine; }
	function initials(name: string): string {
		const parts = name.trim().split(/\s+/).filter(Boolean);
		if (parts.length === 0) return '';
		if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
		return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
	}
	function statusLabel(value: LeadStatus): string {
		if (value === 'new') return t().admin.leadStatusNew;
		if (value === 'read') return t().admin.leadStatusRead;
		if (value === 'contacted') return t().admin.leadStatusContacted;
		if (value === 'won') return t().admin.leadStatusWon;
		return t().admin.leadStatusLost;
	}
	const statusOptions = $derived(LEAD_STATUSES.map((value) => ({ value, label: statusLabel(value) })));

	function openDetail(lead: LeadRow) {
		detail = lead;
		if (view === 'active' && canWrite && lead.status === 'new' && !lead.archivedAt && !lead.deletedAt) {
			void setLeadStatus(lead, 'read', true);
		}
	}
	function closeDetail() { detail = null; }
	function stepDetail(dir: -1 | 1) {
		if (detailIndex < 0 || items.length === 0) return;
		detail = items[(detailIndex + dir + items.length) % items.length];
	}
	function onWindowKeydown(event: KeyboardEvent) {
		if (!detail) return;
		if (event.key === 'Escape') { closeDetail(); return; }
		const target = event.target as HTMLElement | null;
		if (target?.closest('input,textarea,select,[contenteditable="true"]')) return;
		if (event.key === 'ArrowDown') { event.preventDefault(); stepDetail(1); }
		else if (event.key === 'ArrowUp') { event.preventDefault(); stepDetail(-1); }
	}
	async function setLeadStatus(lead: LeadRow, status: LeadStatus, silent = false) {
		if (!canWrite || statusBusy !== null || lead.status === status) return;
		statusBusy = lead.id;
		try {
			const res = await adminSession.api(`/api/admin/leads/${lead.id}`, {
				method: 'PATCH',
				body: JSON.stringify({ status })
			});
			if (!res.ok) throw new Error('save');
			if (detail?.id === lead.id) detail = { ...detail, status };
			queryClient.invalidateQueries({ queryKey: ['admin', 'leads'] });
			if (!silent) toast.success(t().admin.saved);
		} catch {
			toast.error(t().admin.loadFail);
		} finally {
			statusBusy = null;
		}
	}

	function setView(next: LeadView) {
		if (next === view) return;
		view = next;
		selected = [];
		detail = null;
		currentPage = 1;
		void gotoSamePage(searchFor(1));
	}

	async function setLeadState(lead: LeadRow, action: 'archive' | 'unarchive' | 'trash' | 'restore') {
		if (!canWrite || stateBusy !== null) return;
		stateBusy = lead.id;
		try {
			const res = await adminSession.api('/api/admin/leads/bulk', {
				method: 'POST',
				body: JSON.stringify({ ids: [lead.id], action })
			});
			if (!res.ok) throw new Error('save');
			detail = null;
			queryClient.invalidateQueries({ queryKey: ['admin', 'leads'] });
			toast.success(t().admin.saved);
		} catch {
			toast.error(t().admin.loadFail);
		} finally {
			stateBusy = null;
		}
	}

	async function bulkAction(action: 'archive' | 'unarchive' | 'trash' | 'restore') {
		if (!selected.length || bulkBusy) return;
		bulkBusy = true;
		try {
			const res = await adminSession.api('/api/admin/leads/bulk', {
				method: 'POST',
				body: JSON.stringify({ ids: selected, action })
			});
			if (!res.ok) throw new Error('save');
			selected = [];
			detail = null;
			queryClient.invalidateQueries({ queryKey: ['admin', 'leads'] });
			toast.success(t().admin.saved);
		} catch {
			toast.error(t().admin.loadFail);
		} finally {
			bulkBusy = false;
		}
	}

	async function bulkSetStatus(status: LeadStatus) {
		if (!selected.length || bulkBusy) return;
		bulkBusy = true;
		try {
			const res = await adminSession.api('/api/admin/leads/bulk', {
				method: 'POST',
				body: JSON.stringify({ ids: selected, status })
			});
			if (!res.ok) throw new Error('save');
			selected = [];
			detail = null;
			queryClient.invalidateQueries({ queryKey: ['admin', 'leads'] });
			toast.success(t().admin.saved);
		} catch {
			toast.error(t().admin.loadFail);
		} finally {
			bulkBusy = false;
		}
	}

	function askDelete(ids: number[]) {
		if (!ids.length) return;
		deleteError = '';
		deleteIds = [...ids];
	}

	async function deletePermanently() {
		if (!deleteIds.length || deleting) return;
		deleting = true;
		deleteError = '';
		try {
			const res = await adminSession.api('/api/admin/leads/bulk-delete', {
				method: 'POST',
				body: JSON.stringify({ ids: deleteIds })
			});
			if (!res.ok) {
				deleteError = t().admin.loadFail;
				return;
			}
			const removed = deleteIds;
			deleteIds = [];
			selected = selected.filter((id) => !removed.includes(id));
			if (detail && removed.includes(detail.id)) detail = null;
			queryClient.invalidateQueries({ queryKey: ['admin', 'leads'] });
			toast.success(t().admin.saved);
		} catch {
			deleteError = t().admin.loadFail;
		} finally {
			deleting = false;
		}
	}

	async function setPage(p: number){ const next=Math.max(1,Math.min(pageCount,p)); if(next===currentPage) return; currentPage=next; await gotoSamePage(searchFor(next)); }
	async function setPageSize(s: number){ pageSize=(s as 10|25|50|100); currentPage=1; await gotoSamePage(searchFor(1)); }
	let fDebounce: ReturnType<typeof setTimeout> | null = null;
	function onFilterInput(){ if(fDebounce) clearTimeout(fDebounce); fDebounce=setTimeout(()=>void applyFilters(),1000); }
</script>

<svelte:head><title>{t().admin.leads} — Admin</title></svelte:head>
<svelte:window onkeydown={onWindowKeydown} />

<div class="w-full space-y-4 px-4 py-6 lg:px-8" class:pb-24={selected.length > 0}>
	<AdminPageHeader title={t().admin.leads} />

	{#if queryError}
		<p class="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{queryError}</p>
	{/if}

	{#if !canView}
		<AdminEmptyState title={t().admin.noAccess} />
	{:else}
		<div class="flex items-center gap-1 overflow-x-auto border-b">
			{#each viewTabs as tab (tab.key)}
				<button
					type="button"
					onclick={() => setView(tab.key)}
					aria-pressed={view === tab.key}
					class="-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition {view === tab.key ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}"
				>
					{tab.label}
					<span
						class="inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold {view === tab.key ? 'bg-foreground text-background' : 'bg-band text-muted-foreground'}"
					>
						{tab.count}
					</span>
				</button>
			{/each}
		</div>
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
			<AdminFacetedFilter
				title={t().admin.leadStatus}
				values={fStatuses}
				options={statusOptions}
				onChange={(values) => {
					fStatuses = values as LeadStatus[];
					void applyFilters();
				}}
			/>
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
						{ key: 'created', label: t().admin.createdAt },
						{ key: 'status', label: t().admin.leadStatus }
					]}
					show={show}
					onToggle={(key) => toggleColumn(key as keyof typeof show)}
				/>
			{/snippet}
		</AdminTableToolbar>

		<div class="overflow-hidden rounded-md border">
			<div class="flex items-stretch">
				<div class="min-w-0 flex-1 overflow-x-auto">
					<Table.Root class={detail ? 'min-w-[760px]' : 'min-w-[980px]'}>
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
							{#if show.message && !detail}<Table.Head>{t().admin.messageCol}</Table.Head>{/if}
							{#if show.created}
								<Table.Head aria-sort={ariaSort('created')}>
									<button type="button" onclick={() => toggleSort('created')} aria-label={sortLabel('created', t().admin.createdAt)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'created' ? 'text-foreground' : ''}">
										{t().admin.createdAt}
										<span class="text-[10px] {sortKey === 'created' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('created')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if show.status}
								<Table.Head aria-sort={ariaSort('status')}>
									<button type="button" onclick={() => toggleSort('status')} aria-label={sortLabel('status', t().admin.leadStatus)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'status' ? 'text-foreground' : ''}">
										{t().admin.leadStatus}
										<span class="text-[10px] {sortKey === 'status' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('status')}</span>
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
								<Table.Row
									class="cursor-pointer"
									data-state={detail?.id === lead.id ? 'selected' : undefined}
									onclick={(event) => {
										const target = event.target as HTMLElement;
										if (target.closest('a,button,[role="checkbox"]')) return;
										openDetail(lead);
									}}
								>
									<Table.Cell class="pr-0">
										<Checkbox checked={selected.includes(lead.id)} onCheckedChange={(checked) => toggleOne(lead.id, checked === true)} aria-label={lead.email} />
									</Table.Cell>
									{#if show.name}
										<Table.Cell class="font-medium">
											{#if lead.status === 'new' && !lead.archivedAt && !lead.deletedAt}
												<span class="mr-1.5 inline-block size-1.5 rounded-full bg-sky-500" aria-hidden="true"></span>
											{/if}
											<span class:line-through={!!lead.deletedAt}>{lead.name}</span>
											{#if lead.deletedAt}
												<span class="ms-1.5 rounded-sm border border-destructive/30 bg-destructive/10 px-1.5 py-0.5 text-[10px] font-semibold text-destructive">{t().admin.trashed}</span>
											{:else if lead.archivedAt}
												<span class="ms-1.5 rounded-sm border px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">{t().admin.archived}</span>
											{/if}
										</Table.Cell>
									{/if}
									{#if show.email}<Table.Cell>{lead.email}</Table.Cell>{/if}
									{#if show.company}<Table.Cell>{lead.company ?? '—'}</Table.Cell>{/if}
									{#if show.message && !detail}
										<Table.Cell class="max-w-xs text-muted-foreground">
											<div class="flex items-center gap-2">
												<span class="min-w-0 flex-1 truncate">{excerpt(lead.message)}</span>
												<button
													type="button"
													class="shrink-0 text-xs font-medium text-primary hover:underline"
													onclick={(event) => {
														event.stopPropagation();
														openDetail(lead);
													}}
													aria-label={`${t().admin.view}: ${lead.name}`}
												>
													{t().admin.view}
												</button>
											</div>
										</Table.Cell>
									{/if}
									{#if show.created}<Table.Cell class="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(lead.createdAt)}</Table.Cell>{/if}
									{#if show.status}<Table.Cell><LeadStatusBadge status={lead.status} /></Table.Cell>{/if}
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
												<DropdownMenu.Item onSelect={() => openDetail(lead)}>
													<PanelRight class="size-4" />
													{t().admin.view}
												</DropdownMenu.Item>
												<DropdownMenu.Item onSelect={() => goto(localize(`/admin/leads/${lead.id}`, locale.current))}>
													<Eye class="size-4" />
													{t().admin.openFullPage}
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

				{#if detail}
					<button
						type="button"
						class="fixed inset-0 z-40 bg-black/30 lg:hidden"
						onclick={closeDetail}
						aria-label={t().admin.close}
					></button>
					<aside
						class="fixed inset-y-0 right-0 z-50 flex w-[420px] max-w-[92vw] flex-col border-l bg-background shadow-xl lg:static lg:z-auto lg:w-[380px] lg:shrink-0 lg:shadow-none"
						aria-label={t().admin.leadDetails}
					>
						<header class="flex items-start justify-between gap-3 border-b p-4">
							<div class="flex min-w-0 items-center gap-2.5">
								<div class="flex size-9 shrink-0 items-center justify-center rounded-full bg-band text-xs font-bold text-muted-foreground">
									{initials(detail.name)}
								</div>
								<div class="min-w-0">
									<h3 class="truncate text-base leading-tight font-semibold">{detail.name}</h3>
									<p class="text-xs text-muted-foreground">{formatDateTime(detail.createdAt)}</p>
								</div>
							</div>
							<Button variant="ghost" size="icon-sm" onclick={closeDetail} aria-label={t().admin.close}>
								<X class="size-4" />
							</Button>
						</header>

						<div class="flex-1 space-y-4 overflow-auto p-4">
							<div class="flex flex-wrap items-center gap-2">
								<LeadStatusBadge status={detail.status} />
								{#if detail.deletedAt}
									<span class="rounded-sm border border-destructive/30 bg-destructive/10 px-1.5 py-0.5 text-[10px] font-semibold text-destructive">{t().admin.trashed}</span>
								{:else if detail.archivedAt}
									<span class="rounded-sm border px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">{t().admin.archived}</span>
								{/if}
							</div>

							<dl class="grid gap-3 text-sm">
								<div class="grid gap-0.5">
									<dt class="text-xs font-medium text-muted-foreground">{t().admin.email}</dt>
									<dd><a class="underline hover:text-primary" href={`mailto:${detail.email}`}>{detail.email}</a></dd>
								</div>
								<div class="grid gap-0.5">
									<dt class="text-xs font-medium text-muted-foreground">{t().admin.companyCol}</dt>
									<dd>{detail.company?.trim() || '—'}</dd>
								</div>
								<div class="grid gap-0.5">
									<dt class="text-xs font-medium text-muted-foreground">{t().admin.volumeCol}</dt>
									<dd>{detail.volume?.trim() || '—'}</dd>
								</div>
							</dl>

							<div class="border-t pt-4">
								<p class="mb-1.5 text-xs font-medium text-muted-foreground">{t().admin.messageCol}</p>
								<p class="whitespace-pre-line text-sm leading-relaxed text-foreground/90">{detail.message}</p>
							</div>
						</div>

						<div class="flex items-center gap-2 border-t px-4 py-2.5 text-xs text-muted-foreground">
							<Button variant="outline" size="icon-sm" class="size-7" onclick={() => stepDetail(-1)} aria-label={t().admin.prev}>
								<ChevronLeft class="size-4" />
							</Button>
							<Button variant="outline" size="icon-sm" class="size-7" onclick={() => stepDetail(1)} aria-label={t().admin.next}>
								<ChevronRight class="size-4" />
							</Button>
							<span class="ms-auto">{detailIndex + 1} {t().admin.of} {items.length}</span>
						</div>

						<div class="flex flex-wrap items-center gap-2 border-t p-4">
							{#if canWrite}
								{#if !detail.deletedAt}
									<LeadStatusMenu
										status={detail.status}
										disabled={statusBusy === detail.id}
										onSelect={(status) => detail && setLeadStatus(detail, status)}
									/>
								{/if}
								{#if detail.deletedAt}
									<Button variant="outline" size="sm" disabled={stateBusy === detail.id} onclick={() => detail && setLeadState(detail, 'restore')}>
										<RotateCcw class="size-4" />
										{t().admin.restore}
									</Button>
									{#if canDelete}
										<Button variant="destructive" size="sm" onclick={() => askDelete([detail!.id])}>
											<Trash2 class="size-4" />
											{t().admin.deletePermanently}
										</Button>
									{/if}
								{:else if detail.archivedAt}
									<Button variant="outline" size="sm" disabled={stateBusy === detail.id} onclick={() => detail && setLeadState(detail, 'unarchive')}>
										<RotateCcw class="size-4" />
										{t().admin.restore}
									</Button>
									<Button variant="outline" size="sm" disabled={stateBusy === detail.id} onclick={() => detail && setLeadState(detail, 'trash')}>
										<Trash2 class="size-4" />
										{t().admin.trash}
									</Button>
								{:else}
									<Button variant="outline" size="sm" disabled={stateBusy === detail.id} onclick={() => detail && setLeadState(detail, 'archive')}>
										<Archive class="size-4" />
										{t().admin.archive}
									</Button>
									<Button variant="outline" size="sm" disabled={stateBusy === detail.id} onclick={() => detail && setLeadState(detail, 'trash')}>
										<Trash2 class="size-4" />
										{t().admin.trash}
									</Button>
								{/if}
							{/if}
							<Button variant="outline" size="sm" class="ms-auto" onclick={() => goto(localize(`/admin/leads/${detail!.id}`, locale.current))}>
								{t().admin.openFullPage}
							</Button>
						</div>
					</aside>
				{/if}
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
	{#if canWrite && view !== 'trash'}
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button {...props} variant="outline" size="sm" disabled={bulkBusy} class="h-8 gap-1.5">
						{t().admin.setStatus}
						<ChevronDown class="size-3.5" />
					</Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="start" side="top">
				{#each LEAD_STATUSES as value (value)}
					<DropdownMenu.Item onSelect={() => void bulkSetStatus(value)}>
						<LeadStatusBadge status={value} />
					</DropdownMenu.Item>
				{/each}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	{/if}
	{#if canWrite}
		{#if view === 'active'}
			<Button variant="outline" size="icon-sm" class="size-8" disabled={bulkBusy} onclick={() => void bulkAction('archive')} aria-label={t().admin.archive} title={t().admin.archive}>
				<Archive class="size-4" />
			</Button>
			<Button variant="outline" size="icon-sm" class="size-8" disabled={bulkBusy} onclick={() => void bulkAction('trash')} aria-label={t().admin.trash} title={t().admin.trash}>
				<Trash2 class="size-4" />
			</Button>
		{:else if view === 'archived'}
			<Button variant="outline" size="icon-sm" class="size-8" disabled={bulkBusy} onclick={() => void bulkAction('unarchive')} aria-label={t().admin.restore} title={t().admin.restore}>
				<RotateCcw class="size-4" />
			</Button>
			<Button variant="outline" size="icon-sm" class="size-8" disabled={bulkBusy} onclick={() => void bulkAction('trash')} aria-label={t().admin.trash} title={t().admin.trash}>
				<Trash2 class="size-4" />
			</Button>
		{:else}
			<Button variant="outline" size="icon-sm" class="size-8" disabled={bulkBusy} onclick={() => void bulkAction('restore')} aria-label={t().admin.restore} title={t().admin.restore}>
				<RotateCcw class="size-4" />
			</Button>
			{#if canDelete}
				<Button variant="destructive" size="icon-sm" class="size-8" onclick={() => askDelete(selected)} aria-label={t().admin.deletePermanently} title={t().admin.deletePermanently}>
					<Trash2 class="size-4" />
				</Button>
			{/if}
		{/if}
	{/if}
	<Button variant="outline" size="icon-sm" class="size-8" onclick={exportSelected} aria-label={t().admin.exportSelected} title={t().admin.exportSelected}>
		<Download class="size-4" />
	</Button>
</AdminBulkActions>

<AdminConfirmDialog
	open={deleteIds.length > 0}
	title={deleteIds.length === 1 ? t().admin.confirmDeleteLead : t().admin.confirmDeleteSelected}
	description={deleteDescription}
	confirmLabel={t().admin.deletePermanently}
	cancelLabel={t().admin.cancel}
	busy={deleting}
	error={deleteError}
	onOpenChange={(open) => { if (!open) { deleteIds = []; deleteError = ''; } }}
	onConfirm={() => void deletePermanently()}
/>

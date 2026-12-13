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
	import AdminPagination from '$lib/components/admin/AdminPagination.svelte';
	import AdminEmptyState from '$lib/components/admin/AdminEmptyState.svelte';
	import AdminConfirmDialog from '$lib/components/admin/AdminConfirmDialog.svelte';
	import AdminBulkActions from '$lib/components/admin/AdminBulkActions.svelte';
	import * as Table from '$lib/components/ui/table/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Checkbox } from '$lib/components/ui/checkbox/index.js';
	import Plus from '@lucide/svelte/icons/plus';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { toast } from 'svelte-sonner';
	type PermRow = { id: number; slug: string; name: string };
	let confirming = $state<PermRow | null>(null);
	let deleting = $state(false);
	let selected = $state<number[]>([]);
	let bulkConfirm = $state(false);
	let bulkDeleting = $state(false);
	let bulkError = $state('');
	let errorMsg = $state('');
	type SortKey = 'slug' | 'name';
	const SORT_API: Record<SortKey, { asc: string; desc: string; default: 'asc' | 'desc' }> = { slug: { asc: 'slug_asc', desc: 'slug_desc', default: 'asc' }, name: { asc: 'name_asc', desc: 'name_desc', default: 'asc' } };
	const SORT_FROM_API: Record<string, { key: SortKey; dir: 'asc' | 'desc' }> = {};
	for (const [k, v] of Object.entries(SORT_API)) { SORT_FROM_API[v.asc] = { key: k as SortKey, dir: 'asc' }; SORT_FROM_API[v.desc] = { key: k as SortKey, dir: 'desc' }; }
	let sortKey = $state<SortKey>('slug');
	let sortDir = $state<'asc' | 'desc'>('asc');
	let currentPage = $state(1);
	let pageSize = $state<10 | 25 | 50 | 100>(10);
	let fSlug = $state('');
	let fName = $state('');
	let fSlugDebounced = $state('');
	let fNameDebounced = $state('');
	let authed = $state(false);
	let show = $state({ slug: true, name: true });
	const canView = $derived(adminSession.can('roles.manage'));
	function currentSortApi(){ const m=SORT_API[sortKey]; return sortDir==='asc'?m.asc:m.desc; }
	function currentSearchHref(){ return buildSearch({ page: currentPage, limit: pageSize, sort: currentSortApi(), slug: fSlugDebounced, name: fNameDebounced }); }
	const queryClient=useQueryClient();
	const params=$derived({ page: currentPage, limit: pageSize, sort: currentSortApi(), slug: fSlugDebounced, name: fNameDebounced });
	const permsQuery=createQuery(()=>({ queryKey: qk.perms(params), enabled: authed&&canView, placeholderData: keepPreviousData, staleTime: 45_000, queryFn: async ({signal})=>{ const p=new URLSearchParams(); p.set('page',String(params.page)); p.set('limit',String(params.limit)); p.set('sort',params.sort as string); if(params.slug) p.set('slug',params.slug); if(params.name) p.set('name',params.name); return fetchJson<{data:PermRow[];meta:{total:number}}>(`/api/admin/permissions?${p.toString()}`,{signal}); }}));
	const items=$derived(permsQuery.data?.data??[]);
	const total=$derived(permsQuery.data?.meta.total??0);
	const pageCount=$derived(Math.max(1,Math.ceil(total/pageSize)));
	const loading=$derived(permsQuery.isPending);
	const isFetching=$derived(permsQuery.isFetching);
	const queryError=$derived(permsQuery.error? t().admin.loadFail:'');
	const displayError=$derived(errorMsg||queryError);
	const activeFilterCount = $derived((fSlug.trim() ? 1 : 0) + (fName.trim() ? 1 : 0));
	const colCount = $derived(2 + [show.slug, show.name].filter(Boolean).length);
	function toggleColumn(key: keyof typeof show) { show = { ...show, [key]: !show[key] }; }
	const allSelected = $derived(items.length > 0 && items.every((p) => selected.includes(p.id)));
	const someSelected = $derived(selected.length > 0 && !allSelected);
	$effect(() => { params; selected = []; });
	function applyFilters(){ if(qDebounce){ clearTimeout(qDebounce); qDebounce=null; } fSlugDebounced=fSlug.trim(); fNameDebounced=fName.trim(); currentPage=1; void gotoSamePage(currentSearchHref()); }
	let qDebounce: ReturnType<typeof setTimeout> | null = null;
	function onSearchInput(){ if(qDebounce) clearTimeout(qDebounce); qDebounce=setTimeout(()=>applyFilters(),1000); }
	function resetFilters(){ fSlug=''; fName=''; fSlugDebounced=''; fNameDebounced=''; currentPage=1; void gotoSamePage(currentSearchHref()); }
	$effect(()=>{ if(!permsQuery.isPending && items.length===0 && currentPage>1 && total>0){ currentPage=1; void gotoSamePage(currentSearchHref()); }});
	$effect(()=>{ if(currentPage<pageCount && authed&&canView){ const next={...params,page:currentPage+1}; queryClient.prefetchQuery({ queryKey: qk.perms(next), staleTime:45_000, queryFn: async({signal})=>{ const p=new URLSearchParams(); p.set('page',String(next.page)); p.set('limit',String(next.limit)); p.set('sort',next.sort as string); if(next.slug) p.set('slug',next.slug as string); if(next.name) p.set('name',next.name as string); return fetchJson<{data:PermRow[];meta:{total:number}}>(`/api/admin/permissions?${p.toString()}`,{signal}); }}); }});
	onMount(async()=>{ adminSession.init(); authed=await adminSession.refresh(); if(!authed) return; const sp=readStringParam('slug'); if(sp) fSlug=sp; const np=readStringParam('name'); if(np) fName=np; fSlugDebounced=fSlug.trim(); fNameDebounced=fName.trim(); const s=readStringParam('sort'); const m=s?SORT_FROM_API[s]:null; if(m){sortKey=m.key; sortDir=m.dir;} currentPage=readIntParam('page',1); pageSize=(readIntParam('limit',10,[...PAGE_SIZES]) as 10|25|50|100); });
	function apiError(json: unknown){ const j=json as {message?:string;errors?:Record<string,string|string[]>}; const e=j.message??Object.values(j.errors??{}).flat().join(' ')??''; if(e.includes('already exists')) return t().admin.duplicate; if(e.includes('assigned')) return t().admin.roleDeleteBlocked; return e||t().admin.loadFail; }
	async function remove(slug:string){ errorMsg=''; deleting=true; try{ const res=await adminSession.api(`/api/admin/permissions/${slug}`,{method:'DELETE'}); if(!res.ok){ errorMsg=apiError(await res.json()); return;} confirming=null; selected=selected.filter((id)=>id!==(items.find((item)=>item.slug===slug)?.id??-1)); toast.success(t().admin.saved); queryClient.invalidateQueries({queryKey:['admin','perms']}); queryClient.invalidateQueries({queryKey: qk.authMe()}); }catch{ errorMsg=t().admin.loadFail; } finally { deleting=false; } }
	function toggleAll(checked: boolean){ selected = checked ? items.map((item)=>item.id) : []; }
	function toggleOne(id: number, checked: boolean){ selected = checked ? [...selected, id] : selected.filter((item)=>item!==id); }
	async function bulkRemove(){ bulkError=''; bulkDeleting=true; const targets=items.filter((item)=>selected.includes(item.id)); const remaining=new Set(selected); const failures:string[]=[]; try{ for(const perm of targets){ try{ const res=await adminSession.api(`/api/admin/permissions/${perm.slug}`,{method:'DELETE'}); if(res.ok) remaining.delete(perm.id); else failures.push(perm.name); }catch{ failures.push(perm.name); } } selected=[...remaining]; if(failures.length){ bulkError=`${t().admin.bulkDeleteFailed} ${failures.join(', ')}`; return; } bulkConfirm=false; selected=[]; toast.success(t().admin.saved); queryClient.invalidateQueries({queryKey:['admin','perms']}); queryClient.invalidateQueries({queryKey: qk.authMe()}); } finally { bulkDeleting=false; } }
	function toggleSort(key: SortKey){ if(sortKey===key) sortDir=sortDir==='asc'?'desc':'asc'; else {sortKey=key; sortDir=SORT_API[key].default;} currentPage=1; void (async()=>{ await gotoSamePage(currentSearchHref()); })(); }
	function ariaSort(key: SortKey): 'ascending'|'descending'|'none' { if(sortKey!==key) return 'none'; return sortDir==='asc'?'ascending':'descending'; }
	function sortLabel(key: SortKey, col:string){ const raw=sortKey===key?(sortDir==='asc'?t().admin.sortedAsc:t().admin.sortedDesc):t().admin.sortBy; return raw.replace('{col}',col); }
	function sortIndicator(key: SortKey){ if(sortKey!==key) return '↕'; return sortDir==='asc'?'▲':'▼'; }
	async function setPage(p:number){ const next=Math.max(1,Math.min(pageCount,p)); if(next===currentPage) return; currentPage=next; await gotoSamePage(currentSearchHref()); }
	async function setPageSize(s:number){ pageSize=(s as 10|25|50|100); currentPage=1; await gotoSamePage(currentSearchHref()); }
</script>

<svelte:head><title>{t().admin.permissionsTitle} — Admin</title></svelte:head>

<div class="w-full space-y-4 px-4 py-6 lg:px-8" class:pb-24={selected.length > 0}>
	<AdminPageHeader title={t().admin.permissionsTitle} description={t().admin.permissionsNote}>
		<Button href={localize('/admin/permissions/new', locale.current)}>
			<Plus class="size-4" />
			{t().admin.newItem}
		</Button>
	</AdminPageHeader>

	{#if displayError}
		<p class="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{displayError}</p>
	{/if}

	{#if !canView}
		<AdminEmptyState title={t().admin.noAccess} />
	{:else}
		<AdminTableToolbar isFiltered={activeFilterCount > 0} onReset={resetFilters}>
			<Input bind:value={fSlug} oninput={onSearchInput} placeholder={t().admin.permissionSlug} class="h-8 w-full sm:w-40" />
			<Input bind:value={fName} oninput={onSearchInput} placeholder={t().admin.permissionName} class="h-8 w-full sm:w-48" />
			{#if isFetching && !loading}
				<span class="text-xs text-muted-foreground">{t().admin.updating}</span>
			{/if}
			{#snippet actions()}
				<AdminViewOptions
					columns={[
						{ key: 'slug', label: t().admin.permissionSlug },
						{ key: 'name', label: t().admin.permissionName }
					]}
					show={show}
					onToggle={(key) => toggleColumn(key as keyof typeof show)}
				/>
			{/snippet}
		</AdminTableToolbar>

		<div class="overflow-hidden rounded-md border">
			<div class="overflow-x-auto">
				<Table.Root class="min-w-[560px]">
					<Table.Header>
						<Table.Row>
							<Table.Head class="w-10 pr-0">
								<Checkbox checked={allSelected} indeterminate={someSelected} onCheckedChange={(checked) => toggleAll(checked === true)} aria-label={t().admin.selectAll} />
							</Table.Head>
							{#if show.slug}
								<Table.Head aria-sort={ariaSort('slug')}>
									<button type="button" onclick={() => toggleSort('slug')} aria-label={sortLabel('slug', t().admin.permissionSlug)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'slug' ? 'text-foreground' : ''}">
										{t().admin.permissionSlug}
										<span class="text-[10px] {sortKey === 'slug' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('slug')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if show.name}
								<Table.Head aria-sort={ariaSort('name')}>
									<button type="button" onclick={() => toggleSort('name')} aria-label={sortLabel('name', t().admin.permissionName)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'name' ? 'text-foreground' : ''}">
										{t().admin.permissionName}
										<span class="text-[10px] {sortKey === 'name' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('name')}</span>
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
							{#each items as p (p.id)}
								<Table.Row>
									<Table.Cell class="pr-0">
										<Checkbox checked={selected.includes(p.id)} onCheckedChange={(checked) => toggleOne(p.id, checked === true)} aria-label={p.name} />
									</Table.Cell>
									{#if show.slug}<Table.Cell class="font-mono text-xs font-medium">{p.slug}</Table.Cell>{/if}
									{#if show.name}<Table.Cell>{p.name}</Table.Cell>{/if}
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
												<DropdownMenu.Item onSelect={() => goto(localize(`/admin/permissions/${p.slug}/edit`, locale.current))}>
													<Pencil class="size-4" />
													{t().admin.editItem}
												</DropdownMenu.Item>
												<DropdownMenu.Item variant="destructive" onSelect={() => { errorMsg = ''; confirming = p; }}>
													<Trash2 class="size-4" />
													{t().admin.delete}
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

<AdminConfirmDialog
	open={confirming !== null}
	title={t().admin.confirmDeletePerm}
	description={confirming ? confirming.name : ''}
	confirmLabel={t().admin.yesDelete}
	cancelLabel={t().admin.cancel}
	busy={deleting}
	error={errorMsg}
	onOpenChange={(open) => { if (!open) { confirming = null; errorMsg = ''; } }}
	onConfirm={() => confirming && void remove(confirming.slug)}
/>

<AdminConfirmDialog
	open={bulkConfirm}
	title={t().admin.confirmDeleteSelected}
	description={`${selected.length} ${t().admin.selected}`}
	confirmLabel={t().admin.yesDelete}
	cancelLabel={t().admin.cancel}
	busy={bulkDeleting}
	error={bulkError}
	onOpenChange={(open) => { if (!open) { bulkConfirm = false; bulkError = ''; } }}
	onConfirm={() => void bulkRemove()}
/>

<AdminBulkActions count={selected.length} entityName={t().admin.permissionsTitle} onClear={() => (selected = [])}>
	<Button variant="destructive" size="icon-sm" class="size-8" onclick={() => { bulkError = ''; bulkConfirm = true; }} aria-label={t().admin.deleteSelected} title={t().admin.deleteSelected}>
		<Trash2 class="size-4" />
	</Button>
</AdminBulkActions>

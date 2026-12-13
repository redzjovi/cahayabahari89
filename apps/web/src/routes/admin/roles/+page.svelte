<script lang="ts">
	import { t, locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { adminSession } from '$lib/admin-session.svelte';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { PAGE_SIZES, readIntParam, buildSearch, gotoSamePage } from '$lib/admin-pagination';
	import { createQuery, keepPreviousData, useQueryClient } from '@tanstack/svelte-query';
	import { fetchJson } from '$lib/queries/fetcher';
	import { qk } from '$lib/queries/keys';
	import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
	import AdminViewOptions from '$lib/components/admin/AdminViewOptions.svelte';
	import AdminPagination from '$lib/components/admin/AdminPagination.svelte';
	import AdminEmptyState from '$lib/components/admin/AdminEmptyState.svelte';
	import AdminConfirmDialog from '$lib/components/admin/AdminConfirmDialog.svelte';
	import AdminBulkActions from '$lib/components/admin/AdminBulkActions.svelte';
	import * as Table from '$lib/components/ui/table/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Checkbox } from '$lib/components/ui/checkbox/index.js';
	import Plus from '@lucide/svelte/icons/plus';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { toast } from 'svelte-sonner';
	type RoleRow = { id: number; slug: string; name: string; permissions: string[]; users: number };
	let confirmingRole = $state<RoleRow | null>(null);
	let deleting = $state(false);
	let selected = $state<number[]>([]);
	let bulkConfirm = $state(false);
	let bulkDeleting = $state(false);
	let bulkError = $state('');
	let currentPage = $state(1);
	let pageSize = $state<10 | 25 | 50 | 100>(10);
	let show = $state({ slug: true, name: true, users: true, permissions: true });
	const colCount = $derived(2 + [show.slug, show.name, show.users, show.permissions].filter(Boolean).length);
	function toggleColumn(key: keyof typeof show) { show = { ...show, [key]: !show[key] }; }
	let authed = $state(false);
	let errorMsg = $state('');
	const canView = $derived(adminSession.can('roles.manage'));
	const queryClient = useQueryClient();
	const params = $derived({ page: currentPage, limit: pageSize });
	const rolesQuery = createQuery(() => ({
		queryKey: qk.roles(params),
		enabled: authed && canView,
		placeholderData: keepPreviousData,
		staleTime: 30_000,
		queryFn: async ({ signal }) => {
			const p=new URLSearchParams(); p.set('page',String(params.page)); p.set('limit',String(params.limit));
			return fetchJson<{ data: RoleRow[]; meta: { total: number } }>(`/api/admin/roles?${p.toString()}`, { signal });
		}
	}));
	const items=$derived(rolesQuery.data?.data??[]);
	const total=$derived(rolesQuery.data?.meta.total??0);
	const pageCount=$derived(Math.max(1,Math.ceil(total/pageSize)));
	const loading=$derived(rolesQuery.isPending);
	const isFetching=$derived(rolesQuery.isFetching);
	const queryError=$derived(rolesQuery.error? t().admin.loadFail:'');
	const displayError=$derived(errorMsg||queryError);
	$effect(()=>{ params; selected=[]; });
	$effect(()=>{ if(!rolesQuery.isPending && items.length===0 && currentPage>1 && total>0){ currentPage=1; void gotoSamePage(buildSearch({page:1,limit:pageSize})); }});
	onMount(async()=>{ adminSession.init(); authed=await adminSession.refresh(); if(!authed) return; currentPage=readIntParam('page',1); pageSize=(readIntParam('limit',10,[...PAGE_SIZES]) as 10|25|50|100); });
	function apiError(json: unknown){ const j=json as {message?:string;errors?:Record<string,string|string[]>}; const e=j.message??Object.values(j.errors??{}).flat().join(' ')??''; if(e.includes('assigned')) return t().admin.roleDeleteBlocked; return e||t().admin.loadFail; }
	async function deleteRole(slug:string){ errorMsg=''; deleting=true; try{ const res=await adminSession.api(`/api/admin/roles/${slug}`,{method:'DELETE'}); if(!res.ok){ errorMsg=apiError(await res.json()); return;} confirmingRole=null; selected=selected.filter((id)=>id!==(items.find((item)=>item.slug===slug)?.id??-1)); toast.success(t().admin.saved); queryClient.invalidateQueries({queryKey:['admin','roles']}); queryClient.invalidateQueries({queryKey: qk.authMe()}); }catch{ errorMsg=t().admin.loadFail; } finally { deleting=false; } }
	const allSelected = $derived(items.length > 0 && items.every((r) => selected.includes(r.id)));
	const someSelected = $derived(selected.length > 0 && !allSelected);
	function toggleAll(checked: boolean){ selected = checked ? items.map((item)=>item.id) : []; }
	function toggleOne(id: number, checked: boolean){ selected = checked ? [...selected, id] : selected.filter((item)=>item!==id); }
	async function bulkRemove(){ bulkError=''; bulkDeleting=true; const targets=items.filter((item)=>selected.includes(item.id)); const remaining=new Set(selected); const failures:string[]=[]; try{ for(const role of targets){ try{ const res=await adminSession.api(`/api/admin/roles/${role.slug}`,{method:'DELETE'}); if(res.ok) remaining.delete(role.id); else failures.push(role.name); }catch{ failures.push(role.name); } } selected=[...remaining]; if(failures.length){ bulkError=`${t().admin.bulkDeleteFailed} ${failures.join(', ')}`; return; } bulkConfirm=false; selected=[]; toast.success(t().admin.saved); queryClient.invalidateQueries({queryKey:['admin','roles']}); queryClient.invalidateQueries({queryKey: qk.authMe()}); } finally { bulkDeleting=false; } }
	async function setPage(p:number){ const next=Math.max(1,Math.min(pageCount,p)); if(next===currentPage) return; currentPage=next; await gotoSamePage(buildSearch({page:currentPage,limit:pageSize})); }
	async function setPageSize(s:number){ pageSize=(s as 10|25|50|100); currentPage=1; await gotoSamePage(buildSearch({page:1,limit:pageSize})); }
</script>

<svelte:head><title>{t().admin.roles} — Admin</title></svelte:head>

<div class="w-full space-y-4 px-4 py-6 lg:px-8" class:pb-24={selected.length > 0}>
	<AdminPageHeader title={t().admin.roles}>
		<Button href={localize('/admin/roles/new', locale.current)}>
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
		<div class="flex justify-end">
			<AdminViewOptions
				columns={[
					{ key: 'slug', label: t().admin.roleSlug },
					{ key: 'name', label: t().admin.roleName },
					{ key: 'users', label: t().admin.users },
					{ key: 'permissions', label: t().admin.permissionsTitle }
				]}
				show={show}
				onToggle={(key) => toggleColumn(key as keyof typeof show)}
			/>
		</div>

		<div class="overflow-hidden rounded-md border">
			<div class="overflow-x-auto">
				<Table.Root class="min-w-[760px]">
					<Table.Header>
						<Table.Row>
							<Table.Head class="w-10 pr-0">
								<Checkbox checked={allSelected} indeterminate={someSelected} onCheckedChange={(checked) => toggleAll(checked === true)} aria-label={t().admin.selectAll} />
							</Table.Head>
							{#if show.slug}<Table.Head>{t().admin.roleSlug}</Table.Head>{/if}
							{#if show.name}<Table.Head>{t().admin.roleName}</Table.Head>{/if}
							{#if show.users}<Table.Head class="text-right">{t().admin.users}</Table.Head>{/if}
							{#if show.permissions}<Table.Head>{t().admin.permissionsTitle}</Table.Head>{/if}
							<Table.Head class="w-12 text-right">{t().admin.actions}</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#if loading}
							<Table.Row><Table.Cell colspan={colCount} class="h-24 text-center text-muted-foreground">…</Table.Cell></Table.Row>
						{:else if items.length === 0}
							<Table.Row><Table.Cell colspan={colCount} class="h-24 text-center text-muted-foreground">{t().admin.noResults}</Table.Cell></Table.Row>
						{:else}
							{#each items as r (r.id)}
								<Table.Row>
									<Table.Cell class="pr-0">
										<Checkbox checked={selected.includes(r.id)} onCheckedChange={(checked) => toggleOne(r.id, checked === true)} aria-label={r.name} />
									</Table.Cell>
									{#if show.slug}<Table.Cell class="font-mono text-xs font-medium">{r.slug}</Table.Cell>{/if}
									{#if show.name}<Table.Cell>{r.name}</Table.Cell>{/if}
									{#if show.users}<Table.Cell class="text-right text-muted-foreground">{r.users}</Table.Cell>{/if}
									{#if show.permissions}
										<Table.Cell>
											<div class="flex max-w-[26rem] flex-wrap gap-1">
												{#each r.permissions.slice(0, 4) as permission (permission)}
													<span class="rounded-sm border px-1.5 py-0.5 text-xs text-muted-foreground">{permission}</span>
												{/each}
												{#if r.permissions.length > 4}
													<span class="px-1 text-xs text-muted-foreground">+{r.permissions.length - 4}</span>
												{/if}
											</div>
										</Table.Cell>
									{/if}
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
												<DropdownMenu.Item onSelect={() => goto(localize(`/admin/roles/${r.slug}/edit`, locale.current))}>
													<Pencil class="size-4" />
													{t().admin.editItem}
												</DropdownMenu.Item>
												<DropdownMenu.Item variant="destructive" onSelect={() => { errorMsg = ''; confirmingRole = r; }}>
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
	open={confirmingRole !== null}
	title={t().admin.confirmDeleteRole}
	description={confirmingRole ? confirmingRole.name : ''}
	confirmLabel={t().admin.yesDelete}
	cancelLabel={t().admin.cancel}
	busy={deleting}
	error={errorMsg}
	onOpenChange={(open) => { if (!open) { confirmingRole = null; errorMsg = ''; } }}
	onConfirm={() => confirmingRole && void deleteRole(confirmingRole.slug)}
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

<AdminBulkActions count={selected.length} entityName={t().admin.roles} onClear={() => (selected = [])}>
	<Button variant="destructive" size="icon-sm" class="size-8" onclick={() => { bulkError = ''; bulkConfirm = true; }} aria-label={t().admin.deleteSelected} title={t().admin.deleteSelected}>
		<Trash2 class="size-4" />
	</Button>
</AdminBulkActions>

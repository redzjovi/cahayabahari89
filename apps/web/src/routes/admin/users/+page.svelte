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
	import AdminFacetedFilter from '$lib/components/admin/AdminFacetedFilter.svelte';
	import AdminPagination from '$lib/components/admin/AdminPagination.svelte';
	import AdminEmptyState from '$lib/components/admin/AdminEmptyState.svelte';
	import AdminStatusBadge from '$lib/components/admin/AdminStatusBadge.svelte';
	import AdminBulkActions from '$lib/components/admin/AdminBulkActions.svelte';
	import * as Table from '$lib/components/ui/table/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Checkbox } from '$lib/components/ui/checkbox/index.js';
	import Plus from '@lucide/svelte/icons/plus';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Pencil from '@lucide/svelte/icons/pencil';
	import UserX from '@lucide/svelte/icons/user-x';
	import UserCheck from '@lucide/svelte/icons/user-check';
	import { toast } from 'svelte-sonner';

	type UserRow = { id: number; email: string; name: string; status: string; roles: string[]; createdAt?: string | null };

	const USERS_STATUS_VALUES = ['active', 'suspended'] as const;

	type SortKey = 'email' | 'name' | 'status' | 'created';
	const SORT_API: Record<SortKey, { asc: string; desc: string; default: 'asc' | 'desc' }> = {
		email: { asc: 'email_asc', desc: 'email_desc', default: 'asc' },
		name: { asc: 'name_asc', desc: 'name_desc', default: 'asc' },
		status: { asc: 'status_asc', desc: 'status_desc', default: 'asc' },
		created: { asc: 'created_asc', desc: 'created_desc', default: 'desc' }
	};
	const SORT_FROM_API: Record<string, { key: SortKey; dir: 'asc' | 'desc' }> = {};
	for (const [k, v] of Object.entries(SORT_API)) {
		SORT_FROM_API[v.asc] = { key: k as SortKey, dir: 'asc' };
		SORT_FROM_API[v.desc] = { key: k as SortKey, dir: 'desc' };
	}

	let fEmail = $state('');
	let fName = $state('');
	let fEmailDebounced = $state('');
	let fNameDebounced = $state('');
	let fStatus = $state<'all' | 'active' | 'suspended'>('all');
	let fRole = $state<string[]>([]);
	let from = $state('');
	let to = $state('');
	let sortKey = $state<SortKey>('created');
	let sortDir = $state<'asc' | 'desc'>('desc');
	let currentPage = $state(1);
	let pageSize = $state<10 | 25 | 50 | 100>(10);
	let authed = $state(false);
	let selected = $state<number[]>([]);
	let bulkUpdating = $state(false);
	let show = $state({ email: true, name: true, roles: true, status: true, created: true });
	const showCount = $derived([show.email, show.name, show.roles, show.status, show.created].filter(Boolean).length);
	const colCount = $derived(2 + showCount);
	function toggleColumn(key: keyof typeof show) { show = { ...show, [key]: !show[key] }; }

	function searchFor(page: number) {
		return buildSearch({
			page,
			limit: pageSize,
			sort: SORT_API[sortKey][sortDir],
			email: fEmailDebounced,
			name: fNameDebounced,
			status: fStatus,
			roles: fRole.join(','),
			from,
			to
		});
	}

	const canView = $derived(adminSession.can('users.manage'));
	const queryClient = useQueryClient();

	const params = $derived({
		page: currentPage,
		limit: pageSize,
		sort: SORT_API[sortKey][sortDir],
		email: fEmail.trim(),
		name: fName.trim(),
		status: fStatus,
		roles: fRole.join(','),
		from,
		to
	});

	const usersQuery = createQuery(() => ({
		queryKey: qk.users(params),
		enabled: authed && canView,
		placeholderData: keepPreviousData,
		staleTime: 30_000,
		queryFn: async ({ signal }) => {
			const p = new URLSearchParams();
			p.set('page', String(params.page));
			p.set('limit', String(params.limit));
			p.set('sort', params.sort as string);
			if (params.email) p.set('email', params.email as string);
			if (params.name) p.set('name', params.name as string);
			if (params.status !== 'all') p.set('status', params.status as string);
			if (params.roles) p.set('roles', params.roles);
			if (params.from) p.set('from', params.from);
			if (params.to) p.set('to', params.to);
			return fetchJson<{ data: UserRow[]; meta: { total: number } }>(`/api/admin/users?${p.toString()}`, { signal });
		}
	}));

	const items = $derived(usersQuery.data?.data ?? []);
	const rolesQuery = createQuery(() => ({
		queryKey: qk.roles({ page: 1, limit: 100 }),
		enabled: authed && canView,
		staleTime: 5 * 60_000,
		queryFn: async ({ signal }) => fetchJson<{ data: { slug: string; name: string }[] }>('/api/admin/roles?page=1&limit=100', { signal })
	}));
	const roleOptions = $derived((rolesQuery.data?.data ?? []).map((role) => ({ value: role.slug, label: role.name })));
	const total = $derived(usersQuery.data?.meta.total ?? 0);
	const pageCount = $derived(Math.max(1, Math.ceil(total / pageSize)));
	const loading = $derived(usersQuery.isPending);
	const isFetching = $derived(usersQuery.isFetching);
	const queryError = $derived(usersQuery.error ? t().admin.loadFail : '');
	const displayError = $derived(queryError);
	const activeFilterCount = $derived((fEmail.trim() ? 1 : 0) + (fName.trim() ? 1 : 0) + (fStatus !== 'all' ? 1 : 0) + (fRole.length ? 1 : 0) + (from || to ? 1 : 0));
	const allSelected = $derived(items.length > 0 && items.every((u) => selected.includes(u.id)));
	const someSelected = $derived(selected.length > 0 && !allSelected);
	$effect(() => { params; selected = []; });

	function toggleAll(checked: boolean) {
		selected = checked ? items.map((item) => item.id) : [];
	}

	function toggleOne(id: number, checked: boolean) {
		selected = checked ? [...selected, id] : selected.filter((item) => item !== id);
	}

	async function bulkStatus(status: 'active' | 'suspended') {
		bulkUpdating = true;
		const targets = items.filter((item) => selected.includes(item.id) && item.status !== status);
		const failures: string[] = [];
		try {
			for (const user of targets) {
				try {
					const res = await adminSession.api(`/api/admin/users/${user.id}`, {
						method: 'PATCH',
						body: JSON.stringify({ status })
					});
					if (!res.ok) failures.push(user.email);
				} catch {
					failures.push(user.email);
				}
			}
			if (failures.length) {
				toast.error(`${t().admin.bulkUpdateFailed} ${failures.join(', ')}`);
			} else {
				toast.success(t().admin.saved);
			}
			selected = [];
			queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
		} finally {
			bulkUpdating = false;
		}
	}

	$effect(() => {
		if (!usersQuery.isPending && items.length === 0 && currentPage > 1 && total > 0) {
			currentPage = 1;
			void gotoSamePage(searchFor(1));
		}
	});

	$effect(() => {
		if (currentPage < pageCount && authed && canView) {
			const next = { ...params, page: currentPage + 1 };
			queryClient.prefetchQuery({
				queryKey: qk.users(next),
				staleTime: 30_000,
				queryFn: async ({ signal }) => {
					const p = new URLSearchParams();
					p.set('page', String(next.page));
					p.set('limit', String(next.limit));
					p.set('sort', next.sort as string);
					if (next.email) p.set('email', next.email as string);
					if (next.name) p.set('name', next.name as string);
					if (next.status !== 'all') p.set('status', next.status as string);
					if (next.roles) p.set('roles', next.roles);
					if (next.from) p.set('from', next.from);
					if (next.to) p.set('to', next.to);
					return fetchJson<{ data: UserRow[]; meta: { total: number } }>(`/api/admin/users?${p.toString()}`, { signal });
				}
			});
		}
	});

	onMount(async () => {
		adminSession.init();
		if (adminSession.user) authed = true;
		else authed = await adminSession.refresh();
		if (!authed) return;
		const emailParam = readStringParam('email');
		if (emailParam) fEmail = emailParam;
		const nameParam = readStringParam('name');
		if (nameParam) fName = nameParam;
		fEmailDebounced = fEmail.trim();
		fNameDebounced = fName.trim();
		const statusParam = readStringParam('status', [...USERS_STATUS_VALUES]);
		fStatus = (statusParam as 'active' | 'suspended') ?? 'all';
		fRole = (readStringParam('roles') ?? '').split(',').map((slug) => slug.trim()).filter(Boolean);
		from = readStringParam('from') ?? '';
		to = readStringParam('to') ?? '';
		const sortParam = readStringParam('sort');
		const mapped = sortParam ? SORT_FROM_API[sortParam] : null;
		if (mapped) {
			sortKey = mapped.key;
			sortDir = mapped.dir;
		}
		currentPage = readIntParam('page', 1);
		pageSize = (readIntParam('limit', 10, [...PAGE_SIZES]) as 10 | 25 | 50 | 100);
	});

	async function applyFilters() {
		if (fDebounce) { clearTimeout(fDebounce); fDebounce = null; }
		fEmailDebounced = fEmail.trim();
		fNameDebounced = fName.trim();
		currentPage = 1;
		await gotoSamePage(searchFor(1));
	}

	function resetFilters() {
		fEmail = '';
		fName = '';
		fEmailDebounced = '';
		fNameDebounced = '';
		fStatus = 'all';
		fRole = [];
		from = '';
		to = '';
		void applyFilters();
	}

	function toggleSort(key: SortKey) {
		if (sortKey === key) {
			sortDir = sortDir === 'asc' ? 'desc' : 'asc';
		} else {
			sortKey = key;
			sortDir = SORT_API[key].default;
		}
		currentPage = 1;
		gotoSamePage(searchFor(1));
	}

	function ariaSort(key: SortKey): 'ascending' | 'descending' | 'none' {
		if (sortKey !== key) return 'none';
		return sortDir === 'asc' ? 'ascending' : 'descending';
	}

	function sortLabel(key: SortKey, col: string): string {
		const raw = sortKey === key
			? (sortDir === 'asc' ? t().admin.sortedAsc : t().admin.sortedDesc)
			: t().admin.sortBy;
		return raw.replace('{col}', col);
	}

	function sortIndicator(key: SortKey): string {
		if (sortKey !== key) return '↕';
		return sortDir === 'asc' ? '▲' : '▼';
	}

	function formatDateTime(value: string | null): string {
		if (!value) return '—';
		const iso = value.includes('T') ? value : value.replace(' ', 'T') + 'Z';
		const d = new Date(iso);
		if (Number.isNaN(d.getTime())) return value;
		const pad = (n: number) => String(n).padStart(2, '0');
		return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
	}

	async function setPage(p: number) {
		const next = Math.max(1, Math.min(pageCount, p));
		if (next === currentPage) return;
		currentPage = next;
		await gotoSamePage(searchFor(currentPage));
	}

	async function setPageSize(s: number) {
		pageSize = (s as 10 | 25 | 50 | 100);
		currentPage = 1;
		await gotoSamePage(searchFor(1));
	}

	let fDebounce: ReturnType<typeof setTimeout> | null = null;
	function onFilterInput() {
		if (fDebounce) clearTimeout(fDebounce);
		fDebounce = setTimeout(() => void applyFilters(), 1000);
	}
</script>

<svelte:head><title>{t().admin.users} — Admin</title></svelte:head>

<div class="w-full space-y-4 px-4 py-6 lg:px-8" class:pb-24={selected.length > 0}>
	<AdminPageHeader title={t().admin.users}>
		<Button href={localize('/admin/users/new', locale.current)}>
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
			<Input bind:value={fEmail} oninput={onFilterInput} placeholder={t().admin.searchEmail} class="h-8 w-full sm:w-44" />
			<Input bind:value={fName} oninput={onFilterInput} placeholder={t().admin.searchName} class="h-8 w-full sm:w-40" />
			<AdminFacetedFilter
				title={t().admin.editRoles}
				values={fRole}
				options={roleOptions}
				onChange={(values) => {
					fRole = values;
					void applyFilters();
				}}
			/>
			<AdminFacetedFilter
				title={t().admin.status}
				values={fStatus === 'all' ? [] : [fStatus]}
				multiple={false}
				options={[
					{ value: 'active', label: t().admin.active },
					{ value: 'suspended', label: t().admin.suspended }
				]}
				onChange={(values) => {
					fStatus = (values[0] as 'active' | 'suspended') ?? 'all';
					void applyFilters();
				}}
			/>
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
						{ key: 'email', label: t().admin.email },
						{ key: 'name', label: t().admin.name },
						{ key: 'roles', label: t().admin.editRoles },
						{ key: 'status', label: t().admin.status },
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
							{#if show.email}
								<Table.Head aria-sort={ariaSort('email')}>
									<button type="button" onclick={() => toggleSort('email')} aria-label={sortLabel('email', t().admin.email)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'email' ? 'text-foreground' : ''}">
										{t().admin.email}
										<span class="text-[10px] {sortKey === 'email' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('email')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if show.name}
								<Table.Head aria-sort={ariaSort('name')}>
									<button type="button" onclick={() => toggleSort('name')} aria-label={sortLabel('name', t().admin.name)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'name' ? 'text-foreground' : ''}">
										{t().admin.name}
										<span class="text-[10px] {sortKey === 'name' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('name')}</span>
									</button>
								</Table.Head>
							{/if}
							{#if show.roles}<Table.Head>{t().admin.editRoles}</Table.Head>{/if}
							{#if show.status}
								<Table.Head aria-sort={ariaSort('status')}>
									<button type="button" onclick={() => toggleSort('status')} aria-label={sortLabel('status', t().admin.status)} class="inline-flex items-center gap-1.5 font-medium transition hover:text-foreground {sortKey === 'status' ? 'text-foreground' : ''}">
										{t().admin.status}
										<span class="text-[10px] {sortKey === 'status' ? 'opacity-100' : 'opacity-40'}" aria-hidden="true">{sortIndicator('status')}</span>
									</button>
								</Table.Head>
							{/if}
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
							{#each items as u (u.id)}
								<Table.Row>
									<Table.Cell class="pr-0">
										<Checkbox checked={selected.includes(u.id)} onCheckedChange={(checked) => toggleOne(u.id, checked === true)} aria-label={u.email} />
									</Table.Cell>
									{#if show.email}<Table.Cell class="font-medium">{u.email}</Table.Cell>{/if}
									{#if show.name}<Table.Cell>{u.name}</Table.Cell>{/if}
									{#if show.roles}
										<Table.Cell>
											<div class="flex flex-wrap gap-1">
												{#each u.roles as role (role)}
													<span class="rounded-sm border px-1.5 py-0.5 text-xs text-muted-foreground">{role}</span>
												{:else}
													<span class="text-xs text-muted-foreground">—</span>
												{/each}
											</div>
										</Table.Cell>
									{/if}
									{#if show.status}
										<Table.Cell>
											<AdminStatusBadge
												status={u.status}
												label={u.status === 'active' ? t().admin.active : t().admin.suspended}
											/>
										</Table.Cell>
									{/if}
									{#if show.created}
										<Table.Cell class="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(u.createdAt ?? null)}</Table.Cell>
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
												<DropdownMenu.Item onSelect={() => goto(localize(`/admin/users/${u.id}/edit`, locale.current))}>
													<Pencil class="size-4" />
													{t().admin.editItem}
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

<AdminBulkActions count={selected.length} entityName={t().admin.users} onClear={() => (selected = [])}>
	<Button variant="outline" size="icon-sm" class="size-8" disabled={bulkUpdating} onclick={() => void bulkStatus('suspended')} aria-label={t().admin.suspend} title={t().admin.suspend}>
		<UserX class="size-4" />
	</Button>
	<Button variant="outline" size="icon-sm" class="size-8" disabled={bulkUpdating} onclick={() => void bulkStatus('active')} aria-label={t().admin.reactivate} title={t().admin.reactivate}>
		<UserCheck class="size-4" />
	</Button>
</AdminBulkActions>

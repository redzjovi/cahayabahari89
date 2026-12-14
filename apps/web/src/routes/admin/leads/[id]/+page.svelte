<script lang="ts">
	import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
	import AdminConfirmDialog from '$lib/components/admin/AdminConfirmDialog.svelte';
	import LeadStatusBadge from '$lib/components/admin/LeadStatusBadge.svelte';
	import LeadStatusMenu from '$lib/components/admin/LeadStatusMenu.svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { t, locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { adminSession } from '$lib/admin-session.svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { toast } from 'svelte-sonner';
	import type { LeadStatus } from '$lib/lead-status';
	import Archive from '@lucide/svelte/icons/archive';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Trash2 from '@lucide/svelte/icons/trash-2';

	type LeadRow = {
		id: number; name: string; email: string; company: string | null;
		volume: string | null; message: string; status: LeadStatus;
		archivedAt: string | null; deletedAt: string | null; createdAt?: string | null;
	};

	const id = $derived(Number(page.params.id));

	let lead = $state<LeadRow | null>(null);
	let error = $state('');
	let loading = $state(true);
	let notFound = $state(false);
	let statusBusy = $state(false);
	let stateBusy = $state(false);
	let deleteOpen = $state(false);
	let deleting = $state(false);
	let deleteError = $state('');

	const canView = $derived(adminSession.can('leads.read'));
	const canWrite = $derived(adminSession.can('leads.write'));
	const canDelete = $derived(adminSession.can('leads.delete'));

	function formatDateTime(value: string | null | undefined): string {
		if (!value) return '—';
		const iso = value.includes('T') ? value : value.replace(' ', 'T') + 'Z';
		const d = new Date(iso);
		if (Number.isNaN(d.getTime())) return value;
		const pad = (n: number) => String(n).padStart(2, '0');
		return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
	}

	async function updateStatus(status: LeadStatus, silent = false) {
		if (!lead || !canWrite || statusBusy || lead.status === status || lead.deletedAt) return;
		statusBusy = true;
		error = '';
		try {
			const res = await adminSession.api(`/api/admin/leads/${lead.id}`, {
				method: 'PATCH',
				body: JSON.stringify({ status })
			});
			if (!res.ok) throw new Error('save');
			lead = { ...lead, status };
			if (!silent) toast.success(t().admin.saved);
		} catch {
			error = t().admin.loadFail;
		} finally {
			statusBusy = false;
		}
	}

	async function updateState(action: 'archive' | 'unarchive' | 'trash' | 'restore') {
		if (!lead || !canWrite || stateBusy) return;
		stateBusy = true;
		error = '';
		try {
			const res = await adminSession.api('/api/admin/leads/bulk', {
				method: 'POST',
				body: JSON.stringify({ ids: [lead.id], action })
			});
			if (!res.ok) throw new Error('save');
			const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
			if (action === 'archive') lead = { ...lead, archivedAt: now, deletedAt: null };
			else if (action === 'unarchive') lead = { ...lead, archivedAt: null };
			else if (action === 'trash') lead = { ...lead, deletedAt: now };
			else lead = { ...lead, deletedAt: null };
			toast.success(t().admin.saved);
		} catch {
			error = t().admin.loadFail;
		} finally {
			stateBusy = false;
		}
	}

	async function deletePermanently() {
		if (!lead || deleting) return;
		deleting = true;
		deleteError = '';
		try {
			const res = await adminSession.api('/api/admin/leads/bulk-delete', {
				method: 'POST',
				body: JSON.stringify({ ids: [lead.id] })
			});
			if (!res.ok) {
				deleteError = t().admin.loadFail;
				return;
			}
			deleteOpen = false;
			toast.success(t().admin.saved);
			await goto(localize('/admin/leads', locale.current));
		} catch {
			deleteError = t().admin.loadFail;
		} finally {
			deleting = false;
		}
	}

	onMount(async () => {
		adminSession.init();
		if (adminSession.user) { /* layout already cached */ } else if (!(await adminSession.refresh())) return;
		if (!canView) {
			loading = false;
			return;
		}
		if (!Number.isInteger(id)) {
			notFound = true;
			loading = false;
			return;
		}
		try {
			const res = await adminSession.api(`/api/admin/leads/${id}`);
			if (res.status === 404) {
				notFound = true;
				return;
			}
			if (!res.ok) throw new Error('load');
			lead = ((await res.json()) as { data: LeadRow }).data;
			if (!lead.archivedAt && !lead.deletedAt && lead.status === 'new') void updateStatus('read', true);
		} catch {
			error = t().admin.loadFail;
		} finally {
			loading = false;
		}
	});
</script>

<svelte:head><title>{t().admin.leads} #{id} — Admin</title></svelte:head>

<section class="w-full max-w-3xl px-4 py-6 lg:px-8">
	<AdminPageHeader title={t().admin.leads} description={`#${id}`} />

	{#if !canView}
		<p class="mt-6 rounded-xl border p-6 text-muted-foreground">{t().admin.noAccess}</p>
	{:else if loading}
		<p class="mt-6 text-muted-foreground">…</p>
	{:else if notFound}
		<p class="mt-6 rounded-xl border p-6 text-muted-foreground">404</p>
	{:else}
		{#if error}<p class="mt-4 rounded-lg bg-red-500/10 p-3 text-sm font-medium text-red-500">{error}</p>{/if}
		{#if lead}
			<dl class="mt-6 divide-y divide-line rounded-xl border border bg-card">
				<div class="grid gap-1 px-5 py-3 sm:grid-cols-[160px_1fr] sm:gap-4">
					<dt class="text-sm font-bold text-muted-foreground">{t().admin.name}</dt>
					<dd class="text-sm font-semibold">{lead.name}</dd>
				</div>
				<div class="grid gap-1 px-5 py-3 sm:grid-cols-[160px_1fr] sm:gap-4">
					<dt class="text-sm font-bold text-muted-foreground">{t().admin.leadStatus}</dt>
					<dd class="flex flex-wrap items-center gap-2 text-sm">
						{#if canWrite && !lead.deletedAt}
							<LeadStatusMenu status={lead.status} disabled={statusBusy} onSelect={(status) => void updateStatus(status)} />
						{:else}
							<LeadStatusBadge status={lead.status} />
						{/if}
						{#if lead.deletedAt}
							<span class="rounded-sm border border-destructive/30 bg-destructive/10 px-1.5 py-0.5 text-[10px] font-semibold text-destructive">{t().admin.trashed} · {formatDateTime(lead.deletedAt)}</span>
						{:else if lead.archivedAt}
							<span class="rounded-sm border px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">{t().admin.archived} · {formatDateTime(lead.archivedAt)}</span>
						{/if}
					</dd>
				</div>
				<div class="grid gap-1 px-5 py-3 sm:grid-cols-[160px_1fr] sm:gap-4">
					<dt class="text-sm font-bold text-muted-foreground">{t().admin.email}</dt>
					<dd class="text-sm"><a href="mailto:{lead.email}" class="font-semibold underline hover:text-primary">{lead.email}</a></dd>
				</div>
				<div class="grid gap-1 px-5 py-3 sm:grid-cols-[160px_1fr] sm:gap-4">
					<dt class="text-sm font-bold text-muted-foreground">{t().admin.companyCol}</dt>
					<dd class="text-sm">{lead.company ?? '—'}</dd>
				</div>
				<div class="grid gap-1 px-5 py-3 sm:grid-cols-[160px_1fr] sm:gap-4">
					<dt class="text-sm font-bold text-muted-foreground">{t().admin.volumeCol}</dt>
					<dd class="text-sm">{lead.volume ?? '—'}</dd>
				</div>
				<div class="grid gap-1 px-5 py-3 sm:grid-cols-[160px_1fr] sm:gap-4">
					<dt class="text-sm font-bold text-muted-foreground">{t().admin.messageCol}</dt>
					<dd class="whitespace-pre-wrap text-sm leading-relaxed">{lead.message}</dd>
				</div>
				<div class="grid gap-1 px-5 py-3 sm:grid-cols-[160px_1fr] sm:gap-4">
					<dt class="text-sm font-bold text-muted-foreground">{t().admin.createdAt}</dt>
					<dd class="text-sm">{formatDateTime(lead.createdAt)}</dd>
				</div>
			</dl>

			{#if canWrite}
				<div class="mt-4 flex flex-wrap gap-2">
					{#if lead.deletedAt}
						<Button variant="outline" disabled={stateBusy} onclick={() => void updateState('restore')}>
							<RotateCcw class="size-4" />
							{t().admin.restore}
						</Button>
						{#if canDelete}
							<Button variant="destructive" onclick={() => { deleteError = ''; deleteOpen = true; }}>
								<Trash2 class="size-4" />
								{t().admin.deletePermanently}
							</Button>
						{/if}
					{:else if lead.archivedAt}
						<Button variant="outline" disabled={stateBusy} onclick={() => void updateState('unarchive')}>
							<RotateCcw class="size-4" />
							{t().admin.restore}
						</Button>
						<Button variant="outline" disabled={stateBusy} onclick={() => void updateState('trash')}>
							<Trash2 class="size-4" />
							{t().admin.trash}
						</Button>
					{:else}
						<Button variant="outline" disabled={stateBusy} onclick={() => void updateState('archive')}>
							<Archive class="size-4" />
							{t().admin.archive}
						</Button>
						<Button variant="outline" disabled={stateBusy} onclick={() => void updateState('trash')}>
							<Trash2 class="size-4" />
							{t().admin.trash}
						</Button>
					{/if}
				</div>
			{/if}
		{/if}
	{/if}
</section>

<AdminConfirmDialog
	open={deleteOpen}
	title={t().admin.confirmDeleteLead}
	description={lead ? `${lead.name} — ${lead.email}` : ''}
	confirmLabel={t().admin.deletePermanently}
	cancelLabel={t().admin.cancel}
	busy={deleting}
	error={deleteError}
	onOpenChange={(open) => { if (!open) { deleteOpen = false; deleteError = ''; } }}
	onConfirm={() => void deletePermanently()}
/>

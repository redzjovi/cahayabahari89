<script lang="ts">
	import { t, locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { adminSession } from '$lib/admin-session.svelte';
	import AdminImageGrid from '$lib/components/AdminImageGrid.svelte';
	import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
	import AdminFormCard from '$lib/components/admin/AdminFormCard.svelte';
	import AdminFormField from '$lib/components/admin/AdminFormField.svelte';
	import AdminEmptyState from '$lib/components/admin/AdminEmptyState.svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Textarea } from '$lib/components/ui/textarea/index.js';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import { slugify } from '$lib/slug';
	import { goto } from '$app/navigation';
	import { onMount, onDestroy } from 'svelte';
	import { useQueryClient } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';

	type CatRow = { id: number; slug: string; name: string };
	type PendingFile = { file: File; url: string };

	let cats = $state<CatRow[]>([]);
	let error = $state('');
	let ready = $state(false);

	let fSku = $state('');
	let fName = $state('');
	let fDesc = $state('');
	let fPrice = $state('');
	let fCat = $state('');
	let fStatus = $state('active');
	let pending = $state<PendingFile[]>([]);
	let createdSlug: string | null = $state(null);
	let saving = $state<'idle' | 'product' | 'images'>('idle');
	const busy = $derived(saving !== 'idle');

	const canView = $derived(adminSession.can('products.write'));
	const queryClient = useQueryClient();

	onMount(async () => {
		adminSession.init();
		if (adminSession.user) { /* layout already cached */ } else if (!(await adminSession.refresh())) return;
		if (!canView) { ready = true; return; }
		try {
			const res = await adminSession.api('/api/categories');
			if (res.ok) cats = ((await res.json()) as { data: CatRow[] }).data;
		} catch {
			// categories optional for the form
		}
		ready = true;
	});

	function apiError(json: unknown): string {
		const j = json as { message?: string; errors?: Record<string, string | string[]> };
		const e = j.message ?? Object.values(j.errors ?? {}).flat().join(' ') ?? '';
		if (e.includes('already exists')) return t().admin.duplicate;
		if (e.includes('unknown')) return t().admin.unknownRef;
		return e || t().admin.loadFail;
	}

	const slugPreview = $derived(slugify(fName));

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (busy) return;
		error = '';
		if (!slugPreview) {
			error = t().admin.invalidName;
			return;
		}
		const payload: Record<string, unknown> = {
			name: fName,
			description: fDesc || undefined,
			price: Number(fPrice),
			categoryId: fCat === '' ? undefined : Number(fCat),
			status: fStatus
		};
		if (fSku.trim() !== '') payload.sku = fSku.trim();
		try {
			saving = 'product';
			const res = await adminSession.api('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) });
			if (!res.ok) {
				error = apiError(await res.json());
				return;
			}
			const created = ((await res.json()) as { data: { slug: string } }).data;
			queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
			queryClient.invalidateQueries({ queryKey: ['products'] });
			if (pending.length) {
				saving = 'images';
				const form = new FormData();
				form.set('slug', created.slug);
				for (const p of pending) form.append('files[]', p.file);
				const up = await fetch('/api/admin/images', {
					method: 'POST',
					headers: { authorization: adminSession.authHeader() },
					body: form
				});
				if (!up.ok) {
					// Product exists — stay here with the error and a link onward.
					createdSlug = created.slug;
					error = t().admin.uploadPartial;
					return;
				}
				toast.success(t().admin.created);
				await goto(localize(`/admin/products/${created.slug}/edit`, locale.current));
				return;
			}
			toast.success(t().admin.created);
			await goto(localize('/admin/products', locale.current));
		} catch {
			error = t().admin.loadFail;
		} finally {
			saving = 'idle';
		}
	}

	function pickFiles(files: FileList) {
		for (const f of files) pending.push({ file: f, url: URL.createObjectURL(f) });
	}

	function movePending(index: number, dir: -1 | 1) {
		const to = index + dir;
		if (to < 0 || to >= pending.length) return;
		const [item] = pending.splice(index, 1);
		pending.splice(to, 0, item);
	}

	function dropPending(from: number, to: number) {
		if (from === to || from < 0 || to < 0 || from >= pending.length || to >= pending.length) return;
		const [item] = pending.splice(from, 1);
		pending.splice(to, 0, item);
	}

	function unstage(index: number) {
		const [removed] = pending.splice(index, 1);
		if (removed) URL.revokeObjectURL(removed.url);
	}

	onDestroy(() => {
		for (const p of pending) URL.revokeObjectURL(p.url);
	});
</script>

<svelte:head><title>{t().admin.newProduct} — Admin</title></svelte:head>

<div class="mx-auto w-full max-w-7xl space-y-4 px-4 py-6">
	<div>
		<Button variant="ghost" size="sm" href={localize('/admin/products', locale.current)} class="-ms-2">
			<ArrowLeft class="size-4" />
			{t().admin.productsTitle}
		</Button>
	</div>
	<AdminPageHeader title={t().admin.newProduct} />

	{#if !canView && ready}
		<AdminEmptyState title={t().admin.noAccess} />
	{:else}
		{#if error}
			<p class="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
				{error}
				{#if createdSlug}
					<a href={localize(`/admin/products/${createdSlug}/edit`, locale.current)} class="ml-2 underline">{t().admin.editItem} →</a>
				{/if}
			</p>
		{/if}
		<form onsubmit={save} class="max-w-3xl">
			<AdminFormCard>
				<AdminFormField label={t().admin.attachImages}>
					<AdminImageGrid
						pending={pending.map((p) => ({ url: p.url, name: p.file.name }))}
						{busy}
						nameFallback={fName}
						onPick={pickFiles}
						onUnstage={unstage}
						onRemove={() => {}}
						onMovePending={movePending}
						onDropPending={dropPending}
					/>
				</AdminFormField>
				<AdminFormField label={t().admin.productName} required>
					<Input bind:value={fName} required minlength={2} />
				</AdminFormField>
				<AdminFormField label="Slug" hint={t().admin.slugAutoNote}>
					<span class="block w-full rounded-lg border border-input bg-band px-3 py-2 font-mono text-sm text-muted-foreground">
						{slugPreview || '—'}<span class="text-accent-strong">-id</span>
					</span>
				</AdminFormField>
				<AdminFormField label={t().admin.categoryCol}>
					<select bind:value={fCat} class="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm">
						<option value="">—</option>
						{#each cats as c (c.id)}<option value={String(c.id)}>{c.name}</option>{/each}
					</select>
				</AdminFormField>
				<AdminFormField label={t().admin.description}>
					<Textarea bind:value={fDesc} rows={3} />
				</AdminFormField>
				<AdminFormField label={t().admin.priceIdr} required>
					<Input type="number" bind:value={fPrice} required min={0} step={1000} />
				</AdminFormField>
				<AdminFormField label={t().admin.sku}>
					<Input bind:value={fSku} />
				</AdminFormField>
				<AdminFormField label={t().admin.statusCol}>
					<select bind:value={fStatus} class="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm">
						<option value="active">{t().admin.active}</option>
						<option value="draft">{t().admin.draft}</option>
					</select>
				</AdminFormField>

				{#snippet footer()}
					<Button type="submit" disabled={busy}>
						{saving === 'images' ? t().admin.uploading : saving === 'product' ? t().admin.saving : t().admin.create}
					</Button>
					<Button variant="outline" href={localize('/admin/products', locale.current)}>
						{t().admin.cancel}
					</Button>
				{/snippet}
			</AdminFormCard>
		</form>
	{/if}
</div>

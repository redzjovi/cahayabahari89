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
	import { page } from '$app/state';
	import { onMount, onDestroy } from 'svelte';
	import { useQueryClient } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';

	type CatRow = { id: number; slug: string; name: string };
	type ImgRow = { id: number; r2Key: string; alt: string | null; sort: number; url: string };
	type PendingFile = { file: File; url: string };

	const slug = $derived(page.params.slug as string);

	let cats = $state<CatRow[]>([]);
	let error = $state('');
	let loading = $state(true);
	let notFound = $state(false);

	let fSku = $state('');
	let fName = $state('');
	let fDesc = $state('');
	let fPrice = $state('');
	let fCat = $state('');
	let fStatus = $state('active');
	let fId = $state(0);
	let editImages = $state<ImgRow[]>([]);
	let pending = $state<PendingFile[]>([]);
	let orderDirty = $state(false);
	let saving = $state<'idle' | 'product' | 'images'>('idle');
	const busy = $derived(saving !== 'idle');

	const canView = $derived(adminSession.can('products.write'));
	const queryClient = useQueryClient();

	async function load() {
		loading = true;
		error = '';
		notFound = false;
		try {
			const [pRes, cRes] = await Promise.all([
				adminSession.api(`/api/products/${slug}`),
				adminSession.api('/api/categories')
			]);
			if (!pRes.ok) {
				notFound = true;
				return;
			}
			if (!cRes.ok) throw new Error('load');
			const p = ((await pRes.json()) as { data: {
				id: number; sku: string | null; name: string; description: string | null; price: number;
				categoryId: number | null; status: string; images: ImgRow[];
			} }).data;
			fId = p.id;
			fSku = p.sku ?? '';
			fName = p.name;
			fDesc = p.description ?? '';
			fPrice = String(p.price);
			fCat = p.categoryId === null ? '' : String(p.categoryId);
			fStatus = p.status;
			editImages = (p.images ?? []).map((i) => ({ ...i }));
			orderDirty = false;
			cats = ((await cRes.json()) as { data: CatRow[] }).data;
		} catch {
			error = t().admin.loadFail;
		} finally {
			loading = false;
		}
	}

	onMount(async () => {
		adminSession.init();
		if (adminSession.user) { /* layout already cached */ } else if (!(await adminSession.refresh())) return;
		if (canView) await load();
		else loading = false;
	});

	function apiError(json: unknown): string {
		const j = json as { message?: string; errors?: Record<string, string | string[]> };
		const e = j.message ?? Object.values(j.errors ?? {}).flat().join(' ') ?? '';
		if (e.includes('unknown')) return t().admin.unknownRef;
		return e || t().admin.loadFail;
	}

	const slugPreview = $derived(fName.trim() && fId ? `${slugify(fName)}-${fId}` : '');

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (busy) return;
		error = '';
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
			const res = await adminSession.api(`/api/admin/products/${slug}`, { method: 'PATCH', body: JSON.stringify(payload) });
			if (!res.ok) {
				error = apiError(await res.json());
				return;
			}
			const updated = ((await res.json()) as { data: { slug: string } }).data;
			queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
			queryClient.invalidateQueries({ queryKey: ['products'] });
			if (orderDirty && editImages.length > 1) {
				saving = 'images';
				const re = await adminSession.api('/api/admin/images/reorder', {
					method: 'PATCH',
					body: JSON.stringify({ slug: updated.slug, orderedIds: editImages.map((i) => i.id) })
				});
				if (!re.ok) {
					error = t().admin.reorderFailed;
					return;
				}
				orderDirty = false;
			}
			if (pending.length) {
				saving = 'images';
				const form = new FormData();
				form.set('slug', updated.slug);
				for (const p of pending) form.append('files[]', p.file);
				const up = await fetch('/api/admin/images', {
					method: 'POST',
					headers: { authorization: adminSession.authHeader() },
					body: form
				});
				if (!up.ok) {
					// Fields are saved — keep staged files so the user can retry.
					error = t().admin.uploadFailed;
					return;
				}
				const rows = ((await up.json()) as { data: ImgRow[] }).data;
				editImages = [...editImages, ...rows];
				clearPending();
			}
			// A rename changes this page's own URL — follow it, else back to list.
			toast.success(t().admin.saved);
			if (updated.slug && updated.slug !== slug) {
				await goto(localize(`/admin/products/${updated.slug}/edit`, locale.current));
			} else {
				await goto(localize('/admin/products', locale.current));
			}
		} catch {
			error = t().admin.loadFail;
		} finally {
			saving = 'idle';
		}
	}

	// Stage newly picked files — upload happens on Save so nothing reaches
	// storage before the user commits (no orphan uploads from abandoned edits).
	function pickFiles(files: FileList) {
		for (const f of files) pending.push({ file: f, url: URL.createObjectURL(f) });
	}

	function moveItem<T>(list: T[], index: number, dir: -1 | 1): T[] {
		const to = index + dir;
		if (to < 0 || to >= list.length) return list;
		const next = [...list];
		const [item] = next.splice(index, 1);
		next.splice(to, 0, item);
		return next;
	}

	function dropItem<T>(list: T[], from: number, to: number): T[] {
		if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
		const next = [...list];
		const [item] = next.splice(from, 1);
		next.splice(to, 0, item);
		return next;
	}

	function movePersisted(index: number, dir: -1 | 1) {
		editImages = moveItem(editImages, index, dir);
		orderDirty = true;
	}

	function dropPersisted(from: number, to: number) {
		editImages = dropItem(editImages, from, to);
		orderDirty = true;
	}

	function movePending(index: number, dir: -1 | 1) {
		pending = moveItem(pending, index, dir);
	}

	function dropPending(from: number, to: number) {
		pending = dropItem(pending, from, to);
	}

	function unstage(index: number) {
		const [removed] = pending.splice(index, 1);
		if (removed) URL.revokeObjectURL(removed.url);
	}

	function clearPending() {
		for (const p of pending) URL.revokeObjectURL(p.url);
		pending = [];
	}

	onDestroy(clearPending);

	async function removeImage(id: number) {
		if (busy) return;
		error = '';
		try {
			const res = await adminSession.api(`/api/admin/images/${id}`, { method: 'DELETE' });
			if (!res.ok) {
				error = apiError(await res.json());
				return;
			}
			editImages = editImages.filter((i) => i.id !== id);
		} catch {
			error = t().admin.loadFail;
		}
	}
</script>

<svelte:head><title>{t().admin.editItem}: {slug} — Admin</title></svelte:head>

<div class="mx-auto w-full max-w-7xl space-y-4 px-4 py-6">
	<div>
		<Button variant="ghost" size="sm" href={localize('/admin/products', locale.current)} class="-ms-2">
			<ArrowLeft class="size-4" />
			{t().admin.productsTitle}
		</Button>
	</div>
	<AdminPageHeader title="{t().admin.editItem}: {slug}" />

	{#if !canView}
		<AdminEmptyState title={t().admin.noAccess} />
	{:else if loading}
		<div class="rounded-xl border bg-card p-6 text-sm text-muted-foreground">…</div>
	{:else if notFound}
		<AdminEmptyState title="404" />
	{:else}
		{#if error}
			<p class="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
		{/if}
		<form onsubmit={save} class="max-w-3xl">
			<AdminFormCard>
				<AdminFormField label={t().admin.attachImages}>
					<AdminImageGrid
						images={editImages.map((i) => ({ id: i.id, url: i.url, alt: i.alt }))}
						pending={pending.map((p) => ({ url: p.url, name: p.file.name }))}
						{busy}
						nameFallback={fName}
						onPick={pickFiles}
						onUnstage={unstage}
						onRemove={removeImage}
						onMovePersisted={movePersisted}
						onMovePending={movePending}
						onDropPersisted={dropPersisted}
						onDropPending={dropPending}
					/>
				</AdminFormField>
				<AdminFormField label={t().admin.productName} required>
					<Input bind:value={fName} required minlength={2} />
				</AdminFormField>
				<AdminFormField label="Slug" hint={t().admin.slugAutoNote}>
					<span class="block w-full rounded-lg border border-input bg-band px-3 py-2 font-mono text-sm text-muted-foreground">
						{slugPreview || '—'}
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
						{saving === 'images' ? t().admin.uploading : saving === 'product' ? t().admin.saving : t().admin.save}
					</Button>
					<Button variant="outline" href={localize('/admin/products', locale.current)}>
						{t().admin.cancel}
					</Button>
				{/snippet}
			</AdminFormCard>
		</form>
	{/if}
</div>

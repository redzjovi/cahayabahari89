<script module lang="ts">
	export type ReviewInitial = {
		id: number;
		productId: number;
		productName: string;
		authorName: string;
		rating: number;
		body: string;
		locale: string;
		source: 'manual' | 'shopee' | 'tokopedia';
		sourceUrl: string | null;
		reviewedAt: string | null;
		status: 'draft' | 'approved';
	};
</script>

<script lang="ts">
	import { t, locale as siteLocale } from '$lib/locale.svelte';
	import { adminSession } from '$lib/admin-session.svelte';
	import Field from '$lib/components/Field.svelte';
	import DateTimePicker from '$lib/components/DateTimePicker.svelte';
	import { fetchJson } from '$lib/queries/fetcher';
	import { onMount, untrack } from 'svelte';

	let {
		review = null,
		onSaved,
		onCancel
	}: {
		review?: ReviewInitial | null;
		onSaved: () => void;
		onCancel: () => void;
	} = $props();

	// Snapshot the initial row once; the form owns its state from here on.
	const initial = untrack(() => review);
	const editing = initial !== null;
	const canWrite = $derived(adminSession.can('reviews.write'));

	let productId = $state(initial?.productId ?? 0);
	let productLabel = $state(initial?.productName ?? '');
	let productQuery = $state('');
	let productResults = $state<{ id: number; name: string; slug: string }[]>([]);
	let searching = $state(false);

	let authorName = $state(initial?.authorName ?? '');
	let rating = $state(initial?.rating ?? 5);
	let body = $state(initial?.body ?? '');
	let locale = $state<'id' | 'en'>((initial?.locale as 'id' | 'en') ?? 'id');
	let source = $state<'manual' | 'shopee' | 'tokopedia'>(initial?.source ?? 'manual');
	let sourceUrl = $state(initial?.sourceUrl ?? '');
	let reviewedAt = $state(initial?.reviewedAt ?? '');
	let status = $state<'draft' | 'approved'>(initial?.status ?? 'approved');

	let saving = $state(false);
	let error = $state('');

	let pqDebounce: ReturnType<typeof setTimeout> | null = null;
	function onProductInput() {
		if (pqDebounce) clearTimeout(pqDebounce);
		pqDebounce = setTimeout(() => void searchProducts(), 300);
	}

	async function searchProducts() {
		const q = productQuery.trim();
		if (!q) {
			productResults = [];
			return;
		}
		searching = true;
		try {
			const data = await fetchJson<{ data: { id: number; name: string; slug: string }[] }>(
				`/api/products?q=${encodeURIComponent(q)}&limit=8&status=all`
			);
			productResults = data.data;
		} catch {
			productResults = [];
		} finally {
			searching = false;
		}
	}

	function pickProduct(p: { id: number; name: string }) {
		productId = p.id;
		productLabel = p.name;
		productQuery = '';
		productResults = [];
	}

	onMount(() => {
		adminSession.init();
	});

	function apiError(json: unknown): string {
		const j = json as { message?: string; errors?: Record<string, string | string[]> };
		const e = j.message ?? Object.values(j.errors ?? {}).flat().join(' ') ?? '';
		return e || t().admin.loadFail;
	}

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (saving) return;
		error = '';
		if (!editing && !productId) {
			error = t().admin.unknownRef;
			return;
		}
		const payload = {
			authorName,
			rating: Number(rating),
			body,
			locale,
			source,
			sourceUrl: source === 'manual' ? null : sourceUrl.trim() || null,
			reviewedAt: reviewedAt || null,
			status
		};
		try {
			saving = true;
			const res = await adminSession.api(editing ? `/api/admin/reviews/${review!.id}` : '/api/admin/reviews', {
				method: editing ? 'PATCH' : 'POST',
				body: JSON.stringify(editing ? payload : { ...payload, productId })
			});
			if (!res.ok) {
				error = apiError(await res.json());
				return;
			}
			onSaved();
		} catch {
			error = t().admin.loadFail;
		} finally {
			saving = false;
		}
	}
</script>

{#if !canWrite}
	<p class="mt-6 rounded-card border border-line p-6 text-muted">{t().admin.noAccess}</p>
{:else}
	{#if error}<p class="mt-4 rounded-lg bg-red-500/10 p-3 text-sm font-medium text-red-500">{error}</p>{/if}

	<form onsubmit={save} class="mt-6 grid gap-4 rounded-card border border-line bg-surface p-6 shadow-card">
		<Field label={t().admin.reviewProduct} required>
			{#if editing}
				<span class="block w-full rounded-lg border border-line bg-band px-4 py-2.5 font-normal text-muted">{productLabel}</span>
			{:else}
				<div class="relative">
					{#if productId}
						<div class="flex items-center gap-2">
							<span class="flex-1 rounded-lg border border-line bg-band px-4 py-2.5 font-normal">{productLabel}</span>
							<button type="button" onclick={() => { productId = 0; productLabel = ''; }} class="rounded-full border border-line px-3 py-2 text-xs font-bold">{t().admin.cancel}</button>
						</div>
					{:else}
						<input bind:value={productQuery} oninput={onProductInput} placeholder={t().admin.reviewProductSearch} class="w-full rounded-lg border px-4 py-2.5 font-normal" />
						{#if searching}
							<p class="mt-1 text-xs text-muted">…</p>
						{:else if productResults.length}
							<ul class="absolute z-10 mt-1 grid w-full gap-1 rounded-lg border border-line bg-surface p-1 shadow-card">
								{#each productResults as p (p.id)}
									<li><button type="button" onclick={() => pickProduct(p)} class="w-full rounded-md px-3 py-2 text-left text-sm font-semibold hover:bg-band">{p.name}</button></li>
								{/each}
							</ul>
						{/if}
					{/if}
				</div>
			{/if}
		</Field>

		<Field label={t().admin.reviewSource}>
			<select bind:value={source} class="w-full rounded-lg border px-4 py-2.5 font-normal">
				<option value="manual">{t().admin.sourceManual}</option>
				<option value="shopee">{t().admin.sourceShopee}</option>
				<option value="tokopedia">{t().admin.sourceTokopedia}</option>
			</select>
		</Field>

		{#if source !== 'manual'}
			<Field label={t().admin.reviewSourceUrl} hint={t().admin.reviewSourceUrlHint}>
				<input bind:value={sourceUrl} type="url" class="w-full rounded-lg border px-4 py-2.5 font-normal" />
			</Field>
		{/if}

		<Field label={t().admin.reviewAuthor} required>
			<input bind:value={authorName} required minlength="2" maxlength="80" class="w-full rounded-lg border px-4 py-2.5 font-normal" />
		</Field>

		<Field label={t().admin.reviewRating} required>
			<div class="flex items-center gap-1">
				{#each [1, 2, 3, 4, 5] as n}
					<button
						type="button"
						onclick={() => (rating = n)}
						aria-label={`${n} / 5`}
						aria-pressed={rating === n}
						class="text-2xl leading-none transition {n <= rating ? 'text-amber-500' : 'text-muted/40 hover:text-amber-400'}"
					>★</button>
				{/each}
				<span class="ml-2 text-sm font-bold text-muted">{rating} / 5</span>
			</div>
		</Field>

		<Field label={t().admin.reviewBody} required hint={t().admin.reviewBodyHint}>
			<textarea bind:value={body} required maxlength="2000" rows="4" class="w-full rounded-lg border px-4 py-2.5 font-normal"></textarea>
		</Field>

		<Field label={t().admin.reviewedAtTime} hint={t().admin.reviewDateHint}>
			<DateTimePicker value={reviewedAt} onChange={(v) => (reviewedAt = v)} locale={siteLocale.current} />
		</Field>

		<Field label={t().admin.localeCol}>
			<select bind:value={locale} class="w-full rounded-lg border px-4 py-2.5 font-normal">
				<option value="id">ID</option>
				<option value="en">EN</option>
			</select>
		</Field>

		<Field label={t().admin.reviewStatus} hint={t().admin.reviewStatusHint}>
			<select bind:value={status} class="w-full rounded-lg border px-4 py-2.5 font-normal">
				<option value="approved">{t().admin.approved}</option>
				<option value="draft">{t().admin.draft}</option>
			</select>
		</Field>

		<div class="flex gap-2 sm:pl-[196px]">
			<button type="submit" disabled={saving} class="rounded-full bg-brand px-5 py-2 font-bold text-brand-ink disabled:opacity-60">
				{saving ? t().admin.saving : editing ? t().admin.save : t().admin.create}
			</button>
			<button type="button" onclick={onCancel} class="rounded-full border border-line px-5 py-2 text-sm font-bold">{t().admin.cancel}</button>
		</div>
	</form>
{/if}

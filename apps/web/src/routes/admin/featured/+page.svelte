<script lang="ts">
	import { t } from '$lib/locale.svelte';
	import { adminSession } from '$lib/admin-session.svelte';
	import { preview } from '$lib/preview.svelte';
	import { onMount } from 'svelte';
	import { createQuery, useQueryClient } from '@tanstack/svelte-query';
	import { fetchJson } from '$lib/queries/fetcher';
	import { qk } from '$lib/queries/keys';
	import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
	import AdminEmptyState from '$lib/components/admin/AdminEmptyState.svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import { toast } from 'svelte-sonner';

	type Pick = { id: number; slug: string; name: string; price: number; image?: { url: string } | null; };

	let picks = $state<Pick[]>([]);
	let results = $state<Pick[]>([]);
	let q = $state('');
	let saving = $state(false);
	let searching = $state(false);
	let error = $state('');
	let authed = $state(false);

	const canView = $derived(adminSession.can('products.write'));
	const pickedIds = $derived(new Set(picks.map((p) => p.id)));
	const queryClient = useQueryClient();

	const featuredQuery = createQuery(() => ({
		queryKey: qk.featured(),
		enabled: authed && canView,
		staleTime: 2 * 60_000,
		queryFn: async ({ signal }) => fetchJson<{ data: Pick[] }>('/api/admin/featured', { signal })
	}));

	$effect(() => {
		if (featuredQuery.data) picks = featuredQuery.data.data;
		if (featuredQuery.error) error = t().admin.loadFail;
	});
	const loading = $derived(featuredQuery.isPending);

	// Debounced search query - uses TanStack caching for same term (cheaper repeat requests)
	let debouncedQ = $state('');
	let qDebounce: ReturnType<typeof setTimeout> | null = null;
	function onSearchInput() {
		if (qDebounce) clearTimeout(qDebounce);
		if (!q.trim()) { results = []; debouncedQ = ''; return; }
		qDebounce = setTimeout(() => { debouncedQ = q.trim(); void doSearch(); }, 300);
	}
	const searchQueryEnabled = $derived(!!debouncedQ && picks.length < 4 && authed && canView);
	// We keep manual search for filtering pickedIds, but cache via queryClient.fetchQuery
	async function doSearch() {
		if (!debouncedQ) return;
		searching = true;
		try {
			const data = await queryClient.fetchQuery({
				queryKey: qk.productsPublic({ q: debouncedQ, limit: 8 }),
				staleTime: 20_000,
				gcTime: 5 * 60_000,
				queryFn: async ({ signal }) => fetchJson<{ data: Pick[] }>(`/api/products?q=${encodeURIComponent(debouncedQ)}&limit=8`, { signal })
			});
			results = (data.data as Pick[]).filter((p) => !pickedIds.has(p.id));
		} catch { error = t().admin.loadFail; } finally { searching = false; }
	}

	onMount(async () => {
		adminSession.init();
		authed = await adminSession.refresh();
	});

	function add(p: Pick) {
		if (picks.length >= 4 || pickedIds.has(p.id)) return;
		picks = [...picks, p];
		results = results.filter((r) => r.id !== p.id);
	}
	function removeAt(i: number) { picks = picks.filter((_, j) => j !== i); }
	function move(i: number, dir: -1 | 1) { const j=i+dir; if(j<0||j>=picks.length) return; const next=[...picks]; [next[i],next[j]]=[next[j],next[i]]; picks=next; }
	async function save() {
		if (saving) return;
		error=''; saving=true;
		try{
			const res=await adminSession.api('/api/admin/featured',{method:'PUT',body:JSON.stringify({productIds:picks.map(p=>p.id)})});
			if(!res.ok){ const j=await res.json() as {message?:string}; error=j.message||t().admin.loadFail; return; }
			toast.success(t().admin.saved);
			queryClient.invalidateQueries({queryKey: qk.featured()});
		}catch{ error=t().admin.loadFail; } finally{ saving=false; }
	}
</script>

<svelte:head><title>{t().admin.featuredTitle} — Admin</title></svelte:head>

<div class="w-full space-y-4 px-4 py-6 lg:px-8">
	<AdminPageHeader title={t().admin.featuredTitle} description={t().admin.featuredNote}>
		<Button onclick={save} disabled={saving || loading}>
			{saving ? t().admin.saving : t().admin.save}
		</Button>
	</AdminPageHeader>

	{#if error}
		<p class="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
	{/if}

	{#if !canView}
		<AdminEmptyState title={t().admin.noAccess} />
	{:else if loading}
		<div class="rounded-md border bg-card p-6 text-sm text-muted-foreground">…</div>
	{:else}
		<ol class="grid gap-3">
			{#each picks as p, i (p.id)}
				<li class="flex items-center gap-3 rounded-md border bg-card p-3">
					<span class="w-6 text-center text-lg font-bold text-muted-foreground">#{i + 1}</span>
					{#if p.image?.url}
						<button type="button" onclick={() => preview.open(p.image!.url, p.name)} class="shrink-0 rounded-md transition hover:opacity-90">
							<img src={p.image.url} alt="" class="h-10 w-14 rounded-md border object-cover" loading="lazy" />
						</button>
					{:else}
						<span class="flex h-10 w-14 shrink-0 items-center justify-center rounded-md border bg-band text-xs text-muted-foreground" aria-hidden="true">—</span>
					{/if}
					<span class="min-w-0 flex-1">
						<span class="block truncate font-medium">{p.name}</span>
						{#if i === 0}<span class="text-xs font-medium text-primary">{t().katalog.bestSeller}</span>{/if}
					</span>
					<span class="flex gap-1">
						<Button variant="outline" size="icon-sm" onclick={() => move(i, -1)} disabled={i === 0} aria-label={t().admin.moveUp}>
							▲
						</Button>
						<Button variant="outline" size="icon-sm" onclick={() => move(i, 1)} disabled={i === picks.length - 1} aria-label={t().admin.moveDown}>
							▼
						</Button>
						<Button variant="outline" size="icon-sm" onclick={() => removeAt(i)} aria-label={t().admin.removePick}>
							<X class="size-4" />
						</Button>
					</span>
				</li>
			{/each}
			{#if picks.length === 0}
				<li><AdminEmptyState title={t().admin.noResults} /></li>
			{/if}
		</ol>

		{#if picks.length < 4}
			<div class="max-w-md space-y-2">
				<Input bind:value={q} oninput={onSearchInput} placeholder={t().admin.searchProducts} />
				{#if searching}
					<p class="text-sm text-muted-foreground">…</p>
				{:else if results.length}
					<ul class="grid gap-2">
						{#each results as r (r.id)}
							<li>
								<button type="button" onclick={() => add(r)} class="flex w-full items-center gap-3 rounded-md border bg-card px-3 py-2 text-left text-sm transition hover:bg-band">
									<span class="min-w-0 flex-1 truncate font-medium">{r.name}</span>
									<Plus class="size-4 text-muted-foreground" />
								</button>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		{/if}
	{/if}
</div>

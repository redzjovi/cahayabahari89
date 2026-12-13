<script lang="ts">
	import { t, locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { adminSession } from '$lib/admin-session.svelte';
	import Field from '$lib/components/Field.svelte';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';

	let error = $state('');
	let ready = $state(false);
	let pSlug = $state('');
	let pName = $state('');

	const canView = $derived(adminSession.can('roles.manage'));

	onMount(async () => {
		adminSession.init();
		await adminSession.refresh(); // cached via queryClient (5m staleTime)
		ready = true;
	});

	function apiError(json: unknown): string {
		const j = json as { message?: string; errors?: Record<string, string | string[]> };
		const e = j.message ?? Object.values(j.errors ?? {}).flat().join(' ') ?? '';
		if (e.includes('already exists')) return t().admin.duplicate;
		return e || t().admin.loadFail;
	}

	async function save(e: SubmitEvent) {
		e.preventDefault();
		error = '';
		try {
			const res = await adminSession.api('/api/admin/permissions', {
				method: 'POST',
				body: JSON.stringify({ slug: pSlug.trim().toLowerCase(), name: pName })
			});
			if (!res.ok) {
				error = apiError(await res.json());
				return;
			}
			await goto(localize('/admin/permissions', locale.current));
		} catch {
			error = t().admin.loadFail;
		}
	}
</script>

<svelte:head><title>{t().admin.newItem}: {t().admin.permissionsTitle} — Admin</title></svelte:head>

<section class="mx-auto w-full max-w-3xl px-4 py-6 lg:px-8">
	<a href={localize('/admin/permissions', locale.current)} class="text-sm font-semibold text-muted-foreground underline hover:text-foreground">&larr; {t().admin.permissionsTitle}</a>
	<h1 class="mt-3 text-2xl font-bold tracking-tight">{t().admin.newItem}: {t().admin.permissionsTitle}</h1>

	{#if !canView && ready}
		<p class="mt-6 rounded-xl border p-6 text-muted-foreground">{t().admin.noAccess}</p>
	{:else}
		{#if error}<p class="mt-4 rounded-lg bg-red-500/10 p-3 text-sm font-medium text-red-500">{error}</p>{/if}
		<form onsubmit={save} class="mt-6 grid gap-4 rounded-xl border bg-card p-6">
			<Field label={t().admin.permissionSlug} required><input bind:value={pSlug} required minlength="2" class="w-full rounded-lg border px-4 py-2.5 font-mono font-normal" /></Field>
			<Field label={t().admin.permissionName} required><input bind:value={pName} required minlength="2" class="w-full rounded-lg border px-4 py-2.5 font-normal" /></Field>
			<p class="text-xs text-muted-foreground sm:pl-[196px]">{t().admin.permissionsNote}</p>
			<div class="flex gap-2 sm:pl-[196px]">
				<button type="submit" class="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">{t().admin.create}</button>
				<a href={localize('/admin/permissions', locale.current)} class="rounded-lg border px-4 py-2 text-sm font-medium">{t().admin.cancel}</a>
			</div>
		</form>
	{/if}
</section>
